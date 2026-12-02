import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { modelEngine, rhinoModule } from '../src/tools/model/engines.js';
import { createEvaluator } from '../src/tools/model/execute.js';
import { exportRhino } from '../src/tools/model/rhino-export.js';
import { createRuntime } from '../src/tools/model/runtime.js';
import { readStepCompanion } from '../src/tools/model/step-companion.js';
import { writeJSON } from '../src/tools/project/files.js';
import { createProject, openProject } from '../src/tools/project/project.js';

const sourceFolder = new URL('../demos/canopy-study/models/reference/', import.meta.url);
const coordinates = (point) => [point.X, point.Y, point.Z];
const distance = (a, b) => Math.hypot(...coordinates(a).map((value, index) => value - coordinates(b)[index]));

test('a combined STEP companion resolves exact faces and curves using Rhino object IDs', async (t) => {
  const { cad, exportStep, importStep } = await modelEngine('smlib');
  const sheet = cad.Rectangle(10, 5);
  const line = cad.Line([2, 5, 1], [8, 5, 1]);
  t.after(() => { sheet.dispose(); line.dispose(); });
  const data = await exportStep([sheet, line], ['sheet', 'line']);
  const sidecar = {
    schemaVersion: 2,
    geometry: 'reference.step',
    geometrySha256: createHash('sha256').update(data).digest('hex'),
    objects: [{ key: 'line', record: { id: 'rhino-curve' } }, { key: 'sheet', record: { id: 'rhino-sheet' } }],
  };
  const companions = await readStepCompanion({ name: 'reference.step', data, sidecar });
  const face = await importStep(companions['rhino-sheet']);
  const edge = await importStep(companions['rhino-curve']);
  t.after(() => { face.dispose(); edge.dispose(); });
  assert.equal(face.faces().length, 1);
  assert(Math.abs(face.faces()[0].area - 50) < 0.001);
  assert(edge instanceof cad.Edge);
  assert.deepEqual(edge.start.toArray(), [2, 5, 1]);
  assert.deepEqual(edge.end.toArray(), [8, 5, 1]);
  await assert.rejects(readStepCompanion({ name: 'reference.step', data: data + '\n', sidecar }), /object map differ/);
});

test('trimmed reference survives exact STEP and 3DM conversion through both engines', async () => {
  const rhino = await rhinoModule();
  const reference = rhino.File3dm.fromByteArray(await readFile(new URL('source/canopy.3dm', sourceFolder)));
  const original = [...reference.objects][0].geometry;
  const originalFace = original.faces.get(0);
  try {
    const step = await readFile(new URL('output/canopy.step', sourceFolder), 'utf8');
    for (const name of ['smlib', 'replicad']) {
      const engine = await modelEngine(name);
      const body = await engine.importStep(step);
      try {
        const record = { modelId: name, id: 'curved-face', attributes: { opening: true, classification: 'reference' } };
        const { data: bytes, failures } = await exportRhino([{ step: await engine.exportStep([body]), record }], 'mm', 'Z');
        assert.deepEqual(failures, []);
        const file = rhino.File3dm.fromByteArray(bytes);
        try {
          assert.equal(file.settings.modelUnitSystem, rhino.UnitSystem.Millimeters);
          const object = [...file.objects][0];
          const brep = object.geometry;
          assert.equal(brep.isValid, true);
          assert.equal(brep.faces.count, 1);
          assert.equal(brep.loops.count, 2);
          assert.equal(brep.loops.get(1).loopType, rhino.BrepLoopType.Inner);
          assert.equal(object.attributes.getUserString('attributes__opening'), 'true');
          assert.equal(object.attributes.getUserString('modelId'), name);
          assert.equal(object.attributes.getUserString('id'), record.id);
          assert.equal(object.attributes.getUserString('attributes__classification'), 'reference');
          const face = brep.faces.get(0);
          assert.equal(face.orientationIsReversed, originalFace.orientationIsReversed);
          const [u, v] = [face.domain(0), face.domain(1)];
          const [originalU, originalV] = [originalFace.domain(0), originalFace.domain(1)];
          for (const i of [0, 0.25, 0.5, 0.75, 1]) {
            for (const j of [0, 0.4, 0.7, 1]) {
              const lerp = (domain, t) => domain.T0 + (domain.T1 - domain.T0) * t;
              assert(distance(face.pointAt(lerp(u, i), lerp(v, j)), originalFace.pointAt(lerp(originalU, i), lerp(originalV, j))) < 0.1);
            }
          }
        } finally { file.delete(); }
      } finally {
        if (body.dispose) body.dispose();
        else body.delete();
      }
    }
  } finally { reference.delete(); }
});

test('splitting the curved canopy across its opening preserves the trimmed boundary and face orientation', async () => {
  const { cad } = await modelEngine('smlib');
  const owned = [];
  const own = (shape) => (owned.push(shape), shape);
  const ownAll = (shapes) => (owned.push(...shapes), shapes);
  try {
    const base = own(cad.fromStep(await readFile(new URL('output/canopy.step', sourceFolder), 'utf8')));
    const [face] = ownAll(base.faces());
    const trims = ownAll(face.edges());
    const guide = own(cad.Line([100, -10, -10], [100, 160, -10]));
    const cutter = own(cad.extrude(guide, 31, { direction: [0, 0, 1] }));
    const cuts = ownAll(base.intersectionCurves(cutter));
    assert.equal(cuts.length, 2);
    assert(cuts.every((edge) => Math.abs(edge.length - 60) < 0.001));
    assert.deepEqual(cuts.flatMap((edge) => [edge.start.y, edge.end.y]).sort((a, b) => a - b)
      .map((y) => Math.round(y * 1000) / 1000), [0, 60, 90, 150]);

    const cells = ownAll(face.split(cuts));
    assert.equal(cells.length, 2);
    assert(cells.every((cell) => ownAll(cell.wires()).length === 1));
    assert(Math.abs(cells.reduce((area, cell) => area + cell.area, 0) - face.area) < 0.001);
    const boundaries = cells.map((cell) => ownAll(cell.edges()));
    const length = (edges) => edges.reduce((sum, edge) => sum + edge.length, 0);
    assert(Math.abs(length(boundaries.flat()) - length(trims) - 2 * length(cuts)) < 0.01);
    const follows = (edges, candidate) => {
      for (let i = 0; i <= 16; i++) {
        const point = candidate.pointAt(i / 16);
        assert(edges.some((edge) => edge.distanceTo(point) < 0.1));
      }
    };
    for (const trim of trims) follows(boundaries.flat(), trim);
    for (const edges of boundaries) {
      for (const cut of cuts) follows(edges, cut);
      for (const edge of edges) follows([...trims, ...cuts], edge);
    }
    for (const cell of cells) {
      const point = cell.center();
      assert(cell.normalAt(point).dot(face.normalAt(point)) > 0.999999);
    }
  } finally {
    for (const shape of owned.reverse()) shape.dispose?.();
  }
});

test('mixed facade geometry rebuilds, transfers, and exports as a STEP pair and a single 3DM', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-cad-exchange-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const files = nodeProjectFiles(root);
  await createProject(files, 'Synthetic facade', {});
  const projectPath = 'project.json';
  const descriptor = JSON.parse(await files.readText(projectPath));
  await writeJSON(files, projectPath, { ...descriptor, upAxis: 'Y' });
  for (const id of ['grid', 'detail']) {
    const folder = 'models/' + id;
    await files.write(folder + '/main.js', id);
    await writeJSON(files, folder + '/model.json', {
      schemaVersion: 1, id, name: id, engine: 'smlib', entry: 'main.js',
      ...(id === 'detail' && { inputs: { grid: 'grid' }, inputGeometry: { grid: ['edge'] } }),
    });
  }
  const referenceStep = await readFile(new URL('output/canopy.step', sourceFolder), 'utf8');
  const arc = (cad) => cad.CenterArc([0, 0, 0], 10, 0, 130).trim(0.2, 0.9).reversed();
  const modules = {
    grid: {
      build({ cad }) {
        const segment = arc(cad);
        return [
          { id: 'cell', layer: 'top-cone::grid-cell', shape: cad.fromStep(referenceStep) },
          { id: 'edge', name: 'Curved boundary', shape: arc(cad), attributes: { priority: 2 } },
          { id: 'wire', shape: new cad.Wire([segment, cad.Line(segment.end, [0, 20, 5])]) },
          { id: 'note', attributes: { description: 'No geometry' } },
        ];
      },
    },
    detail: {
      build({ cad, inputs }) {
        const { edge } = inputs.grid.geometry;
        assert(edge instanceof cad.Edge);
        assert.equal(edge.geomType, 'circle');
        assert.deepEqual(Object.keys(inputs.grid.geometry), ['edge']);
        return [{ id: 'measurement', attributes: { length: edge.length } }];
      },
    },
  };
  const runtime = createRuntime(await openProject(files), () => {
    const evaluate = createEvaluator(async (id) => modules[id], exportRhino);
    return { run: (action, payload) => evaluate({ action, payload }), close() {} };
  }, (source, entry) => source.readText(entry));
  t.after(() => runtime.close());
  const { cad } = await modelEngine('smlib');
  const originalEdge = arc(cad);
  t.after(() => originalEdge.dispose());
  const detail = await runtime.rebuild('detail');
  assert(Math.abs(detail.records[0].attributes.length - originalEdge.length) < 1e-7);
  const edgePreview = runtime.states.get('grid').records.find(({ id }) => id === 'edge').parts[0];
  assert(edgePreview.lines.length > 6);
  const cellPreview = runtime.states.get('grid').records.find(({ id }) => id === 'cell').parts[0];
  assert(cellPreview.lines.length > 6);
  assert.equal(cellPreview.inferEdges, false);

  const stepOutput = await runtime.exportModel('grid', 'step');
  assert.deepEqual(stepOutput.artifacts, ['models/grid/output/model.step', 'models/grid/output/model.objects.json']);
  assert.deepEqual((await files.list('models/grid/output')).map(({ name }) => name).filter((name) => /^model\./.test(name)).sort(), ['model.objects.json', 'model.step']);
  const step = await files.readText(stepOutput.path);
  const sidecar = JSON.parse(await files.readText('models/grid/output/model.objects.json'));
  assert.equal(sidecar.schemaVersion, 2);
  assert.equal(sidecar.geometry, 'model.step');
  assert.equal(sidecar.geometrySha256, createHash('sha256').update(step).digest('hex'));
  assert.deepEqual(sidecar.nonGeometricObjects.map(({ id }) => id), ['note']);
  const { bodies, curves } = cad.fromStepModel(step, { strict: true });
  t.after(() => {
    bodies.forEach((shape) => shape.dispose());
    curves.forEach(({ shape }) => shape.dispose());
  });
  const ids = new Map(sidecar.objects.map(({ key, record }) => [key, record.id]));
  assert.deepEqual(bodies.map(({ name }) => ids.get(name)), ['cell']);
  assert.deepEqual(curves.map(({ name }) => ids.get(name)), ['edge', 'wire']);
  assert(Math.abs(curves[0].shape.length - originalEdge.length) < 1e-7);

  const rhino = await rhinoModule();
  const rhinoOutput = await runtime.exportModel('grid', '3dm');
  assert.deepEqual(rhinoOutput.artifacts, ['models/grid/output/model.3dm']);
  const document = rhino.File3dm.fromByteArray(await files.readBytes(rhinoOutput.path));
  t.after(() => document.delete());
  assert.equal(document.archiveVersion, 80);
  const objects = [...document.objects];
  const cellLayer = document.layers.findIndex(objects[0].attributes.layerIndex);
  const parentLayer = document.layers.findId(cellLayer.parentLayerId);
  assert.equal(cellLayer.name, 'grid-cell');
  assert.equal(parentLayer.name, 'top-cone');
  cellLayer.delete();
  parentLayer.delete();
  assert.deepEqual(objects.map(({ attributes }) => attributes.getUserString('id')), ['cell', 'edge', 'wire']);
  assert(objects.every(({ geometry }) => geometry.isValid));
  assert(objects[0].geometry instanceof rhino.Brep);
  assert.equal(objects[0].geometry.loops.count, 2);
  const { geometry, attributes } = objects[1];
  assert(geometry instanceof rhino.Curve);
  assert.equal(attributes.name, 'Curved boundary');
  assert.equal(attributes.getUserString('attributes__priority'), '2');
  assert.equal(attributes.getUserString('modelId'), 'grid');
  const toRhinoPoint = ({ x, y, z }) => ({ X: x, Y: -z, Z: y });
  assert(distance(geometry.pointAtStart, toRhinoPoint(originalEdge.start)) < 1e-7);
  assert(distance(geometry.pointAtEnd, toRhinoPoint(originalEdge.end)) < 1e-7);
  const wire = objects[2].geometry;
  assert(wire instanceof rhino.PolyCurve);
  assert.equal(wire.segmentCount, 2);
  assert.equal(wire.hasGap, false);
  assert(distance(wire.pointAtEnd, { X: 0, Y: -5, Z: 20 }) < 1e-7);
});

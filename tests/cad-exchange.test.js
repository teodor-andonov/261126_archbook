import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { modelEngine, rhinoModule } from '../src/tools/model/engines.js';
import { exportRhino } from '../src/tools/model/rhino-export.js';

const sourceFolder = new URL('../demos/canopy-study/models/reference/', import.meta.url);
const coordinates = (point) => [point.X, point.Y, point.Z];
const distance = (a, b) => Math.hypot(...coordinates(a).map((value, index) => value - coordinates(b)[index]));

test('trimmed reference survives exact STEP and 3DM conversion through both engines', async () => {
  const rhino = await rhinoModule();
  const reference = rhino.File3dm.fromByteArray(await readFile(new URL('canopy.3dm', sourceFolder)));
  const original = [...reference.objects][0].geometry;
  const originalFace = original.faces.get(0);
  try {
    const step = await readFile(new URL('canopy.step', sourceFolder), 'utf8');
    for (const name of ['smlib', 'replicad']) {
      const engine = await modelEngine(name);
      const body = await engine.importStep(step);
      try {
        const record = { modelId: name, id: 'curved-face', attributes: { opening: true, classification: 'reference' } };
        const bytes = await exportRhino([{ step: await engine.exportStep([body]), record }], 'mm', 'Z');
        const file = rhino.File3dm.fromByteArray(bytes);
        try {
          assert.equal(file.settings.modelUnitSystem, rhino.UnitSystem.Millimeters);
          const object = [...file.objects][0];
          const brep = object.geometry;
          assert.equal(brep.isValid, true);
          assert.equal(brep.faces.count, 1);
          assert.equal(brep.loops.count, 2);
          assert.equal(brep.loops.get(1).loopType, rhino.BrepLoopType.Inner);
          assert.equal(object.attributes.getUserString('opening'), 'true');
          assert.equal(object.attributes.getUserString('archbook.modelId'), name);
          assert.deepEqual(JSON.parse(object.attributes.getUserString('archbook.record')), record);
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

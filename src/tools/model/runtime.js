import { byId, sourcePath } from '../project/project.js';
import { joinPath, listTree, parentPath, readJSON, writeJSON } from '../project/files.js';

const digest = async (value) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', value))).join('.');
const cleanName = (id) => id.replace(/[^a-z0-9_-]/gi, '_');

async function modelSource(project, model) {
  const { files } = project;
  const d = model.descriptor;
  const base = parentPath(model.path);
  const tree = await listTree(files, base);
  const snapshots = new Map();
  const declared = [model.path, ...[d.file, d.parameters, d.assignments, ...Object.values(d.companions ?? {})]
    .filter(Boolean).map((path) => sourcePath(model, path))];
  const paths = new Set([...declared, ...tree.filter(({ path }) => path.endsWith('.js')).map(({ path }) => path)]);
  const revision = [];
  for (const path of [...paths].sort()) {
    const bytes = await files.readBytes(path);
    snapshots.set(path, bytes);
    revision.push([path, await digest(bytes)]);
  }
  const decode = new TextDecoder();
  const snapshotText = (path) => {
    if (!snapshots.has(path)) throw new Error('Missing model source: ' + path);
    return decode.decode(snapshots.get(path));
  };
  const json = (path) => path ? JSON.parse(snapshotText(sourcePath(model, path))) : {};
  return {
    revision: JSON.stringify([project.project.units, project.project.upAxis, revision]),
    parameters: json(d.parameters),
    assignments: json(d.assignments),
    bytes: d.file ? snapshots.get(sourcePath(model, d.file)) : undefined,
    companions: Object.fromEntries(Object.entries(d.companions ?? {}).map(([id, path]) => [id, snapshotText(sourcePath(model, path))])),
    readText: (path) => snapshotText(joinPath(base, path)),
  };
}

export function createRuntime(initialProject, createWorker, compile, notify = () => {}) {
  let project = initialProject;
  const states = new Map();
  const state = (id) => {
    if (!states.has(id)) states.set(id, { status: 'unbuilt', records: [], ticket: 0, version: 0 });
    return states.get(id);
  };
  const announce = (id, patch) => {
    Object.assign(state(id), patch);
    notify(id, state(id));
  };

  async function fresh(id, visiting = new Set()) {
    if (visiting.has(id)) return false;
    const s = state(id);
    if (!s.worker || !s.revision) return false;
    try {
      const model = byId(project, 'model', id);
      const { revision } = await modelSource(project, model);
      if (revision !== s.revision) return false;
      const next = new Set([...visiting, id]);
      for (const [name, target] of Object.entries(model.descriptor.inputs ?? {})) {
        if (s.inputs?.[name] !== state(target).version || !await fresh(target, next)) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async function rebuild(id, { dependencies = false, tolerance = 0.5, force = false, scope = null } = {}) {
    function visit(target, path, order) {
      if (path.includes(target)) throw new Error('Model dependency cycle: ' + [...path, target].join(' → '));
      if (order.includes(target)) return;
      const model = byId(project, 'model', target);
      for (const input of Object.values(model.descriptor.inputs ?? {})) visit(input, [...path, target], order);
      order.push(target);
    }
    const order = [];
    visit(id, [], order);
    const model = byId(project, 'model', id);
    const d = model.descriptor;
    if (d.engine !== 'rhino' && project.project.units && project.project.units !== 'mm') throw new Error('Computational models in this build use millimetres.');
    const s = state(id);
    const ticket = ++s.ticket;
    s.pending?.close();
    s.pending = undefined;
    s.dependency = undefined;
    let worker;
    const checkTicket = () => {
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
    };
    announce(id, { status: 'building', error: undefined });
    try {
      if (dependencies) {
        for (const target of order.slice(0, -1)) {
          const current = await fresh(target);
          checkTicket();
          if (!current) {
            const operation = rebuild(target, { tolerance });
            s.dependency = { id: target, ticket: state(target).ticket };
            try { await operation; }
            finally { if (s.ticket === ticket) s.dependency = undefined; }
          }
        }
        checkTicket();
      }
      const source = await modelSource(project, model);
      const inputs = {};
      const versions = {};
      for (const [name, target] of Object.entries(d.inputs ?? {})) {
        if (!await fresh(target)) throw new Error('Input ' + name + ' is missing or stale. Use Rebuild with Dependencies.');
        const upstream = state(target);
        versions[name] = upstream.version;
        const geometry = await upstream.worker.run('geometry', { ids: d.inputGeometry?.[name] });
        inputs[name] = { geometry, records: upstream.records.map(({ parts, ...record }) => record) };
      }
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      const reuse = !force && s.worker && scope === s.scope && source.revision === s.revision && JSON.stringify(versions) === JSON.stringify(s.inputs);
      let result;
      if (reuse) {
        result = await s.worker.run('preview', { tolerance });
      } else {
        const code = d.entry ? await compile(source, d.entry) : undefined;
        if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
        worker = createWorker();
        s.pending = worker;
        result = await worker.run('build', {
          id, engine: d.engine, code, inputs, tolerance, scope, units: project.project.units ?? 'mm',
          upAxis: project.project.upAxis ?? 'Z', parameters: source.parameters,
          assignments: source.assignments, bytes: source.bytes, companions: source.companions,
        });
      }
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      const current = await modelSource(project, byId(project, 'model', id));
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      if (source.revision !== current.revision) throw new Error('Model source changed during the build. Rebuild again.');
      for (const [name, target] of Object.entries(d.inputs ?? {})) {
        if (versions[name] !== state(target).version || !await fresh(target)) throw new Error('Input changed during the build.');
      }
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      if (worker) {
        s.worker?.close();
        s.worker = worker;
        s.pending = undefined;
        s.version++;
      }
      announce(id, { ...result, scope, computeMs: result.computeMs ?? 0, error: undefined, status: 'ready', revision: source.revision, inputs: versions });
      return s;
    } catch (error) {
      worker?.close();
      if (s.ticket === ticket) {
        s.pending = undefined;
        announce(id, { status: 'failed', error: error.message });
      }
      throw error;
    }
  }

  function cancel(id) {
    const s = state(id);
    const dependency = s.dependency;
    s.dependency = undefined;
    s.ticket++;
    s.pending?.close();
    s.pending = undefined;
    if (dependency && state(dependency.id).ticket === dependency.ticket) cancel(dependency.id);
    announce(id, { status: 'cancelled' });
  }

  return {
    states,
    fresh,
    rebuild,
    cancel,
    async refresh(updatedProject) {
      project = updatedProject;
      for (const [id, s] of states) {
        if (s.status === 'ready' && !await fresh(id)) announce(id, { status: 'stale' });
      }
    },
    async exportModel(id, format) {
      if (!['step', '3dm'].includes(format)) throw new Error('Choose STEP or 3DM.');
      if (!await fresh(id)) throw new Error('Rebuild the model before exporting.');
      const s = state(id);
      const worker = s.worker;
      const result = await worker.run(format, {});
      if (s.worker !== worker || !await fresh(id)) throw new Error('The model changed during export. Rebuild and try again.');
      const base = joinPath('outputs', cleanName(id));
      if (format === 'step') {
        const objects = result.keys.map(({ id: objectId, key }, index) => ({
          key, file: cleanName(id) + '-objects/' + key + '.step',
          record: s.records.filter(({ id }) => id === objectId).map(({ parts, ...record }) => record)[0],
        }));
        for (let index = 0; index < objects.length; index++) {
          await project.files.write('outputs/' + objects[index].file, result.parts[index]);
        }
        await writeJSON(project.files, base + '.objects.json', {
          schemaVersion: 1, modelId: id, geometry: cleanName(id) + '.step', objects,
          nonGeometricObjects: s.records.filter(({ parts }) => !parts.length).map(({ parts, ...record }) => record),
        });
      }
      await project.files.write(base + '.' + format, result.data);
      return { path: base + '.' + format, exportMs: result.exportMs };
    },
    close() {
      for (const s of states.values()) {
        s.ticket++;
        s.pending?.close();
        s.worker?.close();
      }
      states.clear();
    },
  };
}

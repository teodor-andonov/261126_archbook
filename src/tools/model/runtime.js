import { byId, saveDraft, sourcePath } from '../project/project.js';
import { joinPath, listTree, parentPath, readJSON, writeJSON } from '../project/files.js';

const digest = async (value) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', value))).join('.');

export function modelExportBase(model, format, scope = null) {
  const { descriptor } = model;
  const authored = new Set([descriptor.file, descriptor.stepCompanion?.step, descriptor.stepCompanion?.objects,
    ...Object.values(descriptor.companions ?? {})].filter(Boolean).map((path) => sourcePath(model, path).toLowerCase()));
  const preferred = sourcePath(model, scope == null ? 'output/model' : 'output/model-evaluation');
  const conflicts = (base) => authored.has((base + '.' + format).toLowerCase()) ||
    (format === 'step' && authored.has((base + '.objects.json').toLowerCase()));
  let base = preferred;
  for (let suffix = 1; conflicts(base); suffix++) base = preferred + '-export' + (suffix === 1 ? '' : '-' + suffix);
  return base;
}

async function modelSource(project, model) {
  const { files } = project;
  const d = model.descriptor;
  const base = parentPath(model.path);
  const companion = d.stepCompanion;
  if (companion && (typeof companion.step !== 'string' || !companion.step || typeof companion.objects !== 'string' || !companion.objects)) {
    throw new Error('A combined STEP companion needs both step and objects paths.');
  }
  if (companion && Object.keys(d.companions ?? {}).length) throw new Error('Choose one STEP companion layout for the Model.');
  const tree = await listTree(files, base);
  const snapshots = new Map();
  const declared = [model.path, ...[d.file, typeof d.parameters === 'string' && d.parameters, d.assignments, companion?.step, companion?.objects, ...Object.values(d.companions ?? {})]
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
  const settings = JSON.parse(snapshotText(model.path));
  const { buildScope, previewTolerance, ...geometrySettings } = settings;
  const projectSettings = [project.project.units, project.project.upAxis];
  const revisions = (entries) => ({
    revision: JSON.stringify([...projectSettings, entries]),
    geometryRevision: JSON.stringify([...projectSettings, geometrySettings, entries.filter(([path]) => path !== model.path)]),
  });
  return {
    ...revisions(revision),
    async afterWrite(path, text) {
      const hash = await digest(new TextEncoder().encode(text));
      return revisions(revision.map((entry) => entry[0] === path ? [path, hash] : entry));
    },
    parameters: typeof settings.parameters === 'string' ? json(settings.parameters) : settings.parameters ?? {},
    objectProperties: settings.objectProperties,
    scope: buildScope ?? null,
    tolerance: previewTolerance ?? 0.5,
    assignments: json(d.assignments),
    bytes: d.file ? snapshots.get(sourcePath(model, d.file)) : undefined,
    companions: Object.fromEntries(Object.entries(d.companions ?? {}).map(([id, path]) => [id, snapshotText(sourcePath(model, path))])),
    stepCompanion: companion && { name: companion.step.split('/').at(-1), data: snapshotText(sourcePath(model, companion.step)), sidecar: json(companion.objects) },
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

  async function fresh(id, visiting = new Set(), configured = false) {
    if (visiting.has(id)) return false;
    const s = state(id);
    if (!s.worker || !s.revision) return false;
    try {
      const model = byId(project, 'model', id);
      const { revision, scope } = await modelSource(project, model);
      if (revision !== s.revision || (configured && scope !== s.scope)) return false;
      const next = new Set([...visiting, id]);
      for (const [name, target] of Object.entries(model.descriptor.inputs ?? {})) {
        if (s.inputs?.[name] !== state(target).version || !await fresh(target, next, true)) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function buildOrder(ids) {
    const order = new Set();
    function visit(target, path, order) {
      if (path.includes(target)) throw new Error('Model dependency cycle: ' + [...path, target].join(' → '));
      if (order.has(target)) return;
      const model = byId(project, 'model', target);
      const inputs = model.descriptor.inputs;
      if (inputs !== undefined && (!inputs || typeof inputs !== 'object' || Array.isArray(inputs))) {
        throw new Error('Invalid inputs for model ' + target + '. Expected a map of input names to model IDs.');
      }
      for (const input of Object.values(model.descriptor.inputs ?? {})) visit(input, [...path, target], order);
      order.add(target);
    }
    for (const id of ids) visit(id, [], order);
    return [...order];
  }

  const rebuild = async (id, options) => buildModel(id, options, buildOrder([id]).slice(0, -1));
  let batch;
  async function buildAll() {
    if (batch) throw new Error('Build All is already running.');
    const order = buildOrder(project.models.map(({ descriptor }) => descriptor.id));
    const operation = batch = { cancelled: false, id: null };
    const results = [];
    try {
      for (const id of order) {
        if (operation.cancelled) throw new Error('Build All was cancelled.');
        operation.id = id;
        const result = await buildModel(id);
        if (operation.cancelled) throw new Error('Build All was cancelled.');
        results.push([id, result]);
      }
      return results;
    } finally {
      batch = undefined;
    }
  }

  async function buildModel(id, { tolerance: previewOverride, force = false, scope: scopeOverride } = {}, upstream = []) {
    const model = byId(project, 'model', id);
    const d = model.descriptor;
    if (d.engine !== 'rhino' && project.project.units && project.project.units !== 'mm') throw new Error('Computational models in this build use millimetres.');
    const s = state(id);
    if (s.publishing) throw new Error('The model is publishing assignments.');
    const ticket = ++s.ticket;
    s.pending?.close();
    s.pending = undefined;
    s.dependency = undefined;
    let worker;
    const checkTicket = () => {
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
    };
    const report = (progress) => { if (s.ticket === ticket) notify(id, { progress }); };
    announce(id, { status: 'building', error: undefined });
    report({ phase: upstream.length ? 'Checking dependencies' : 'Reading source' });
    try {
      for (const target of upstream) {
        const current = await fresh(target, new Set(), true);
        checkTicket();
        if (!current) {
          const operation = buildModel(target);
          s.dependency = { id: target, ticket: state(target).ticket };
          try { await operation; }
          finally { if (s.ticket === ticket) s.dependency = undefined; }
        }
      }
      checkTicket();
      const source = await modelSource(project, model);
      const scope = scopeOverride === undefined ? source.scope : scopeOverride;
      const tolerance = previewOverride ?? source.tolerance;
      if (scope !== null && !d.scopes?.some(({ id }) => id === scope)) throw new Error('Unknown build scope for ' + id + ': ' + scope);
      if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error('Preview tolerance must be positive for ' + id + '.');
      const inputs = {};
      const versions = {};
      for (const [name, target] of Object.entries(d.inputs ?? {})) {
        if (!await fresh(target, new Set(), true)) throw new Error('Input ' + name + ' changed during the build. Rebuild again.');
        const upstream = state(target);
        versions[name] = upstream.version;
        const geometry = await upstream.worker.run('geometry', { ids: d.inputGeometry?.[name] });
        inputs[name] = { geometry, records: upstream.records.map(({ parts, ...record }) => record) };
      }
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      const reuse = !force && s.worker && scope === s.scope && source.geometryRevision === s.geometryRevision && JSON.stringify(versions) === JSON.stringify(s.inputs);
      let result;
      if (reuse) {
        result = await s.worker.run('preview', { tolerance }, report);
      } else {
        const code = d.entry ? await compile(source, d.entry) : undefined;
        if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
        worker = createWorker();
        s.pending = worker;
        result = await worker.run('build', {
          id, engine: d.engine, code, inputs, tolerance, scope, units: project.project.units ?? 'mm',
          upAxis: project.project.upAxis ?? 'Z', parameters: source.parameters,
          assignments: source.assignments, objectProperties: source.objectProperties, bytes: source.bytes, companions: source.companions,
          stepCompanion: source.stepCompanion,
        }, report);
      }
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      report({ phase: 'Publishing result' });
      const current = await modelSource(project, byId(project, 'model', id));
      if (s.ticket !== ticket) throw new Error('Build was cancelled or superseded.');
      if (source.revision !== current.revision) throw new Error('Model source changed during the build. Rebuild again.');
      for (const [name, target] of Object.entries(d.inputs ?? {})) {
        if (versions[name] !== state(target).version || !await fresh(target, new Set(), true)) throw new Error('Input changed during the build.');
      }
      checkTicket();
      const { assignmentRecords, ...published } = result;
      let revision = source;
      if (assignmentRecords !== undefined && scope === null) {
        if (!d.assignments) throw new Error('Declare the model assignments file in model.json.');
        if (JSON.stringify(assignmentRecords) !== JSON.stringify(source.assignments)) {
          const path = sourcePath(model, d.assignments);
          s.publishing = true;
          try {
            report({ phase: 'Saving assignments' });
            const text = JSON.stringify(assignmentRecords, null, 2) + '\n';
            revision = await source.afterWrite(path, text);
            await saveDraft(project.files, path, source.readText(d.assignments), text);
          } finally {
            s.publishing = false;
          }
        }
      }
      if (worker) {
        s.worker?.close();
        s.worker = worker;
        s.pending = undefined;
        s.version++;
      }
      const evaluation = scope != null || Object.values(d.inputs ?? {}).some((target) => state(target).evaluation);
      announce(id, { ...published, scope, evaluation, computeMs: result.computeMs ?? 0, error: undefined, status: 'ready',
        revision: revision.revision, geometryRevision: revision.geometryRevision, inputs: versions });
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
    if (s.publishing) return;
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
    buildAll,
    cancelAll() {
      if (!batch) return;
      batch.cancelled = true;
      if (batch.id) cancel(batch.id);
    },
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
      if (format === '3dm' && !result.exportedCount) {
        const details = result.failures.map(({ id: objectId, message }) => objectId + ': ' + message);
        throw new Error(['3DM export failed for all ' + details.length + ' objects.', ...details].join('\n'));
      }
      const model = byId(project, 'model', id);
      const base = modelExportBase(model, format, s.evaluation ? 'evaluation' : null);
      const path = base + '.' + format;
      await project.files.mkdir(parentPath(path));
      const artifacts = [path];
      let sidecar;
      if (format === 'step') {
        const records = new Map(s.records.map(({ parts, ...record }) => [record.id, record]));
        const objects = result.keys.map(({ id: objectId, key }) => ({
          key, record: records.get(objectId),
        }));
        for (const { id: objectId } of result.keys) records.delete(objectId);
        // Publish the sidecar last and fingerprint the geometry so a failed
        // write cannot silently associate older records with a newer STEP.
        const checksum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(result.data));
        const geometrySha256 = Array.from(new Uint8Array(checksum), (byte) => byte.toString(16).padStart(2, '0')).join('');
        sidecar = {
          schemaVersion: 2, modelId: id, geometry: path.split('/').at(-1), geometrySha256, objects,
          nonGeometricObjects: [...records.values()],
        };
      }
      await project.files.write(path, result.data);
      if (sidecar) {
        const sidecarPath = base + '.objects.json';
        await writeJSON(project.files, sidecarPath, sidecar);
        artifacts.push(sidecarPath);
      }
      const { exportMs, exportedCount, failures } = result;
      return format === '3dm' ? { path, artifacts, exportMs, exportedCount, failures } : { path, artifacts, exportMs };
    },
    close() {
      if (batch) batch.cancelled = true;
      for (const s of states.values()) {
        s.ticket++;
        s.pending?.close();
        s.worker?.close();
      }
      states.clear();
    },
  };
}

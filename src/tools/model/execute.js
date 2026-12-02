import { modelEngine } from './engines.js';
import { readRhino } from './rhino-source.js';
import { readStepCompanion, stepObjectLocations } from './step-companion.js';

function publicRecord(modelId, record) {
  const { shape, parts, ...data } = record;
  return { role: 'result', type: 'object', attributes: {}, relationships: {}, ...data, modelId };
}

export function createEvaluator(importSource, exportRhino) {
  let accepted;
  return async ({ action, payload }, report = () => {}) => {
    if (action === 'build') {
      const start = performance.now();
      report({ phase: 'Loading model inputs' });
      const engine = payload.engine === 'rhino' ? undefined : await modelEngine(payload.engine);
      const previous = accepted;
      let records;
      let assignmentUpdate;
      let companions = payload.companions;
      if (engine) {
        const source = await importSource(payload.code);
        if (typeof source.build !== 'function') throw new Error('A model must export build({ cad, parameters, assignments, inputs }).');
        const invalid = await source.validate?.(payload.parameters);
        if (invalid) throw new Error(String(invalid));
        const inputs = {};
        for (const [name, input] of Object.entries(payload.inputs)) {
          const geometry = Object.create(null);
          inputs[name] = { records: input.records, geometry };
          for (const [id, step] of Object.entries(input.geometry)) {
            geometry[id] = await engine.importStep(step);
          }
          for (const { id, rhinoGuid } of input.records) {
            if (rhinoGuid && geometry[id]) Object.defineProperty(geometry, rhinoGuid, { value: geometry[id] });
          }
        }
        report({ phase: 'Computing geometry' });
        records = await source.build({ report: (phase, done, total) => report({ phase: String(phase), done, total }), cad: engine.cad, parameters: payload.parameters, assignments: payload.assignments, inputs, scope: payload.scope });
        if (source.assign) assignmentUpdate = await source.assign({
          records, assignments: payload.assignments, parameters: payload.parameters, scope: payload.scope,
        });
      } else {
        if (payload.stepCompanion) companions = await readStepCompanion(payload.stepCompanion);
        records = await readRhino(payload.bytes, payload.units, payload.upAxis, companions);
        const locations = payload.stepCompanion ? stepObjectLocations(payload.stepCompanion) : new Map();
        for (const [index, record] of records.entries()) {
          const layer = record.layer?.split('::').at(-1) ?? 'unlayered';
          const type = record.type.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
          record.rhinoGuid = record.id;
          const step = locations.get(record.id);
          if (step) record.stepSource = step;
          record.id = payload.id + '/' + layer + '_' + type + '_' + index;
        }
        if (payload.stepCompanion) {
          const ids = new Set(records.map(({ rhinoGuid }) => rhinoGuid));
          const unknown = Object.keys(companions).find((id) => !ids.has(id));
          if (unknown) throw new Error('STEP companion refers to missing Rhino source ' + unknown + '.');
        }
      }
      if (!Array.isArray(records) || records.some((record) => typeof record.id !== 'string' || !record.id)) {
        throw new Error('A model must return an array of records with nonempty IDs.');
      }
      const ids = new Set(records.map(({ id }) => id));
      if (ids.size !== records.length) throw new Error('Duplicate object IDs in model: ' + payload.id);
      for (const record of records) {
        if (!Object.hasOwn(payload.objectProperties ?? {}, record.id)) continue;
        const locked = payload.objectProperties[record.id]?.locked;
        if (typeof locked === 'boolean') record.locked = locked;
      }
      const computeMs = performance.now() - start;
      const next = { records, engine, payload, companions };
      const preview = previewRecords(next, payload.tolerance, report);
      accepted = next;
      for (const { shape } of previous?.records ?? []) {
        if (shape?.dispose) shape.dispose();
        else shape?.delete?.();
      }
      return {
        ...preview, computeMs,
        assignmentKeys: assignmentUpdate?.keys,
        assignmentRecords: assignmentUpdate?.records,
        missingAssignments: assignmentUpdate ? [] : Object.keys(payload.assignments).filter((id) => !ids.has(id)),
        diagnostics: records.flatMap(({ id, diagnostic }) => diagnostic ? [{ id, message: diagnostic }] : []),
      };
    }
    if (!accepted) throw new Error('Build the model first.');
    if (action === 'preview') return previewRecords(accepted, payload.tolerance, report);
    if (action === 'geometry') {
      if (!accepted.engine) {
        const geometry = Object.create(null);
        const wanted = payload.ids && new Set(payload.ids);
        for (const { id, rhinoGuid } of accepted.records) {
          const step = accepted.companions[rhinoGuid];
          if (step && (!wanted || wanted.has(id) || wanted.has(rhinoGuid))) geometry[id] = step;
        }
        return geometry;
      }
      const result = {};
      for (const { id, shape } of accepted.records) {
        if (shape && (!payload.ids || payload.ids.includes(id))) result[id] = await accepted.engine.exportStep([shape]);
      }
      return result;
    }
    if (!accepted.engine) throw new Error('Reference geometry is already a project source.');
    const start = performance.now();
    const objects = accepted.records.filter(({ shape }) => shape);
    if (!objects.length) throw new Error('The model has no exportable geometry.');
    if (action === 'step') {
      const shapes = objects.map(({ shape }) => shape);
      const keys = objects.map(({ id }, index) => ({ id, key: 'archbook-' + (index + 1) }));
      const data = await accepted.engine.exportStep(shapes, keys.map(({ key }) => key));
      return { data, keys, exportMs: performance.now() - start };
    }
    if (action === '3dm') {
      const { engine, payload: { id, units, upAxis } } = accepted;
      async function* entries() {
        for (const record of objects) {
          const exportedRecord = publicRecord(id, record);
          let step;
          try {
            step = await engine.exportStep([record.shape]);
          } catch (error) {
            yield { record: exportedRecord, failure: 'STEP preparation failed: ' + (error?.message ?? error) };
            continue;
          }
          yield { record: exportedRecord, step };
        }
      }
      return { ...await exportRhino(entries(), units, upAxis), exportMs: performance.now() - start };
    }
    throw new Error('Unknown model operation: ' + action);
  };
}

function previewRecords(result, tolerance, report) {
  const start = performance.now();
  const total = result.records.length;
  const previewProgress = (done) => report({ phase: 'Preparing preview', done, total });
  previewProgress(0);
  const records = result.records.map((record, index) => {
    const parts = record.parts ?? (record.shape ? [result.engine.mesh(record.shape, tolerance)] : []);
    if ((index + 1) % 250 === 0) previewProgress(index + 1);
    return { ...publicRecord(result.payload.id, record), parts };
  });
  return { records, tessellationMs: performance.now() - start };
}

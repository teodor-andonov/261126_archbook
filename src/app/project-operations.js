import { joinPath, parentPath } from '../tools/project/files.js';
import { byId, resourceName } from '../tools/project/project.js';
import { canvasBytes, currentView, renderPage } from './presentation.js';

export async function exportArtwork(project, runtime, type, id, { format, width, height, dpi }) {
  const resource = byId(project, type, id);
  const { descriptor } = resource;
  const started = performance.now();
  const bytes = type === 'view'
    ? await canvasBytes(await currentView(project, runtime, descriptor, width, height))
    : await renderPage(project, runtime, descriptor, format, dpi);
  const path = joinPath(parentPath(resource.path), resourceName(resource) + '.' + format);
  await project.files.write(path, bytes);
  return { path, artifacts: [path], exportMs: performance.now() - started };
}

const summarize = ({ records, computeMs, tessellationMs, missingAssignments, diagnostics }) =>
  ({ count: records.length, computeMs, tessellationMs, missingAssignments, diagnostics });

const id = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Supply a nonempty ' + name + '.');
  return value;
};
const choice = (value, choices) => {
  if (!choices.includes(value)) throw new Error('Choose ' + choices.join(' or ') + '.');
  return value;
};
const number = (value, name, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Invalid ' + name + '.');
  return value;
};

export function agentOperations(session, { rebuild, exportModel, artwork }) {
  return new Map([
    ['project.inspect', () => async () => {
      const { project, models, resources, diagnostics } = session();
      const describe = (resource) => ({ path: resource.path, id: resource.descriptor.id, name: resourceName(resource) });
      return { project, models, views: resources.view.map(describe), pages: resources.page.map(describe), diagnostics };
    }],
    ['model.rebuild', ({ modelId }) => {
      const target = id(modelId, 'modelId');
      return async () => ({ modelId: target, ...summarize(await rebuild(target)) });
    }],
    ['model.buildAll', () => async () => ({
      models: (await rebuild(null)).map(([modelId, result]) => ({ modelId, ...summarize(result) })),
    })],
    ['model.inspect', ({ modelId, query = '', limit = 30 }) => {
      const target = id(modelId, 'modelId');
      const count = number(limit, 'limit', 0, 500);
      if (typeof query !== 'string') throw new Error('Query must be text.');
      return async () => {
        const { runtime } = session();
        if (!await runtime.fresh(target)) throw new Error('Rebuild model ' + target + ' before inspecting.');
        const records = runtime.states.get(target).records.filter((record) =>
          [record.name, record.displayName, record.id, record.type, ...Object.values(record.attributes)].join(' ').toLowerCase().includes(query.toLowerCase()));
        return { modelId: target, matching: records.length, records: records.slice(0, count).map(({ parts, ...record }) => record) };
      };
    }],
    ['model.export', ({ modelId, format }) => {
      const target = id(modelId, 'modelId');
      const output = choice(format, ['step', '3dm']);
      return async () => ({ modelId: target, ...await exportModel(target, output) });
    }],
    ['view.export', ({ viewId, width = 1400, height = 1000 }) => {
      const target = id(viewId, 'viewId');
      const options = { format: 'png', width: number(width, 'width', 1, 8192), height: number(height, 'height', 1, 8192) };
      return async () => ({ viewId: target, ...await artwork('view', target, options) });
    }],
    ['page.export', ({ pageId, format = 'pdf', dpi = 150 }) => {
      const target = id(pageId, 'pageId');
      const options = { format: choice(format, ['pdf', 'png']), dpi: number(dpi, 'dpi', 1, Number.MAX_SAFE_INTEGER) };
      return async () => ({ pageId: target, ...await artwork('page', target, options) });
    }],
  ]);
}

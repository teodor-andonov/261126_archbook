import { resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import { pathToFileURL } from 'node:url';
import { byId, openProject } from '../tools/project/project.js';
import { writeJSON } from '../tools/project/files.js';
import { nodeProjectFiles } from './node-project-files.js';
import { nodeRuntime } from './node-runtime.js';

const help = {
  'project.inspect': [],
  'model.rebuild': ['modelId'],
  'model.buildAll': [],
  'model.inspect': ['modelId', 'optional type or text', 'optional limit'],
  'model.export': ['modelId', 'step or 3dm'],
  'view.export': ['viewId', 'optional width', 'optional height'],
  'page.export': ['pageId', 'png or pdf', 'optional dpi'],
};

function options(args) {
  const commands = [...args];
  const root = commands[0] === '--project' ? commands.splice(0, 2)[1] : '.';
  if (!root) throw new Error('Supply a folder after --project.');
  return { root, commands };
}

export async function main(args) {
  let runtime;
  try {
    const { root, commands } = options(args);
    const [action, ...input] = commands;
    if (!action || action === 'help') {
      console.log(JSON.stringify({ usage: 'run.mjs [--project folder] command args | batch JSON', commands: help }, null, 2));
      return;
    }
    const operations = action === 'batch' ? JSON.parse(input[0] === '--stdin' ? await text(process.stdin) : input[0]) : [[action, ...input]];
    if (!Array.isArray(operations) || operations.some((entry) => !Array.isArray(entry) ||
        (!Object.hasOwn(help, entry[0]) && entry[0] !== 'model.rebuildDependencies'))) {
      throw new Error('Expected a batch of known command arrays.');
    }
    const files = nodeProjectFiles(resolve(root));
    const project = await openProject(files);
    runtime = nodeRuntime(project);
    const responses = [];
    for (const [operation, id, arg, value] of operations) {
      if (operation === 'project.inspect') {
        responses.push({ operation, project: project.project, models: project.models,
          views: project.resources.view.map(({ descriptor }) => ({ id: descriptor.id, name: descriptor.name })),
          pages: project.resources.page.map(({ descriptor }) => ({ id: descriptor.id, name: descriptor.name })),
          diagnostics: project.diagnostics });
      } else if (operation === 'model.rebuild' || operation === 'model.rebuildDependencies') {
        const result = await runtime.rebuild(id);
        responses.push({ operation, id, count: result.records.length, computeMs: result.computeMs,
          tessellationMs: result.tessellationMs, missingAssignments: result.missingAssignments, diagnostics: result.diagnostics });
      } else if (operation === 'model.buildAll') {
        const results = await runtime.buildAll();
        responses.push({ operation, models: results.map(([modelId, result]) => ({
          id: modelId, count: result.records.length, computeMs: result.computeMs, tessellationMs: result.tessellationMs,
        })) });
      } else if (operation === 'model.inspect') {
        if (!await runtime.fresh(id)) throw new Error('Explicitly rebuild model ' + id + ' within the batch first.');
        const query = String(arg ?? '').toLowerCase();
        const records = runtime.states.get(id).records.filter((record) =>
          [record.name, record.id, record.type, ...Object.values(record.attributes)].join(' ').toLowerCase().includes(query));
        responses.push({ operation, id, matching: records.length,
          records: records.slice(0, Math.max(0, Math.min(500, Number(value ?? 30)))).map(({ parts, ...record }) => record) });
      } else if (operation === 'model.export') {
        responses.push({ operation, id, ...await runtime.exportModel(id, arg) });
      } else {
        const type = operation === 'view.export' ? 'view' : 'page';
        const { descriptor } = byId(project, type, id);
        const format = type === 'view' ? 'png' : arg ?? 'pdf';
        if (!['png', 'pdf'].includes(format)) throw new Error('Use png or pdf for a page export.');
        const { renderIndependent } = await import('./render.js');
        const started = performance.now();
        const bytes = await renderIndependent(project, runtime, type, descriptor, {
          width: Number(arg ?? 1400), height: Number(value ?? 1000), format, dpi: Number(value ?? 150),
        });
        const output = 'outputs/' + id.replace(/[^a-z0-9_-]/gi, '_') + '.' + format;
        await files.write(output, bytes);
        responses.push({ operation, id, path: output, exportMs: performance.now() - started });
      }
    }
    console.log(JSON.stringify({ ok: true, results: responses }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ ok: false, message: error?.message ?? String(error) }));
    process.exitCode = 1;
  } finally {
    runtime?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main(process.argv.slice(2));

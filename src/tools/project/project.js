import { discoverProject } from './discover.js';
import { copyTree, joinPath, listTree, parentPath, projectPath, writeJSON } from './files.js';
import { defaultView, workingView } from './views.js';

export async function openProject(files) {
  const discovery = await discoverProject(files);
  if (!discovery.project) throw new Error(discovery.diagnostics[0]?.message ?? 'Project could not be opened.');
  const tree = (await listTree(files)).filter(({ path }) => path !== '.archbook');
  const resources = { view: [], page: [] };
  for (const entry of tree) {
    const match = entry.kind === 'file' && /\.(view|page)\.json$/.exec(entry.path);
    if (!match) continue;
    const type = match[1];
    if (!entry.path.startsWith(type === 'view' ? 'media/views/' : 'media/pages/')) continue;
    try {
      const source = await files.readText(entry.path);
      const descriptor = JSON.parse(source.replace(/^\uFEFF/, ''));
      if (descriptor.schemaVersion !== 1 || typeof descriptor.id !== 'string' || !descriptor.id ||
          typeof descriptor.name !== 'string' || descriptor.type !== type) {
        throw new Error('Invalid ' + type + ' descriptor.');
      }
      if (type === 'view' && (!(descriptor.models === 'all' || Array.isArray(descriptor.models)) || !descriptor.camera || !descriptor.style)) {
        throw new Error('A view requires a model scope, a camera and a style.');
      }
      if (type === 'page' && (!Array.isArray(descriptor.elements) || !(descriptor.width > 0 && descriptor.height > 0))) {
        throw new Error('A page requires positive dimensions and an element list.');
      }
      resources[type].push({ path: entry.path, descriptor, source });
    } catch (error) {
      discovery.diagnostics.push({ code: 'invalid-descriptor', path: entry.path, message: error.message });
    }
  }
  for (const [type, entries] of Object.entries(resources)) {
    const seen = new Set();
    for (const { path, descriptor } of entries) {
      if (seen.has(descriptor.id)) discovery.diagnostics.push({ code: 'duplicate-' + type + '-id', path, id: descriptor.id });
      seen.add(descriptor.id);
      const references = type === 'view'
        ? (Array.isArray(descriptor.models) ? descriptor.models : []).map((id) => ['model', id, discovery.models])
        : (descriptor.elements ?? []).filter((item) => item.type === 'view').map((item) => ['view', item.viewId, resources.view]);
      for (const [kind, id, targets] of references) {
        if (targets.filter((item) => item.descriptor.id === id).length !== 1) {
          discovery.diagnostics.push({ code: 'unresolved-' + kind + '-reference', path, id });
        }
      }
    }
  }
  const project = { ...discovery, resources, tree, files };
  if (project.project.defaultViewId !== undefined && !defaultView(project)) {
    project.diagnostics.push({ code: 'unresolved-default-view', path: 'project.json', id: project.project.defaultViewId });
  }
  return project;
}

export const resourceName = ({ path }) => path.endsWith('/model.json')
  ? parentPath(path).split('/').at(-1)
  : path.split('/').at(-1).replace(/\.(view|page)\.json$/, '');

export function resourcePath(project, type, name) {
  const preferred = name.trim().replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || type;
  const root = 'media/' + type + 's';
  const occupied = new Set(project.tree.map(({ path }) => path.toLowerCase()));
  let stem = preferred;
  for (let suffix = 2; occupied.has(joinPath(root, stem).toLowerCase()); suffix++) stem = preferred + '-' + suffix;
  return joinPath(root, stem, stem + '.' + type + '.json');
}

export async function initializeWorkingView(project) {
  if (project.project.defaultViewId !== undefined) return project;
  const { files } = project;
  const original = await files.readText('project.json');
  const descriptor = JSON.parse(original.replace(/^\uFEFF/, ''));
  if (descriptor.defaultViewId !== undefined) return openProject(files);
  const view = workingView(descriptor.id);
  const existing = project.resources.view.filter(({ descriptor }) => descriptor.id === view.id);
  if (existing.length > 1) throw new Error('Working View ID is ambiguous.');
  if (!existing.length) {
    await writeJSON(files, resourcePath(project, 'view', 'working'), view);
  }
  await saveDraft(files, 'project.json', original, JSON.stringify({ ...descriptor, defaultViewId: view.id }, null, 2) + '\n');
  return openProject(files);
}

export async function createProject(files, name, skillFiles) {
  if (!name?.trim()) throw new Error('A project name is required.');
  if ((await files.list('.')).length) throw new Error('Choose an empty folder for the new project.');
  for (const path of ['models', 'media/views', 'media/pages', 'media/assets', 'documents', 'references']) {
    await files.mkdir(path);
  }
  for (const [path, content] of Object.entries(skillFiles)) await files.write(path, content);
  const id = crypto.randomUUID();
  const view = workingView(id);
  await writeJSON(files, 'media/views/working/working.view.json', view);
  await writeJSON(files, 'project.json', {
    schemaVersion: 1, id, name: name.trim(), units: 'mm', upAxis: 'Z', defaultViewId: view.id,
  });
  return openProject(files);
}

export function byId(project, type, id) {
  const entries = type === 'model' ? project.models : project.resources[type];
  const matches = entries.filter((item) => item.descriptor.id === id);
  if (matches.length !== 1) throw new Error(type + ' ' + id + ' is ' + (matches.length ? 'ambiguous.' : 'missing.'));
  return matches[0];
}

export async function transferProjectEntry(project, source, target, duplicate) {
  const files = project.files;
  projectPath(target);
  if (source === 'project.json' || source === target || target.startsWith(source + '/')) {
    throw new Error('Choose a different project-relative destination.');
  }
  const entry = project.tree.find(({ path }) => path === source);
  if (!entry || project.tree.some(({ path }) => path === target || path.startsWith(target + '/'))) {
    throw new Error('The source is missing or the destination already exists.');
  }
  const startup = project.resources.view.find(({ descriptor }) => descriptor.id === project.project.defaultViewId);
  if (!duplicate && startup && (startup.path === source || startup.path.startsWith(source + '/')) &&
      !(target + startup.path.slice(source.length)).startsWith('media/views/')) {
    throw new Error('Keep the default View inside media/views/.');
  }
  if (entry.kind === 'directory') {
    const nestedModels = project.models.filter(({ path }) => path.startsWith(source + '/'));
    if (duplicate && nestedModels.length && !target.startsWith('models/')) throw new Error('Place model copies inside models/.');
    if (nestedModels.length && !target.startsWith('models/')) throw new Error('Keep model packages inside models/.');
    await copyTree(files, files, source, target);
    if (duplicate) {
      const nestedResources = Object.values(project.resources).flat().filter(({ path }) => path.startsWith(source + '/'));
      for (const { path, descriptor } of [...nestedModels, ...nestedResources]) {
        await writeJSON(files, target + path.slice(source.length), { ...descriptor, id: crypto.randomUUID() });
      }
    }
  } else {
    const resource = Object.values(project.resources).flat().find(({ path }) => path === source);
    if (resource && !target.endsWith('.' + resource.descriptor.type + '.json')) throw new Error('Keep the resource file suffix.');
    if (duplicate && resource) {
      await writeJSON(files, target, { ...resource.descriptor, id: crypto.randomUUID(), name: resource.descriptor.name + ' copy' });
    } else {
      await files.write(target, await files.readBytes(source));
    }
  }
  if (!duplicate) await files.remove(source);
}

export async function saveDraft(files, path, original, updated) {
  if (await files.readText(path) !== original) throw new Error('The file changed on disk. Copy your draft or reload before saving.');
  await files.write(path, updated);
}

export async function newModel(project, folder, engine) {
  const { files } = project;
  projectPath(folder);
  const base = joinPath('models', folder);
  if (project.tree.some(({ path }) => path === base)) throw new Error('That model folder already exists.');
  if (!['replicad', 'smlib'].includes(engine)) throw new Error('Choose SMLib or Replicad.');
  const id = crypto.randomUUID();
  const expression = engine === 'smlib' ? 'cad.Box(100, 100, 100)' : 'cad.makeBaseBox(100, 100, 100)';
  await files.write(joinPath(base, 'source/main.js'), 'export function build({ cad }) {\n  return [{ id: "solid", name: "Solid", shape: ' + expression + ' }];\n}\n');
  await writeJSON(files, joinPath(base, 'model.json'), {
    schemaVersion: 1, id, name: base.split('/').at(-1), engine, entry: 'source/main.js',
    parameters: {}, buildScope: null, previewTolerance: 0.5,
  });
  return id;
}

export const sourcePath = (model, path) => joinPath(parentPath(model.path), projectPath(path).join('/'));

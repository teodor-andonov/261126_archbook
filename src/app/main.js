import { CodeXml, FolderOpen, FolderPlus, ListFilter, PanelRight, X } from 'lucide';
import './style.css';
import './docking/modular-studio-reference.css';
import { createCommands, createContext } from '../core/commands.js';
import { byId, createProject, newModel, openProject, saveDraft, sourcePath, transferProjectEntry } from '../tools/project/project.js';
import { parentPath, projectPath, readJSON, writeJSON } from '../tools/project/files.js';
import { browserProjectFiles } from './browser-files.js';
import { browserRuntime } from './browser-runtime.js';
import { createWorkspace } from './docking/layout.js';
import { button, el, field, iconButton, input, select } from './dom.js';
import { panelDefinitions } from './panels.js';
import { canvasBytes, currentView, newPage, newView, renderPage } from './presentation.js';
import { projectSkillFiles } from './project-skill.js';
import { objectKey } from './scene.js';
import { draftChanged, pageDraft, pageElement } from './page-drafts.js';
import { selectedObjects, selectedPage } from './selection.js';

const runtimeBase = import.meta.env.PROD ? location.href : 'https://teodor-andonov.github.io/261126_archbook/';
const runtimeUrl = new URL('./downloads/archbook-runtime-' + __ARCHBOOK_VERSION__ + '.zip', runtimeBase).href;
const skillFiles = projectSkillFiles(__ARCHBOOK_VERSION__, runtimeUrl);
const demoBase = './demos/canopy-study/';
const context = createContext();
const { state } = context;
const commands = createCommands();
const outlet = document.querySelector('#workspace');
const status = document.querySelector('#status');
const actionPanel = document.querySelector('#workspace-actions');
const dialog = document.querySelector('#popup');
const panelBody = dialog.querySelector('.popup-body');
const panelTitle = dialog.querySelector('h2');
const panels = {};
const updates = {};
let workspace;
let popup;
let previousFocus;
let updateScheduled = false;

function render() {
  if (updateScheduled) return;
  updateScheduled = true;
  queueMicrotask(() => {
    updateScheduled = false;
    for (const [id, update] of Object.entries(updates)) {
      if (panels[id].isConnected) Promise.resolve().then(update).catch((error) => {
        status.textContent = error.message;
      });
    }
  });
}

function log(text, type = 'info') {
  const message = String(text);
  status.textContent = message;
  status.classList.toggle('error', type === 'error');
  if (state.messages.at(-1)?.text === message && state.messages.at(-1)?.type === type) return;
  context.update({ messages: [...state.messages, { text: message, type }].slice(-120) });
}

const modalId = () => popup;
function closePopup() {
  if (!dialog.open) return;
  dialog.close();
  if (popup) {
    const panel = panels[popup];
    const holder = outlet.querySelector('[data-popup-holder]');
    if (holder) holder.replaceWith(panel);
    else panel.remove();
  }
  popup = undefined;
  panelBody.replaceChildren();
  previousFocus?.focus({ preventScroll: true });
}

const commandParent = new Set(['panel.project.popup', 'panel.objects.popup', 'panel.viewer.popup',
  'panel.inspector.popup', 'panel.editor.popup', 'panel.model.popup', 'panel.view.popup',
  'panel.page.popup', 'panel.console.popup', 'panel.commands.popup']);
const run = async (id, ...args) => {
  if (modalId() === 'commands' && !commandParent.has(id)) closePopup();
  try { return await commands.run(id, ...args); }
  catch (error) { log(error?.message ?? error, 'error'); }
};
const app = {
  state, commands, run, render, log, pageDrafts: new Map(),
  panelVisible: (id) => panels[id]?.isConnected && !panels[id].closest('[inert]'),
  records: () => [...(state.runtime?.states.values() ?? [])].flatMap(({ records }) => records),
};
for (const [id, [name, setup]] of Object.entries(panelDefinitions)) {
  panels[id] = el('section', 'panel panel-' + id);
  panels[id].dataset.panel = id;
  updates[id] = setup(panels[id], app);
  commands.add('panel.' + id + '.open', 'Open ' + name, () => openPanel(id));
  commands.add('panel.' + id + '.popup', 'Popup ' + name, () => {
    closePopup();
    const panel = panels[id];
    if (panel.isConnected) {
      const holder = el('div');
      holder.dataset.popupHolder = id;
      panel.replaceWith(holder);
    }
    popup = id;
    panelTitle.textContent = name;
    panelBody.append(panel);
    previousFocus = document.activeElement;
    dialog.showModal();
    render();
    panel.querySelector('input')?.focus();
  });
}
let focusedPanel;
workspace = createWorkspace(outlet, panels, (stack) => {
  const panel = stack?.active;
  if (panel === focusedPanel) return;
  focusedPanel = panel;
  if (panel === 'page' && state.activePage &&
      selectedPage(state) !== state.activePage) {
    context.update({ selection: { type: 'page', pageId: state.activePage }, isolated: false });
  }
});
const central = new Set(['editor', 'model', 'view', 'page', 'objects', 'console']);
const openPanel = (id) => {
  closePopup();
  const edge = id === 'project' ? 'left' : id === 'inspector' ? 'right' : undefined;
  workspace.activate(id, edge || central.has(id) ? 'viewer' : undefined, edge);
  render();
};
context.subscribe(render);
document.addEventListener('workspace:presentation', render);
dialog.querySelector('.popup-header').append(iconButton(X, 'Close popup', closePopup));
dialog.addEventListener('cancel', (event) => { event.preventDefault(); closePopup(); });
dialog.addEventListener('click', (event) => { if (event.target === dialog) closePopup(); });
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'KeyP') {
    event.preventDefault();
    if (popup === 'commands') closePopup(); else run('panel.commands.popup');
  }
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS' && event.target.closest?.('[data-panel="editor"]')) {
    event.preventDefault(); run('editor.save');
  }
});
for (const [id, glyph, label, command, hint] of [
  ['open-project', FolderOpen, 'Open project', 'project.open'],
  ['new-project', FolderPlus, 'New project', 'project.create'],
  ['show-editor', CodeXml, 'Editor', 'panel.editor.open'],
  ['show-inspector', PanelRight, 'Inspector', 'panel.inspector.open'],
  ['show-commands', ListFilter, 'Commands', 'panel.commands.popup', 'Ctrl+Shift+P'],
]) {
  const action = iconButton(glyph, label, () => run(command));
  action.id = id;
  if (hint) action.title += ' (' + hint + ')';
  actionPanel.append(action);
}

function ask(title, fields, action = 'Continue') {
  closePopup();
  return new Promise((resolve) => {
    const formDialog = document.createElement('dialog');
    formDialog.className = 'form-dialog';
    const form = document.createElement('form');
    form.method = 'dialog';
    form.append(el('h2', '', title), ...fields.map(([name, control]) => field(name, control)));
    const controls = el('div', 'toolbar');
    controls.append(button('Cancel', () => formDialog.close('cancel')));
    const submit = el('button', 'primary', action);
    submit.type = 'submit';
    controls.append(submit);
    form.append(controls);
    formDialog.append(form);
    document.body.append(formDialog);
    formDialog.onclose = () => {
      resolve(formDialog.returnValue === 'accept' ? fields.map(([, control]) => control.value) : undefined);
      formDialog.remove();
    };
    form.onsubmit = (event) => { event.preventDefault(); formDialog.close('accept'); };
    formDialog.showModal();
  });
}

function chooseFolder() {
  if (typeof window.showDirectoryPicker !== 'function') throw new Error('Use desktop Chromium or Edge over HTTPS or localhost to open folders.');
  return window.showDirectoryPicker({ mode: 'readwrite', id: 'archbook-project' }).catch((error) => {
    if (error.name === 'AbortError') return undefined;
    throw error;
  });
}

function hasDirtyFiles() {
  return [...app.editor.tabs.values()].some(({ draft, original }) => draft !== original)
    || Boolean(app.modelEditor.dirty)
    || draftChanged(app.viewEditor) || [...app.pageDrafts.values()].some(draftChanged);
}

function attach(project) {
  state.runtime?.close();
  app.editor.tabs.clear(); app.editor.active = null;
  app.modelEditor.id = null; app.viewEditor.id = null; app.viewEditor.draft = null;
  app.pageDrafts.clear();
  const runtime = browserRuntime(project, (id, values) => {
    if (values.status === 'ready') {
      const timings = [values.computeMs && ('compute ' + Math.round(values.computeMs) + ' ms'), 'preview ' + Math.round(values.tessellationMs) + ' ms'].filter(Boolean);
      log(id + ' · ' + values.records.length + ' objects · ' + timings.join(' · '));
      if (values.missingAssignments?.length) log('Unresolved assignments: ' + values.missingAssignments.join(', '), 'warning');
      for (const diagnostic of values.diagnostics ?? []) log(id + '/' + diagnostic.id + ' · ' + diagnostic.message, 'warning');
    }
    render();
  });
  context.update({
    project, runtime, activeModel: project.models[0]?.descriptor.id, selection: null, hidden: new Set(),
    isolated: false, activeView: null, activePage: null, viewerView: null, trusted: false,
  });
  for (const diagnostic of project.diagnostics) log(JSON.stringify(diagnostic), 'warning');
  log('Opened ' + project.project.name + ' · ' + project.models.length + ' model packages');
}
async function refresh() {
  const project = await openProject(state.project.files);
  const ids = (type) => new Set((type === 'model' ? project.models : project.resources[type]).map(({ descriptor }) => descriptor.id));
  const valid = (type, id) => ids(type).has(id) ? id : null;
  const models = ids('model');
  const movedTabs = new Set(project.tree.map(({ path }) => path));
  let selection = state.selection;
  if (selection?.type === 'objects') {
    const refs = selection.refs.filter(({ modelId }) => models.has(modelId));
    selection = refs.length ? { type: 'objects', refs } : null;
  } else if (selection?.type === 'resource' && !movedTabs.has(selection.path)) {
    selection = null;
  } else if ((selection?.type === 'page' || selection?.type === 'page-element') && !valid('page', selection.pageId)) {
    selection = null;
  }
  for (const [id, entry] of app.pageDrafts) {
    if (draftChanged(entry)) continue;
    const saved = project.resources.page.find(({ descriptor }) => descriptor.id === id);
    if (!saved || JSON.stringify(saved.descriptor) !== JSON.stringify(entry.original)) app.pageDrafts.delete(id);
  }
  for (const item of app.editor.tabs.values()) {
    if (!movedTabs.has(item.path)) log('Open file moved or deleted: ' + item.path, 'warning');
  }
  context.update({
    project,
    activeModel: valid('model', state.activeModel) ?? project.models[0]?.descriptor.id,
    activeView: valid('view', state.activeView), activePage: valid('page', state.activePage),
    viewerView: valid('view', state.viewerView),
    selection,
  });
  await state.runtime.refresh(project);
  for (const diagnostic of project.diagnostics) log(JSON.stringify(diagnostic), 'warning');
  return project;
}

const ready = () => Boolean(state.project);
const modelActive = () => ready() && Boolean(state.activeModel);
const viewActive = () => ready() && Boolean(state.activeView);
const pageActive = () => ready() && Boolean(state.activePage);
const nonempty = (value) => {
  if (!value?.trim()) throw new Error('Enter a name.');
  return value.trim();
};
const add = (id, name, execute, condition) => commands.add(id, name, execute, condition);
add('project.open', 'Open project folder', async () => {
  if (hasDirtyFiles()) throw new Error('Save or close your source drafts before switching projects.');
  const handle = await chooseFolder();
  if (handle) attach(await openProject(browserProjectFiles(handle)));
});
add('project.create', 'Create project folder', async () => {
  if (hasDirtyFiles()) throw new Error('Save or close your source drafts before switching projects.');
  const handle = await chooseFolder();
  if (!handle) return;
  const result = await ask('Create project', [['Name', input(handle.name)]], 'Create');
  if (result) attach(await createProject(browserProjectFiles(handle), nonempty(result[0]), skillFiles));
});
add('project.sample', 'Copy sample project to an empty folder', async () => {
  if (hasDirtyFiles()) throw new Error('Save or close your source drafts before switching projects.');
  const handle = await chooseFolder();
  if (!handle) return;
  const files = browserProjectFiles(handle);
  if ((await files.list('.')).length) throw new Error('Choose an empty folder for the sample project.');
  const manifestResponse = await fetch(demoBase + 'manifest.json');
  if (!manifestResponse.ok) throw new Error('Could not load the sample project.');
  const manifest = await manifestResponse.json();
  for (const path of manifest) {
    const response = await fetch(demoBase + path);
    if (!response.ok) throw new Error('Could not copy the sample file ' + path);
    await files.write(path, await response.arrayBuffer());
  }
  for (const [path, content] of Object.entries(skillFiles)) await files.write(path, content);
  attach(await openProject(files));
});
add('project.refresh', 'Refresh project from disk', refresh, ready);
add('project.close', 'Close project', () => {
  if (hasDirtyFiles()) throw new Error('Save or close your source drafts before closing the project.');
  state.runtime.close(); app.editor.tabs.clear(); app.editor.active = null;
  app.pageDrafts.clear();
  context.update({ project: null, runtime: null, selection: null, activeView: null, activePage: null, activeModel: null });
}, ready);
add('project.folder', 'Create a project folder', async () => {
  const result = await ask('Create folder', [['Project-relative path', input('documents/')]], 'Create');
  if (!result) return;
  await state.project.files.mkdir(nonempty(result[0]).replace(/\/$/, '')); await refresh();
}, ready);
for (const [id, duplicate] of [['move', false], ['duplicate', true]]) {
  add('project.' + id, (duplicate ? 'Duplicate' : 'Move or rename') + ' project entry', async (path) => {
    const choices = state.project.tree.map(({ path }) => path);
    if (!path) path = (await ask('Select a project entry', [['Source', select(choices)]], 'Select'))?.[0];
    if (!path) return;
    const result = await ask(duplicate ? 'Duplicate entry' : 'Move entry', [['Destination', input(path)]]);
    if (!result) return;
    await transferProjectEntry(state.project, path, nonempty(result[0]), duplicate);
    await refresh();
  }, ready);
}
add('project.delete', 'Delete project entry', async (path) => {
  if (!path) path = (await ask('Select an entry to delete', [['Source', select(state.project.tree.map(({ path }) => path))]], 'Select'))?.[0];
  if (!path || path === 'project.json') return;
  if ([...app.editor.tabs.keys()].some((file) => file === path || file.startsWith(path + '/'))) throw new Error('Close source tabs in this entry before deleting it.');
  const pages = state.project.resources.page.filter((item) => item.path === path || item.path.startsWith(path + '/'));
  const unsaved = pages.some(({ descriptor }) => draftChanged(app.pageDrafts.get(descriptor.id)));
  const confirmed = await ask('Delete ' + path + '?' + (unsaved ? ' Unsaved page edits will be discarded.' : ''), [], 'Delete');
  if (!confirmed) return;
  await state.project.files.remove(path);
  for (const { descriptor } of pages) app.pageDrafts.delete(descriptor.id);
  await refresh();
}, ready);
add('workspace.reset', 'Reset panel layout', () => workspace.reset());
add('workspace.maximize', 'Maximise or restore panel group', () => workspace.toggleMaximize(), () => Boolean(workspace.focusedPanel));
add('model.new', 'Create model package', async () => {
  const result = await ask('Create model', [['Folder inside models/', input('new-model')], ['Model name', input('New model')],
    ['Engine', select(['smlib', 'replicad'])]], 'Create');
  if (!result) return;
  const id = await newModel(state.project, nonempty(result[0]), nonempty(result[1]), result[2]);
  await refresh(); await commands.run('model.activate', id);
}, ready);
add('model.activate', 'Activate model', async (id) => {
  if (!id) id = (await ask('Activate model', [['Model', select(state.project.models.map(({ descriptor }) => [descriptor.id, descriptor.name]), state.activeModel)]], 'Activate'))?.[0];
  if (!id) return;
  if (app.modelEditor.dirty && id !== state.activeModel) throw new Error('Save or reload the current parameter draft before switching models.');
  context.update({ activeModel: id }); openPanel('model');
}, modelActive);

async function rebuild(id, dependencies, force = false) {
  if (!state.trusted) {
    const answer = await ask('Run executable model source?', [], 'Run trusted project code');
    if (!answer) return;
    context.update({ trusted: true });
  }
  await refresh();
  log('Building ' + id);
  return state.runtime.rebuild(id, { dependencies, tolerance: app.modelEditor.tolerance, scope: app.modelEditor.id === id ? app.modelEditor.scope : null, force });
}
add('model.rebuild', 'Rebuild active model', (id = state.activeModel) => rebuild(id, false), modelActive);
add('model.dependencies', 'Rebuild active model with Dependencies', (id = state.activeModel) => rebuild(id, true), modelActive);
add('model.force', 'Force rebuild active model', () => rebuild(state.activeModel, false, true), modelActive);
add('model.cancel', 'Cancel active model build', (id = state.activeModel) => { state.runtime.cancel(id); log('Cancelled ' + id); }, modelActive);
add('model.export', 'Export active model', async (id = state.activeModel, format) => {
  if (!format) format = (await ask('Export model', [['Format', select(['step', '3dm'])]], 'Export'))?.[0];
  if (format) {
    const result = await state.runtime.exportModel(id, format);
    log('Wrote ' + result.path + ' · ' + Math.round(result.exportMs) + ' ms'); await refresh();
  }
}, modelActive);
add('model.parameters', 'Save model parameters', async () => {
  const local = app.modelEditor;
  const model = byId(state.project, 'model', local.id);
  if (!model.descriptor.parameters) return;
  const next = JSON.stringify(local.values, null, 2) + '\n';
  await saveDraft(state.project.files, sourcePath(model, model.descriptor.parameters), local.savedText, next);
  local.savedText = next; local.dirty = false;
  await refresh(); log('Parameters saved');
}, () => Boolean(app.modelEditor?.id));
add('model.reloadParameters', 'Reload model parameters', async () => {
  app.modelEditor.id = null; app.modelEditor.dirty = false; render();
}, modelActive);
add('selection.set', 'Select object', (record, append = false) => {
  const reference = record && { modelId: record.modelId, id: record.id };
  const refs = append ? [...selectedObjects(state)] : [];
  if (reference) {
    const existing = refs.findIndex((candidate) => objectKey(candidate) === objectKey(reference));
    if (existing === -1) refs.push(reference);
    else refs.splice(existing, 1);
  }
  context.update({ selection: refs.length ? { type: 'objects', refs } : null, isolated: refs.length > 0 && state.isolated });
}, ready);
add('selection.page', 'Select page or element', (pageId, elementId) => {
  if (!pageId) return;
  context.update({
    selection: elementId ? { type: 'page-element', pageId, elementId } : { type: 'page', pageId },
    isolated: false,
  });
}, ready);
add('selection.resource', 'Select project entry', (path) => {
  if (!path) return;
  const page = state.project.resources.page.find((resource) => resource.path === path);
  if (page) return commands.run('selection.page', page.descriptor.id);
  context.update({ selection: { type: 'resource', path }, isolated: false });
}, ready);
add('selection.clear', 'Clear selection', () => {
  const pageId = focusedPanel === 'page' ? state.activePage : null;
  context.update({ selection: pageId ? { type: 'page', pageId } : null, isolated: false });
}, ready);
add('selection.isolate', 'Isolate selected objects', () => context.update({ isolated: selectedObjects(state).length > 0 }), ready);
add('selection.hide', 'Hide selected objects', () => {
  const hidden = new Set([...state.hidden, ...selectedObjects(state).map(objectKey)]);
  if (state.selection?.type === 'objects') context.update({ hidden, selection: null, isolated: false });
}, ready);
add('selection.showAll', 'Show all working-view objects', () => context.update({ hidden: new Set(), isolated: false }), ready);
add('viewer.frame', 'Frame selection or model', () => app.viewport?.frame(), ready);
add('viewer.view', 'Activate a saved view', async (id) => {
  if (id === undefined) id = (await ask('Activate view', [['View', select(state.project.resources.view.map(({ descriptor }) => [descriptor.id, descriptor.name]))]], 'Activate'))?.[0];
  if (id === undefined) return;
  context.update({ viewerView: id, selection: null, hidden: new Set(), isolated: false }); openPanel('viewer');
}, ready);
add('object.assign', 'Save object assignments', async (modelId, ids, field, value) => {
  if (!modelId || !ids?.length) return;
  const model = byId(state.project, 'model', modelId);
  const path = sourcePath(model, model.descriptor.assignments);
  const original = await state.project.files.readText(path);
  const saved = JSON.parse(original);
  for (const id of ids) {
    const entry = saved[id] ??= {};
    if (value === undefined) delete entry[field]; else entry[field] = value;
    if (!Object.keys(entry).length) delete saved[id];
  }
  await saveDraft(state.project.files, path, original, JSON.stringify(saved, null, 2) + '\n');
  await refresh(); log('Saved assignments for ' + ids.length + ' objects');
}, ready);

async function editorOpen(path) {
  if (!path) path = (await ask('Open source file', [['File', select(state.project.tree.filter(({ kind }) => kind === 'file').map(({ path }) => path))]], 'Open'))?.[0];
  if (!path) return;
  if (/\.(3dm|png|jpe?g|pdf|wasm|zip)$/i.test(path)) throw new Error('Choose a text source file.');
  if (!app.editor.tabs.has(path)) {
    const original = await state.project.files.readText(path);
    app.editor.tabs.set(path, { path, original, draft: original });
  }
  app.editor.active = path; openPanel('editor');
}
add('editor.open', 'Open source file', editorOpen, ready);
add('editor.switch', 'Switch source tab', (path) => { if (path) app.editor.active = path; render(); }, ready);
add('editor.save', 'Save active source file', async () => {
  const file = app.editor.tabs.get(app.editor.active);
  if (!file) return;
  if (file.path.endsWith('.json')) JSON.parse(file.draft);
  await saveDraft(state.project.files, file.path, file.original, file.draft);
  file.original = file.draft;
  await refresh(); log('Saved ' + file.path);
}, ready);
add('editor.reload', 'Reload active source file', async () => {
  const file = app.editor.tabs.get(app.editor.active);
  if (!file) return;
  if (file.original !== file.draft && !await ask('Discard the unsaved draft?', [], 'Reload')) return;
  app.editor.tabs.delete(file.path); await editorOpen(file.path);
}, ready);
add('editor.close', 'Close active source file', async () => {
  const file = app.editor.tabs.get(app.editor.active);
  if (!file) return;
  if (file.original !== file.draft && !await ask('Discard the unsaved draft?', [], 'Close file')) return;
  app.editor.tabs.delete(file.path); app.editor.active = [...app.editor.tabs.keys()].at(-1); render();
}, ready);
add('console.clear', 'Clear diagnostic console', () => context.update({ messages: [] }));

for (const [type, factory, active, available] of [['view', newView, 'activeView', viewActive], ['page', newPage, 'activePage', pageActive]]) {
  const editor = type === 'view' ? app.viewEditor : undefined;
  const folder = type === 'view' ? 'media/views/' : 'media/pages/';
  const text = type === 'view' ? 'View' : 'Page';
  add(type + '.new', 'Create saved ' + type, async () => {
    const names = await ask('Create ' + type, [['Name', input('Untitled ' + type)]], 'Create');
    if (!names) return;
    const id = crypto.randomUUID();
    const descriptor = factory(id, nonempty(names[0]), state.project.models.map(({ descriptor }) => descriptor.id));
    await writeJSON(state.project.files, folder + id + '.' + type + '.json', descriptor);
    await refresh(); await commands.run(type + '.open', id);
  }, ready);
  add(type + '.open', 'Open saved ' + type, async (id) => {
    if (!id) id = (await ask('Open ' + type, [[text, select(state.project.resources[type].map(({ descriptor }) => [descriptor.id, descriptor.name]))]], 'Open'))?.[0];
    if (!id) return;
    byId(state.project, type, id);
    if (editor?.id && editor.id !== id && draftChanged(editor)) {
      if (!await ask('Discard the unsaved ' + type + ' draft?', [], 'Discard and open')) return;
    }
    context.update(type === 'page' ? { [active]: id, selection: { type: 'page', pageId: id }, isolated: false } : { [active]: id });
    openPanel(type);
  }, ready);
  add(type + '.save', 'Save current ' + type, async (draft) => {
    const entry = type === 'page' ? pageDraft(app, draft?.id ?? state.activePage) : editor;
    draft ??= entry?.draft;
    if (!draft) return;
    const { path, descriptor } = byId(state.project, type, draft.id);
    const disk = await readJSON(state.project.files, path);
    if (JSON.stringify(disk) !== JSON.stringify(entry.original ?? descriptor)) throw new Error('The ' + type + ' changed on disk. Use the Editor to resolve the conflict.');
    await writeJSON(state.project.files, path, draft);
    entry.original = structuredClone(draft);
    await refresh(); log('Saved ' + draft.name);
  }, type === 'page' ? ready : available);
  add(type + '.reload', 'Reload current ' + type + ' from disk', async () => {
    const entry = type === 'page' ? pageDraft(app, state.activePage) : editor;
    if (draftChanged(entry)) {
      if (!await ask('Discard the unsaved ' + type + ' draft?', [], 'Reload')) return;
    }
    if (type === 'page') app.pageDrafts.delete(state.activePage);
    else { editor.id = null; editor.draft = null; }
    await refresh();
    render();
  }, available);
  add(type + '.duplicate', 'Duplicate current ' + type, async (id = state[active]) => {
    if (!id) return;
    const { descriptor } = byId(state.project, type, id);
    const copy = { ...descriptor, id: crypto.randomUUID(), name: descriptor.name + ' copy' };
    await writeJSON(state.project.files, folder + copy.id + '.' + type + '.json', copy);
    await refresh(); await commands.run(type + '.open', copy.id);
  }, available);
}
add('page.properties.edit', 'Edit page properties', (id, patch) => {
  if (!id || !patch) return;
  const page = pageDraft(app, id).draft;
  if (patch.units && patch.units !== page.units) {
    const multiplier = patch.units === 'mm' ? 25.4 : 1 / 25.4;
    page.width *= multiplier;
    page.height *= multiplier;
    for (const item of page.elements) {
      for (const key of ['x', 'y', 'width', 'height', 'size']) {
        if (Number.isFinite(item[key])) item[key] *= multiplier;
      }
    }
  }
  Object.assign(page, patch);
  render();
}, ready);
add('page.element.add', 'Add page element', async (id = state.activePage, type) => {
  if (!type) type = (await ask('Add page element', [['Type', select(['text', 'view', 'image', 'shape', 'line'])]], 'Add'))?.[0];
  if (!id || !type) return;
  const element = { id: crypto.randomUUID(), type, x: 12, y: 12, width: 80, height: type === 'line' ? 1 : 32 };
  if (type === 'text') Object.assign(element, { text: 'Text', size: 5 });
  if (type === 'view') element.viewId = state.project.resources.view[0]?.descriptor.id ?? '';
  if (type === 'image') element.path = state.project.tree.find(({ path }) => /\.(png|jpe?g)$/i.test(path))?.path ?? '';
  pageDraft(app, id).draft.elements.push(element);
  await commands.run('selection.page', id, element.id);
}, pageActive);
add('page.element.edit', 'Edit page element', (pageId, elementId, patch) => {
  if (!pageId || !elementId || !patch) return;
  const element = pageElement(app, pageId, elementId);
  if (!element) return;
  Object.assign(element, patch);
  render();
}, ready);
add('page.element.order', 'Reorder page element', (pageId, elementId, direction) => {
  if (!pageId || !elementId || ![-1, 1].includes(direction)) return;
  const items = pageDraft(app, pageId).draft.elements;
  const index = items.findIndex(({ id }) => id === elementId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return;
  [items[index], items[target]] = [items[target], items[index]];
  render();
}, ready);
add('page.element.remove', 'Remove page element', (pageId, elementId) => {
  if (!pageId || !elementId) return;
  const page = pageDraft(app, pageId).draft;
  page.elements = page.elements.filter(({ id }) => id !== elementId);
  return commands.run('selection.page', pageId);
}, ready);
add('view.export', 'Export saved view image', async (id = state.activeView) => {
  const values = await ask('Export view PNG', [['Width in pixels', input('1400', 'number')], ['Height in pixels', input('1000', 'number')]], 'Export');
  if (!values) return;
  const { descriptor } = byId(state.project, 'view', id);
  const start = performance.now();
  const image = await currentView(state.project, state.runtime, descriptor, Number(values[0]), Number(values[1]));
  const path = 'outputs/' + id.replace(/[^a-z0-9_-]/gi, '_') + '.png';
  await state.project.files.write(path, await canvasBytes(image));
  log('Wrote ' + path + ' · ' + Math.round(performance.now() - start) + ' ms'); await refresh();
}, viewActive);
add('page.export', 'Export saved presentation page', async (id = state.activePage, format) => {
  if (!format) format = (await ask('Export page', [['Format', select(['pdf', 'png'])]], 'Export'))?.[0];
  if (!format) return;
  const { descriptor } = byId(state.project, 'page', id);
  const start = performance.now();
  const path = 'outputs/' + id.replace(/[^a-z0-9_-]/gi, '_') + '.' + format;
  await state.project.files.write(path, await renderPage(state.project, state.runtime, descriptor, format));
  log('Wrote ' + path + ' · ' + Math.round(performance.now() - start) + ' ms'); await refresh();
}, pageActive);

document.querySelector('#version').textContent = 'v' + __ARCHBOOK_VERSION__ + ' · ' + __ARCHBOOK_COMMIT__;
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => log('Offline setup: ' + error.message, 'warning'));
}
render();

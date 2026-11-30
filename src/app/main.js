import { X } from 'lucide';
import './theme.css';
import './style.css';
import './docking/modular-studio-reference.css';
import { createCommands, createContext } from '../core/commands.js';
import { byId, createProject, newModel, openProject, saveDraft, sourcePath, transferProjectEntry } from '../tools/project/project.js';
import { writeJSON } from '../tools/project/files.js';
import { requestQueue } from '../tools/project/request-queue.js';
import { createAutosave } from './autosave.js';
import { commandIcon } from './command-icons.js';
import { browserProjectFiles } from './browser-files.js';
import { browserRuntime } from './browser-runtime.js';
import { createWorkspace, PANEL_ICONS, PANEL_LABELS } from './docking/layout.js';
import { button, el, field, iconButton, input, select } from './dom.js';
import { commandsPanel, panelDefinitions } from './panels.js';
import { newPage, newView } from './presentation.js';
import { monitorProject } from './project-monitor.js';
import { agentOperations, exportArtwork } from './project-operations.js';
import { projectSkillFiles, updateProjectSkill } from './project-skill.js';
import { annotationKey, objectKey } from './scene.js';
import { pageDraft, pageElement, resourceDraft } from './page-drafts.js';
import { selectedObjects, selectedPage } from './selection.js';

const skillFiles = projectSkillFiles();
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
let refreshQueue = Promise.resolve();
let stopMonitor;
let projectWork;
let projectLockName;
let projectWorkLock;
let switching = false;
const add = (id, name, execute, condition, glyph = commandIcon(id)) => commands.add(id, name, execute, condition, glyph);
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n';
const parseJSON = (value) => JSON.parse(value.replace(/^\uFEFF/, ''));
const affectsModels = ({ path }) => path === 'project.json' || path.startsWith('models/');

function render() {
  if (updateScheduled) return;
  updateScheduled = true;
  queueMicrotask(() => {
    updateScheduled = false;
    if (popup) updatePopup();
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

function closePopup() {
  if (!dialog.open) return;
  dialog.close();
  popup = undefined;
  previousFocus?.focus({ preventScroll: true });
}

const run = async (id, ...args) => {
  if (popup && id !== 'panel.commands.popup') {
    if (id.startsWith('panel.') && id.endsWith('.open')) args.unshift(popup.stackId);
    closePopup();
  }
  try { return await commands.run(id, ...args); }
  catch (error) { log(error?.message ?? error, 'error'); }
};
const retry = button('Retry autosave', () => run('autosave.retry'));
retry.hidden = true;
status.after(retry);
const autosave = createAutosave({
  async saved(label, files) {
    try { await refresh(files); }
    catch (error) { log('Saved ' + label + '. Refresh failed: ' + error.message, 'error'); return; }
    log('Saved ' + label);
  },
  failed(path, error) { log('Autosave ' + path + ': ' + error.message, 'error'); },
  changed() { retry.hidden = !autosave.failures.length; render(); },
});
window.addEventListener('beforeunload', (event) => {
  if (autosave.pending) { event.preventDefault(); event.returnValue = true; }
});
const app = {
  state, commands, run, render, log, autosave, pageDrafts: new Map(), viewDrafts: new Map(), assignments: new Map(),
  save(entry, label, serialize = jsonText, delay) {
    autosave.schedule(state.project.files, entry.path, entry, serialize, label, delay);
  },
  records: () => [...(state.runtime?.states.values() ?? [])].flatMap(({ records }) => records),
};
const popupPanel = el('section', 'panel panel-commands');
panelBody.append(popupPanel);
const updatePopup = commandsPanel(popupPanel, app, () => popup?.panelsOnly
  ? commands.list().filter(({ id }) => id.startsWith('panel.') && id.endsWith('.open'))
  : commands.list());
function showPopup(panelsOnly = false, stackId = workspace.focusedGroup) {
  if (popup) { closePopup(); return; }
  popup = { panelsOnly, stackId };
  panelTitle.textContent = panelsOnly ? 'Open Panel' : 'Commands';
  previousFocus = document.activeElement;
  const search = popupPanel.querySelector('input');
  search.value = '';
  search.placeholder = panelsOnly ? 'Search panels' : 'Search commands';
  search.setAttribute('aria-label', search.placeholder);
  updatePopup();
  dialog.showModal();
  search.focus();
}
for (const [id, setup] of Object.entries(panelDefinitions)) {
  panels[id] = el('section', 'panel panel-' + id);
  panels[id].dataset.panel = id;
  updates[id] = setup(panels[id], app);
  add('panel.' + id + '.open', 'Open ' + PANEL_LABELS[id], (stackId) => openPanel(id, stackId), undefined, PANEL_ICONS[id]);
}
add('panel.commands.popup', 'Open Commands Popup', () => showPopup());
let focusedPanel;
workspace = createWorkspace(outlet, panels, (stack) => {
  const panel = stack?.active;
  if (panel === focusedPanel) return;
  focusedPanel = panel;
  if (panel === 'page' && state.activePage &&
      selectedPage(state) !== state.activePage) {
    context.update({ selection: { type: 'page', pageId: state.activePage }, isolated: false });
  }
  if (panel === 'view' && state.activeView && state.selection?.viewId !== state.activeView) {
    context.update({ selection: { type: 'view', viewId: state.activeView }, isolated: false });
  }
}, (stackId) => showPopup(true, stackId));
function openPanel(id, stackId) {
  workspace.activate(id, stackId);
  render();
}
context.subscribe(render);
document.addEventListener('workspace:presentation', render);
dialog.querySelector('.popup-header').append(iconButton(X, 'Close popup', closePopup));
dialog.addEventListener('cancel', (event) => { event.preventDefault(); closePopup(); });
dialog.addEventListener('click', (event) => { if (event.target === dialog) closePopup(); });
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'KeyP') {
    event.preventDefault();
    if (popup) closePopup(); else run('panel.commands.popup');
  }
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS' && event.target.closest?.('[data-panel="editor"]')) {
    event.preventDefault();
    if (autosave.pending) run('autosave.retry', ({ entry }) => entry === app.editor.file);
  }
});
for (const [id, label, command, hint] of [
  ['open-project', 'Open project', 'project.open'],
  ['new-project', 'New project', 'project.create'],
  ['show-commands', 'Commands', 'panel.commands.popup', 'Ctrl+Shift+P'],
]) {
  const action = iconButton(commandIcon(command), label, () => run(command));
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

function clearDrafts() {
  app.editor.file = null;
  app.modelEditor.entry = null;
  app.modelEditor.id = null;
  app.pageDrafts.clear();
  app.viewDrafts.clear();
  app.assignments.clear();
}

function runProjectWork(execute, ownsLock = false) {
  if (switching || projectWork) throw new Error('An Archbook operation is already running.');
  const run = () => {
    if (switching) throw new Error('Archbook is switching project folders.');
    return execute();
  };
  const controller = projectWorkLock = new AbortController();
  const operation = !ownsLock && navigator.locks
    ? navigator.locks.request(projectLockName, { signal: controller.signal }, run)
    : Promise.resolve().then(run);
  projectWork = operation.finally(() => {
    projectWork = undefined;
    projectWorkLock = undefined;
  });
  return projectWork;
}

async function detach() {
  const monitoring = stopMonitor?.();
  stopMonitor = undefined;
  projectWorkLock?.abort();
  cancelBuild();
  await Promise.allSettled([monitoring, projectWork]);
  state.runtime?.close();
}

async function changeProject(project) {
  if (switching) throw new Error('Archbook is already switching project folders.');
  switching = true;
  try {
    await detach();
    if (project) attach(project);
    else {
      clearDrafts();
      context.update({ project: null, runtime: null, selection: null, activeView: null, activePage: null, activeModel: null });
    }
  } finally {
    switching = false;
  }
}

function attach(project) {
  clearDrafts();
  const runtime = browserRuntime(project, (id, values) => {
    if (values.status === 'building') log('Building ' + id);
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
  watchProject(project, runtime);
}

function watchProject(project, runtime) {
  const { files } = project;
  const lockName = projectLockName = 'archbook:requests:' + project.project.id;
  const operations = agentOperations(() => ({ ...state.project, runtime }), {
    rebuild: (id) => rebuild(id, false, true),
    exportModel: runModelExport,
    artwork: runArtworkExport,
  });
  let queue;
  stopMonitor = monitorProject(files, () => projectWork ? undefined : refresh(files), async (stopped) => {
    if (switching || projectWork) return;
    if (!navigator.locks) throw new Error('The browser does not support coordinating request processing.');
    await navigator.locks.request(lockName, { ifAvailable: true }, async (lock) => {
      if (!lock || stopped() || switching || projectWork) return;
      if (!queue) {
        await files.mkdir('.archbook/requests');
        await files.mkdir('.archbook/results');
        queue = requestQueue(files, operations, () => refresh(files), stopped);
      }
      if (stopped() || switching || projectWork) return;
      const result = await queue((execute) => {
        if (!stopped() && !switching && !projectWork) return runProjectWork(execute, true);
      });
      if (result && !stopped()) log('Agent request ' + result.requestId + ' ' + result.status +
        (result.error ? ' · ' + result.error.message : ''), result.error ? 'error' : 'info');
    });
  }, (message) => log(message, 'warning'));
}
function refresh(files = state.project?.files) {
  const operation = refreshQueue.then(() => refreshProject(files));
  refreshQueue = operation.catch(() => {});
  return operation;
}

async function refreshProject(files) {
  const runtime = state.runtime;
  if (!files || files !== state.project?.files) return;
  const project = await openProject(files);
  if (runtime !== state.runtime) return;
  const ids = (type) => new Set((type === 'model' ? project.models : project.resources[type]).map(({ descriptor }) => descriptor.id));
  const valid = (type, id) => ids(type).has(id) ? id : null;
  const models = ids('model');
  const movedTabs = new Set(project.tree.map(({ path }) => path));
  for (const [type, entries] of [['page', app.pageDrafts], ['view', app.viewDrafts]]) {
    for (const [id, entry] of entries) {
      if (autosave.status(entry) !== 'Saved') continue;
      const saved = project.resources[type].find(({ descriptor }) => descriptor.id === id);
      if (saved?.source !== entry.savedText || saved?.path !== entry.path) entries.delete(id);
    }
  }
  for (const entry of [app.editor.file, app.modelEditor.entry, ...app.assignments.values()].filter(Boolean)) {
    if (autosave.status(entry) !== 'Saved') continue;
    if (!movedTabs.has(entry.path)) {
      if (entry === app.editor.file) {
        app.editor.file = null;
        log('Open file moved or deleted: ' + entry.path, 'warning');
      } else if (entry === app.modelEditor.entry) app.modelEditor.id = null;
      else app.assignments.delete(entry.path);
      continue;
    }
    const raw = await files.readText(entry.path).catch(() => undefined);
    if (runtime !== state.runtime) return;
    if (raw === undefined || raw === entry.savedText || autosave.status(entry) !== 'Saved') continue;
    if (app.editor.file === entry) app.editor.file = { path: entry.path, draft: raw, savedText: raw };
    else if (app.modelEditor.entry === entry) app.modelEditor.id = null;
    else if (app.assignments.get(entry.path) === entry) app.assignments.delete(entry.path);
  }
  let selection = state.selection;
  if (selection?.type === 'objects') {
    const refs = selection.refs.filter(({ modelId }) => models.has(modelId));
    if (refs.length !== selection.refs.length) selection = refs.length ? { type: 'objects', refs } : null;
  } else if ((selection?.type === 'resource' && !movedTabs.has(selection.path)) ||
             (selection?.pageId && !valid('page', selection.pageId)) ||
             (selection?.viewId && !valid('view', selection.viewId))) {
    selection = null;
  }
  context.update({
    project,
    activeModel: valid('model', state.activeModel) ?? project.models[0]?.descriptor.id,
    activeView: valid('view', state.activeView), activePage: valid('page', state.activePage),
    viewerView: valid('view', state.viewerView),
    selection,
  });
  await runtime.refresh(project);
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
function setTheme(mode) {
  if (mode === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try { localStorage.setItem('archbook:theme', mode); } catch {}
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}
try {
  const saved = localStorage.getItem('archbook:theme');
  setTheme(['light', 'dark'].includes(saved) ? saved : 'system');
} catch { setTheme('system'); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (!document.documentElement.dataset.theme) setTheme('system');
});
for (const [mode, label] of [['system', 'Use system theme'], ['light', 'Use light theme'], ['dark', 'Use dark theme']]) {
  add('theme.' + mode, label, () => setTheme(mode));
}
add('autosave.retry', 'Retry pending autosaves', (predicate) => autosave.flush(predicate), () => autosave.pending);
add('project.open', 'Open project folder', async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  await autosave.flush();
  await changeProject(await openProject(browserProjectFiles(handle)));
});
add('project.create', 'Create project folder', async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  const result = await ask('Create project', [['Name', input(handle.name)]], 'Create');
  if (result) {
    await autosave.flush();
    await changeProject(await createProject(browserProjectFiles(handle), nonempty(result[0]), skillFiles));
  }
});
add('project.sample', 'Copy sample project to an empty folder', async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  await autosave.flush();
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
  await changeProject(await openProject(files));
});
add('project.refresh', 'Refresh project from disk', async () => { await autosave.flush(); await refresh(); }, ready);
add('project.agentSkill', 'Update Archbook agent skill', () => runProjectWork(async () => {
  const { files } = state.project;
  await autosave.flush(({ path }) => path === 'AGENTS.md' || path === '.gitignore' || path.startsWith('.agents/skills/archbook/'));
  const customized = await updateProjectSkill(files, async (path, previous, content) => {
    if (previous !== undefined) return saveDraft(files, path, previous, content);
    try {
      await files.readText(path);
    } catch (error) {
      if (error.name !== 'NotFoundError') throw error;
      return files.write(path, content);
    }
    throw new Error('The file appeared on disk during the skill update: ' + path);
  }, async (path, previous) => {
    if (await files.readText(path) !== previous) throw new Error('The file changed on disk: ' + path);
    await files.remove(path);
  });
  await refresh(files);
  log(customized.length ? 'Updated agent guidance. Review customized files: ' + customized.join(', ') : 'Updated Archbook agent skill');
}), ready);
add('project.close', 'Close project', async () => {
  await autosave.flush();
  await changeProject(null);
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
    await autosave.flush(({ path: file }) => file === path || file.startsWith(path + '/'));
    await transferProjectEntry(state.project, path, nonempty(result[0]), duplicate);
    if (!duplicate && (app.editor.file?.path === path || app.editor.file?.path.startsWith(path + '/'))) {
      app.editor.file.path = nonempty(result[0]) + app.editor.file.path.slice(path.length);
    }
    await refresh();
  }, ready);
}
add('project.delete', 'Delete project entry', async (path) => {
  if (!path) path = (await ask('Select an entry to delete', [['Source', select(state.project.tree.map(({ path }) => path))]], 'Select'))?.[0];
  if (!path || path === 'project.json') return;
  if (app.editor.file?.path === path || app.editor.file?.path.startsWith(path + '/')) throw new Error('Close the source file before deleting this entry.');
  await autosave.flush(({ path: file }) => file === path || file.startsWith(path + '/'));
  const confirmed = await ask('Delete ' + path + '?', [], 'Delete');
  if (!confirmed) return;
  await state.project.files.remove(path);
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
  if (id !== state.activeModel) await autosave.flush(({ entry }) => entry === app.modelEditor.entry);
  context.update({ activeModel: id }); openPanel('model');
}, modelActive);

async function rebuild(id, force = false, agent = false) {
  const build = app.build = { runtime: state.runtime, id, started: false };
  render();
  try {
    if (!agent && !state.trusted) {
      const answer = await ask('Run executable model source?', [], 'Run trusted project code');
      if (!answer || state.runtime !== build.runtime) return;
      context.update({ trusted: true });
    }
    await autosave.flush(affectsModels);
    await refresh();
    if (build.cancelled) throw new Error('Build was cancelled.');
    build.started = true;
    const tolerance = agent ? undefined : app.modelEditor.tolerance;
    if (id) {
      const scope = !agent && app.modelEditor.id === id ? app.modelEditor.scope : null;
      return await build.runtime.rebuild(id, { tolerance, scope, force });
    }
    log('Building all models');
    const results = await build.runtime.buildAll({ tolerance });
    log('Built ' + results.length + ' model packages');
    return results;
  } catch (error) {
    if (agent || !build.cancelled) throw error;
  } finally {
    app.build = null;
    render();
  }
}
add('model.rebuild', 'Rebuild active model', (id = state.activeModel) => runProjectWork(() => rebuild(id)), () => modelActive() && !app.build);
add('model.buildAll', 'Build All', () => runProjectWork(() => rebuild(null)), () => Boolean(state.project?.models.length) && !app.build);
add('model.force', 'Force rebuild active model', () => runProjectWork(() => rebuild(state.activeModel, true)), () => modelActive() && !app.build);
function cancelBuild() {
  const build = app.build;
  if (!build) return;
  build.cancelled = true;
  if (!build.started) return;
  if (build.id) build.runtime.cancel(build.id);
  else build.runtime.cancelAll();
  log(build.id ? 'Cancelled ' + build.id : 'Cancelled Build All');
}
add('model.cancel', 'Cancel build', cancelBuild, () => Boolean(app.build?.started));
async function runModelExport(id, format) {
  const { files } = state.project;
  const runtime = state.runtime;
  await autosave.flush(affectsModels);
  await refresh(files);
  const result = await runtime.exportModel(id, format);
  await refresh(files);
  log('Wrote ' + result.path + ' · ' + Math.round(result.exportMs) + ' ms');
  return result;
}
add('model.export', 'Export active model', async (id = state.activeModel, format) => {
  if (!format) format = (await ask('Export model', [['Format', select(['step', '3dm'])]], 'Export'))?.[0];
  if (format) return runProjectWork(() => runModelExport(id, format));
}, modelActive);
add('model.reloadParameters', 'Reload model parameters', async () => {
  if (!await discardDraft(app.modelEditor.entry, 'model parameters')) return;
  app.modelEditor.id = null;
  log('Reloaded model parameters');
  render();
}, () => Boolean(app.modelEditor.entry));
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
  const view = state.project.resources.view.find((resource) => resource.path === path);
  if (view) return commands.run('selection.view', view.descriptor.id);
  context.update({ selection: { type: 'resource', path }, isolated: false });
}, ready);
add('selection.clear', 'Clear selection', () => {
  const pageId = focusedPanel === 'page' ? state.activePage : null;
  const viewId = focusedPanel === 'view' ? state.activeView : null;
  context.update({ selection: pageId ? { type: 'page', pageId } : viewId ? { type: 'view', viewId } : null, isolated: false });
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
  if (id) {
    const { path } = byId(state.project, 'view', id);
    await autosave.flush((job) => job.path === path);
  }
  context.update({ viewerView: id, viewerViewRevision: (state.viewerViewRevision ?? 0) + 1,
    selection: null, hidden: new Set(), isolated: false });
  openPanel('viewer');
}, ready);
add('object.assign', 'Edit object assignments', async (modelId, ids, field, value) => {
  if (!modelId || !ids?.length) return;
  const project = state.project;
  const model = byId(project, 'model', modelId);
  const path = sourcePath(model, model.descriptor.assignments);
  if (!app.assignments.has(path)) {
    const savedText = await project.files.readText(path);
    if (project.files !== state.project?.files) return;
    if (!app.assignments.has(path)) app.assignments.set(path, { path, savedText, draft: parseJSON(savedText) });
  }
  const assignment = app.assignments.get(path);
  for (const id of ids) {
    const entry = assignment.draft[id] ??= {};
    if (value === undefined) delete entry[field]; else entry[field] = value;
    if (!Object.keys(entry).length) delete assignment.draft[id];
  }
  app.save(assignment, 'assignments for ' + ids.length + ' objects');
}, ready);
add('object.reloadAssignments', 'Reload object assignments', async () => {
  for (const entry of app.assignments.values()) {
    if (await discardDraft(entry, 'object assignments')) app.assignments.delete(entry.path);
  }
  render();
}, () => app.assignments.size > 0);

async function editorOpen(path) {
  if (!path) path = (await ask('Open source file', [['File', select(state.project.tree.filter(({ kind }) => kind === 'file').map(({ path }) => path))]], 'Open'))?.[0];
  if (!path) return;
  if (/\.(3dm|png|jpe?g|pdf|wasm|zip)$/i.test(path)) throw new Error('Choose a text source file.');
  if (app.editor.file?.path !== path) {
    await autosave.flush(({ entry, path: file }) => entry === app.editor.file || file === path);
    const savedText = await state.project.files.readText(path);
    app.editor.file = { path, savedText, draft: savedText };
  }
  openPanel('editor');
}
add('editor.open', 'Open source file', editorOpen, ready);
async function discardDraft(entry, label) {
  if (entry && autosave.status(entry) !== 'Saved') {
    if (!await ask('Discard unsaved changes to ' + label + '?', [], 'Discard changes')) return false;
    await autosave.discard(entry);
  }
  return true;
}
add('editor.reload', 'Reload active source file', async () => {
  const file = app.editor.file;
  const savedText = await state.project.files.readText(file.path);
  if (!await discardDraft(file, file.path)) return;
  const latest = await state.project.files.readText(file.path).catch(() => savedText);
  app.editor.file = { path: file.path, draft: latest, savedText: latest };
  log('Reloaded ' + file.path);
  openPanel('editor');
}, () => Boolean(app.editor.file));
add('editor.close', 'Close active source file', async () => {
  const file = app.editor.file;
  try { await autosave.flush(({ entry }) => entry === file); }
  catch { if (!await discardDraft(file, file.path)) return; }
  app.editor.file = null;
  render();
}, () => Boolean(app.editor.file));
add('console.clear', 'Clear diagnostic console', () => context.update({ messages: [] }));

for (const [type, factory, active, available] of [['view', newView, 'activeView', viewActive], ['page', newPage, 'activePage', pageActive]]) {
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
    if (state[active] && state[active] !== id) {
      const old = resourceDraft(app, type, state[active]);
      await autosave.flush(({ entry }) => entry === old);
    }
    context.update({ [active]: id, selection: type === 'page' ? { type, pageId: id } : { type, viewId: id }, isolated: false });
    openPanel(type);
  }, ready);
  add(type + '.reload', 'Reload current ' + type + ' from disk', async (id = selectedResource(type)) => {
    const drafts = type === 'page' ? app.pageDrafts : app.viewDrafts;
    if (!await discardDraft(drafts.get(id), type)) return;
    drafts.delete(id);
    await refresh();
    log('Reloaded ' + type);
    render();
  }, () => Boolean(selectedResource(type)));
  add(type + '.duplicate', 'Duplicate current ' + type, async (id = state[active]) => {
    if (!id) return;
    await autosave.flush(({ path }) => path === byId(state.project, type, id).path);
    const { descriptor } = byId(state.project, type, id);
    const copy = { ...descriptor, id: crypto.randomUUID(), name: descriptor.name + ' copy' };
    await writeJSON(state.project.files, folder + copy.id + '.' + type + '.json', copy);
    await refresh(); await commands.run(type + '.open', copy.id);
  }, available);
}
function selectedResource(type) {
  return type === 'page' ? selectedPage(state) ?? state.activePage : state.selection?.viewId ?? state.activeView;
}

function saveResource(type, id, delay) {
  const entry = resourceDraft(app, type, id);
  app.save(entry, entry.draft.name, undefined, delay);
}

add('selection.view', 'Select view or annotation', (viewId, annotationId) => {
  if (!viewId) return;
  context.update({
    selection: annotationId ? { type: 'view-annotation', viewId, annotationId } : { type: 'view', viewId },
    isolated: false,
  });
}, ready);
add('view.properties.edit', 'Edit view properties', (id, patch, delay) => {
  if (!id || !patch) return;
  Object.assign(resourceDraft(app, 'view', id).draft, patch);
  saveResource('view', id, delay);
}, ready);
add('view.camera', 'Edit view camera', (id, camera) => {
  if (!id || !camera) return;
  return commands.run('view.properties.edit', id, { camera }, 160);
}, viewActive);
add('view.captureVisibility', 'Capture Model Editor visibility', (id = selectedResource('view')) => {
  if (!id) return;
  const hidden = [...state.hidden].map((key) => {
    const [modelId, objectId] = JSON.parse(key);
    return { modelId, id: objectId };
  });
  return commands.run('view.properties.edit', id, { hidden });
}, () => Boolean(selectedResource('view')));
add('view.annotation.add', 'Add view annotation', async (id = state.activeView, data) => {
  if (!data) { openPanel('view'); queueMicrotask(() => app.viewTool?.('label')); return; }
  const annotation = { id: crypto.randomUUID(), ...data };
  const view = resourceDraft(app, 'view', id).draft;
  (view.annotations ??= []).push(annotation);
  saveResource('view', id);
  await commands.run('selection.view', id, annotation.id);
}, viewActive);
add('view.annotation.edit', 'Edit view annotation', (id, key, patch) => {
  if (!id || !key || !patch) return;
  const annotation = resourceDraft(app, 'view', id).draft.annotations?.find((value, index) => annotationKey(value, index) === key);
  if (!annotation) return;
  Object.assign(annotation, patch);
  saveResource('view', id);
}, ready);
add('view.annotation.remove', 'Remove view annotation', (id = state.selection?.viewId, key = state.selection?.annotationId) => {
  if (!id || !key) return;
  const view = resourceDraft(app, 'view', id).draft;
  view.annotations = view.annotations?.filter((value, index) => annotationKey(value, index) !== key);
  saveResource('view', id);
  return commands.run('selection.view', id);
}, () => Boolean(state.selection?.annotationId));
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
  saveResource('page', id);
}, ready);
add('page.element.add', 'Add page element', async (id = state.activePage, type) => {
  if (!type) type = (await ask('Add page element', [['Type', select(['text', 'view', 'image', 'shape', 'line'])]], 'Add'))?.[0];
  if (!id || !type) return;
  const element = { id: crypto.randomUUID(), type, x: 12, y: 12, width: 80, height: type === 'line' ? 1 : 32 };
  if (type === 'text') Object.assign(element, { text: 'Text', size: 5 });
  if (type === 'view') element.viewId = state.project.resources.view[0]?.descriptor.id ?? '';
  if (type === 'image') element.path = state.project.tree.find(({ path }) => /\.(png|jpe?g)$/i.test(path))?.path ?? '';
  pageDraft(app, id).draft.elements.push(element);
  saveResource('page', id);
  await commands.run('selection.page', id, element.id);
}, pageActive);
add('page.element.edit', 'Edit page element', (pageId, elementId, patch) => {
  if (!pageId || !elementId || !patch) return;
  const element = pageElement(app, pageId, elementId);
  if (!element) return;
  Object.assign(element, patch);
  saveResource('page', pageId);
}, ready);
add('page.element.order', 'Reorder page element', (pageId, elementId, direction) => {
  if (!pageId || !elementId || ![-1, 1].includes(direction)) return;
  const items = pageDraft(app, pageId).draft.elements;
  const index = items.findIndex(({ id }) => id === elementId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return;
  [items[index], items[target]] = [items[target], items[index]];
  saveResource('page', pageId);
}, ready);
add('page.element.remove', 'Remove page element', (pageId, elementId) => {
  if (!pageId || !elementId) return;
  const page = pageDraft(app, pageId).draft;
  page.elements = page.elements.filter(({ id }) => id !== elementId);
  saveResource('page', pageId);
  return commands.run('selection.page', pageId);
}, ready);
async function flushArtwork(type, id) {
  const { files } = state.project;
  const { path } = byId(state.project, type, id);
  await autosave.flush((job) => job.path === path || affectsModels(job));
  await refresh(files);
  if (type === 'page') {
    const { descriptor } = byId(state.project, type, id);
    const assets = new Set(descriptor.elements.flatMap((element) => {
      if (element.type === 'view') return [byId(state.project, 'view', element.viewId).path];
      if (element.type === 'image') return [element.path];
      return [];
    }));
    await autosave.flush(({ path }) => assets.has(path));
    await refresh(files);
  }
}
async function runArtworkExport(type, id, options) {
  const runtime = state.runtime;
  await flushArtwork(type, id);
  const project = state.project;
  const result = await exportArtwork(project, runtime, type, id, options);
  await refresh(project.files);
  log('Wrote ' + result.path + ' · ' + Math.round(result.exportMs) + ' ms');
  return result;
}
add('view.export', 'Export saved view image', async (id = state.activeView) => {
  const values = await ask('Export view PNG', [['Width in pixels', input('1400', 'number')], ['Height in pixels', input('1000', 'number')]], 'Export');
  if (!values) return;
  return runProjectWork(() => runArtworkExport('view', id, {
    format: 'png', width: Number(values[0]), height: Number(values[1]),
  }));
}, viewActive);
add('page.export', 'Export saved presentation page', async (id = state.activePage, format) => {
  if (!format) format = (await ask('Export page', [['Format', select(['pdf', 'png'])]], 'Export'))?.[0];
  if (!format) return;
  return runProjectWork(() => runArtworkExport('page', id, { format }));
}, pageActive);

document.querySelector('#version').textContent = 'v' + __ARCHBOOK_VERSION__ + ' · ' + __ARCHBOOK_COMMIT__;
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => log('Offline setup: ' + error.message, 'warning'));
}
render();

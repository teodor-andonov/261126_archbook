import { X } from 'lucide';
import './theme.css';
import './style.css';
import './docking/modular-studio-reference.css';
import { createCommands, createContext } from '../core/commands.js';
import { byId, createProject, initializeWorkingView, newModel, openProject, resourceName, resourcePath, saveDraft, sourcePath, transferProjectEntry } from '../tools/project/project.js';
import { readJSON, writeJSON } from '../tools/project/files.js';
import { requestQueue } from '../tools/project/request-queue.js';
import { createDraftSaves } from './draft-saves.js';
import { defaultView } from '../tools/project/views.js';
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
import { annotationKey, objectKey, objectKeys } from './scene.js';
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
let workspaceWrites = Promise.resolve();
const add = (id, name, execute, condition, glyph = commandIcon(id)) => commands.add(id, name, execute, condition, glyph);
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n';
const parseJSON = (value) => JSON.parse(value.replace(/^\uFEFF/, ''));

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
  status.textContent = message.split('\n', 1)[0];
  status.classList.toggle('error', type === 'error');
  if (state.messages.at(-1)?.text === message && state.messages.at(-1)?.type === type) return;
  context.update({ messages: [...state.messages, { text: message, type }].slice(-120) });
}

const elapsedSeconds = (milliseconds) => (milliseconds / 1000).toFixed(2) + ' s';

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
const saves = createDraftSaves({
  async saved(label, files) {
    try { await refresh(files); }
    catch (error) { log('Saved ' + label + '. Refresh failed: ' + error.message, 'error'); return; }
    log('Saved ' + label);
  },
  changed: render,
});
const lockPreviews = new WeakMap();
window.addEventListener('beforeunload', (event) => {
  if (saves.entries().length) { event.preventDefault(); event.returnValue = true; }
});
const app = {
  state, commands, run, render, log, saves, pageDrafts: new Map(), viewDrafts: new Map(),
  assignments: new Map(), assignmentLoads: new Map(), textDrafts: new Map(), parameterDrafts: new Map(),
  markDraft(entry, label, serialize = jsonText) {
    saves.mark(state.project.files, entry, serialize, label);
  },
  commitDraft(entry) {
    return saves.save(entry).catch((error) => log('Save ' + entry.path + ': ' + error.message, 'error'));
  },
  inspectedView() {
    return state.selection?.viewId ?? (!state.selection ? app.editingView() : null);
  },
  editingView() {
    return editingContext === 'view' ? state.activeView : state.viewerView;
  },
  frameRecords(references) {
    const panel = editingContext === 'view' && state.activeView ? 'view' : 'viewer';
    app.pendingFrame = { panel, references };
    openPanel(panel);
  },
  records: () => [...(state.runtime?.states ?? [])].flatMap(([id, { records }]) => {
    const model = state.project?.models.find(({ descriptor }) => descriptor.id === id);
    const properties = app.parameterDrafts.get(model?.path)?.draft.objectProperties ?? model?.descriptor.objectProperties;
    if (!properties) return records;
    return records.map((record) => {
      const locked = Object.hasOwn(properties, record.id) ? properties[record.id]?.locked : undefined;
      if (typeof locked !== 'boolean' || locked === record.locked) return record;
      const cached = lockPreviews.get(record);
      if (cached?.locked === locked) return cached;
      const preview = { ...record, locked };
      lockPreviews.set(record, preview);
      return preview;
    });
  }),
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
let editingContext;
workspace = createWorkspace(outlet, panels, (stack) => {
  const panel = stack?.active;
  if (panel === focusedPanel) return;
  focusedPanel = panel;
  if (['viewer', 'view'].includes(panel)) editingContext = panel;
  if (panel === 'viewer' && state.selection && state.selection.type !== 'objects') {
    context.update({ selection: null, isolated: false });
  }
  render();
  if (panel === 'page' && state.activePage &&
      selectedPage(state) !== state.activePage) {
    context.update({ selection: { type: 'page', pageId: state.activePage }, isolated: false });
  }
  if (panel === 'view' && state.activeView && state.selection?.viewId !== state.activeView) {
    context.update({ selection: { type: 'view', viewId: state.activeView }, isolated: false });
  }
}, (stackId) => showPopup(true, stackId), (layout) => {
  const files = state.project?.files;
  if (!files) return;
  workspaceWrites = workspaceWrites.then(() => writeJSON(files, 'workspace.json', { schemaVersion: 1, layout }))
    .catch((error) => log('Save workspace: ' + error.message, 'error'));
});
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
  const modified = event.ctrlKey || event.metaKey;
  const editable = event.target.closest?.('input, select, textarea, [contenteditable=true]');
  if (modified && !event.altKey && event.code === 'KeyP' && (!dialog.open || popup)) {
    event.preventDefault();
    if (popup) closePopup(); else run('panel.commands.popup');
  }
  if (!dialog.open && !event.altKey && !event.repeat) {
    if (modified && !event.shiftKey && event.code === 'Enter' && !editable && modelActive() && !app.build) {
      event.preventDefault();
      run('model.rebuild');
    }
    if (!modified && !editable && event.target.closest?.('[data-panel=viewer]')) {
      if (event.code === 'KeyF') run('viewer.frame');
      if (event.key === 'Escape') run('selection.clear');
    }
  }
  if (modified && !event.shiftKey && event.code === 'KeyS' &&
      !document.querySelector('dialog[open]')) {
    const panel = event.target.closest?.('[data-panel]')?.dataset.panel ?? focusedPanel;
    const save = panels[panel]?.querySelector(':scope > .toolbar > [data-panel-save]');
    if (save) {
      event.preventDefault();
      event.target.closest?.('input, select, textarea')?.blur();
      setTimeout(() => save.click(), 0);
    }
  }
});
for (const [id, label, command, hint] of [
  ['open-project', 'Open project', 'project.open'],
  ['new-project', 'New project', 'project.create'],
  ['show-commands', 'Commands', 'panel.commands.popup', 'Ctrl+P or Ctrl+Shift+P'],
]) {
  const action = iconButton(commandIcon(command), label, () => run(command));
  action.id = id;
  if (hint) action.title += ' (' + hint + ')';
  actionPanel.append(action);
}

function ask(title, fields, action = 'Continue', alternate) {
  closePopup();
  return new Promise((resolve) => {
    const formDialog = document.createElement('dialog');
    formDialog.className = 'form-dialog';
    const form = document.createElement('form');
    form.method = 'dialog';
    form.append(el('h2', '', title), ...fields.map(([name, control]) => field(name, control)));
    const controls = el('div', 'toolbar');
    controls.append(button('Cancel', () => formDialog.close('cancel')));
    if (alternate) controls.append(button(alternate, () => formDialog.close('alternate')));
    const submit = el('button', 'primary', action);
    submit.type = 'submit';
    controls.append(submit);
    form.append(controls);
    formDialog.append(form);
    document.body.append(formDialog);
    formDialog.onclose = () => {
      resolve(formDialog.returnValue === 'accept' ? fields.map(([, control]) => control.value)
        : formDialog.returnValue === 'alternate' ? alternate : undefined);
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

const entryWithin = (path) => (entry) => entry.path === path || entry.path.startsWith(path + '/');

async function confirmDrafts(action, predicate) {
  const entries = saves.entries(predicate);
  if (!entries.length) return true;
  const paths = [...new Set(entries.map(({ path }) => path))];
  const choice = await ask('Unsaved changes before ' + action + ' · ' + paths.join(', '), [], 'Save', 'Discard');
  if (!choice) return false;
  if (choice === 'Discard') {
    for (const entry of entries) await saves.discard(entry);
    return true;
  }
  for (const entry of entries) await saves.save(entry);
  return saves.entries(predicate).length ? confirmDrafts(action, predicate) : true;
}

async function openForEditing(files) {
  const project = await openProject(files);
  if (project.project.defaultViewId !== undefined) return project;
  const initialize = async () => initializeWorkingView(await openProject(files));
  try {
    return navigator.locks
      ? await navigator.locks.request('archbook:initialize:' + project.project.id, initialize)
      : await initializeWorkingView(project);
  } catch (error) {
    log('Working View initialization: ' + error.message, 'warning');
    return openProject(files);
  }
}

function clearDrafts() {
  app.pendingFrame = undefined;
  app.editor.file = null;
  app.modelEditor.entry = null;
  app.modelEditor.id = null;
  app.pageDrafts.clear();
  app.viewDrafts.clear();
  app.assignments.clear();
  app.assignmentLoads.clear();
  app.textDrafts.clear();
  app.parameterDrafts.clear();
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
  await Promise.allSettled([monitoring, projectWork, workspaceWrites]);
  state.runtime?.close();
}

async function changeProject(project) {
  if (switching) throw new Error('Archbook is already switching project folders.');
  switching = true;
  try {
    await detach();
    if (project) {
      let savedWorkspace;
      if (project.tree.some(({ path, kind }) => path === 'workspace.json' && kind === 'file')) {
        try { savedWorkspace = await readJSON(project.files, 'workspace.json'); }
        catch (error) { log('Read workspace: ' + error.message, 'warning'); }
      }
      attach(project);
      workspace.load(savedWorkspace?.schemaVersion === 1 ? savedWorkspace.layout : undefined);
    } else {
      clearDrafts();
      context.update({ project: null, runtime: null, selection: null, activeView: null, activePage: null, activeModel: null, viewerView: null });
      workspace.load();
    }
  } finally {
    switching = false;
  }
}

function attach(project) {
  clearDrafts();
  const runtime = browserRuntime(project, (id, values) => {
    if (values.progress) { buildProgress(id, values.progress); return; }
    if (values.status === 'building') log('Building ' + id);
    if (values.status === 'ready') {
      const model = state.project.models.find(({ descriptor }) => descriptor.id === id);
      if (values.scope === null && values.assignmentKeys && model?.descriptor.assignments) {
        const path = sourcePath(model, model.descriptor.assignments);
        const entry = app.assignments.get(path);
        if (entry && !saves.has(entry)) app.assignments.delete(path);
      }
      const timings = [values.computeMs !== undefined && ('compute ' + elapsedSeconds(values.computeMs)), 'preview ' + elapsedSeconds(values.tessellationMs)].filter(Boolean);
      log(id + ' · ' + values.records.length + ' objects · ' + timings.join(' · '));
      if (values.missingAssignments?.length) log('Unresolved assignments: ' + values.missingAssignments.join(', '), 'warning');
      for (const diagnostic of values.diagnostics ?? []) log(id + '/' + diagnostic.id + ' · ' + diagnostic.message, 'warning');
    }
    render();
  });
  context.update({
    project, runtime, activeModel: project.models[0]?.descriptor.id, selection: null, hidden: new Set(), workingObjectLocks: [],
    isolated: false, activeView: null, activePage: null, viewerView: defaultView(project)?.id ?? null,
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
        await files.mkdir('.agents/requests');
        await files.mkdir('.agents/results');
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
      const matches = project.resources[type].filter(({ descriptor }) => descriptor.id === id);
      const saved = matches.length === 1 ? matches[0] : undefined;
      if (saves.has(entry)) {
        if (saved && saves.status(entry) !== 'Saving…') entry.path = saved.path;
        continue;
      }
      if (saved?.source !== entry.savedText || saved?.path !== entry.path) entries.delete(id);
    }
  }
  for (const entries of [app.textDrafts, app.parameterDrafts, app.assignments]) {
    for (const [path, entry] of entries) {
      if (saves.has(entry)) continue;
      const raw = movedTabs.has(path) ? await files.readText(path).catch(() => undefined) : undefined;
      if (runtime !== state.runtime) return;
      if (saves.has(entry) || raw === entry.savedText) continue;
      entries.delete(path);
      if (app.editor.file === entry) {
        app.editor.file = raw === undefined ? null : { path, draft: raw, savedText: raw };
        if (app.editor.file) entries.set(path, app.editor.file);
        else log('Open file moved or deleted: ' + path, 'warning');
      }
      if (app.modelEditor.entry === entry) app.modelEditor.id = null;
    }
  }
  const availableView = (id) => project.resources.view.filter(({ descriptor }) => descriptor.id === id).length === 1 ? id : null;
  let selection = state.selection;
  if (selection?.type === 'objects') {
    const refs = selection.refs.filter(({ modelId }) => models.has(modelId));
    if (refs.length !== selection.refs.length) selection = refs.length ? { type: 'objects', refs } : null;
  } else if ((selection?.type === 'resource' && !movedTabs.has(selection.path)) ||
             (selection?.pageId && !valid('page', selection.pageId)) ||
             (selection?.viewId && !availableView(selection.viewId))) {
    selection = null;
  }
  context.update({
    project,
    activeModel: valid('model', state.activeModel) ?? project.models[0]?.descriptor.id,
    activeView: availableView(state.activeView), activePage: valid('page', state.activePage),
    viewerView: availableView(state.viewerView) ?? defaultView(project)?.id ?? null,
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

add('draft.review', 'Review unsaved drafts', async () => {
  const entries = saves.entries();
  const choice = await ask('Review unsaved drafts', [['Draft', select(entries.map((entry, index) =>
    [String(index), entry.path + (typeof entry.draft === 'string' ? ' (Text Editor)' : '')]))]], 'Review');
  if (!choice) return;
  const entry = entries[Number(choice[0])];
  const text = el('textarea', 'json');
  text.readOnly = true;
  text.rows = 12;
  text.cols = 60;
  text.value = typeof entry.draft === 'string' ? entry.draft : jsonText(entry.draft);
  await ask(entry.path, [['Draft contents', text]], 'Done');
}, () => saves.entries().length > 0);
const nonempty = (value) => {
  if (!value?.trim()) throw new Error('Enter a name.');
  return value.trim();
};
function setTheme(mode) {
  if (mode === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try { localStorage.setItem('archbook:theme', mode); } catch {}
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
  render();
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
add('project.open', 'Open project folder', async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  if (!await confirmDrafts('switching projects')) return;
  await changeProject(await openForEditing(browserProjectFiles(handle)));
});
add('project.create', 'Create project folder', async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  const result = await ask('Create project', [['Name', input(handle.name)]], 'Create');
  if (result) {
    if (!await confirmDrafts('switching projects')) return;
    await changeProject(await createProject(browserProjectFiles(handle), nonempty(result[0]), skillFiles));
  }
});
add('project.sample', 'Copy sample project to an empty folder', async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  if (!await confirmDrafts('switching projects')) return;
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
  await changeProject(await openForEditing(files));
});
add('project.refresh', 'Refresh project from disk', () => refresh(), ready);
add('project.agentSkill', 'Update Archbook agent skill', () => runProjectWork(async () => {
  const { files } = state.project;
  if (!await confirmDrafts('updating agent guidance', ({ path }) =>
    path === 'AGENTS.md' || path === '.gitignore' || path.startsWith('.agents/skills/archbook/'))) return;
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
  if (await confirmDrafts('closing the project')) await changeProject(null);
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
    if (!duplicate && !await confirmDrafts('moving ' + path, entryWithin(path))) return;
    await transferProjectEntry(state.project, path, nonempty(result[0]), duplicate);
    if (!duplicate && (app.editor.file?.path === path || app.editor.file?.path.startsWith(path + '/'))) {
      const entry = app.editor.file;
      app.textDrafts.delete(entry.path);
      entry.path = nonempty(result[0]) + entry.path.slice(path.length);
      app.textDrafts.set(entry.path, entry);
    }
    await refresh();
  }, ready);
}
add('project.delete', 'Delete project entry', async (path) => {
  if (!path) path = (await ask('Select an entry to delete', [['Source', select(state.project.tree.map(({ path }) => path))]], 'Select'))?.[0];
  if (!path || path === 'project.json') return;
  const startup = state.project.resources.view.find(({ descriptor }) => descriptor.id === state.project.project.defaultViewId);
  if (startup && entryWithin(path)(startup)) throw new Error('Choose another default View in project.json before deleting this entry.');
  const confirmed = await ask('Delete ' + path + '?', [], 'Delete');
  if (!confirmed) return;
  if (!await confirmDrafts('deleting ' + path, entryWithin(path))) return;
  await state.project.files.remove(path);
  await refresh();
}, ready);
add('workspace.reset', 'Reset panel layout', () => workspace.reset());
add('workspace.maximize', 'Maximise or restore panel group', () => workspace.toggleMaximize(), () => Boolean(workspace.focusedPanel));
add('model.new', 'Create model package', async () => {
  const result = await ask('Create model', [['Folder inside models/', input('new-model')],
    ['Engine', select(['smlib', 'replicad'])]], 'Create');
  if (!result) return;
  const id = await newModel(state.project, nonempty(result[0]), result[1]);
  await refresh(); await commands.run('model.activate', id);
}, ready);
add('model.activate', 'Activate model', async (id) => {
  if (!id) id = (await ask('Activate model', [['Model', select(state.project.models.map((resource) => [resource.descriptor.id, resourceName(resource)]), state.activeModel)]], 'Activate'))?.[0];
  if (!id) return;
  context.update({ activeModel: id }); openPanel('model');
}, modelActive);

function showBuildProgress() {
  const build = app.build;
  if (!build) return;
  const seconds = Math.floor((performance.now() - build.startedAt) / 1000);
  status.textContent = build.message + ' · ' + seconds + ' s';
  status.classList.remove('error');
}

function buildProgress(id, { phase, done, total }) {
  const build = app.build;
  if (!build) return;
  const label = id + ' · ' + phase;
  if (label !== build.phase) log(label);
  build.phase = label;
  build.message = label + (Number.isFinite(total) && total > 0 ? ' · ' + done + ' of ' + total : '');
  showBuildProgress();
}

async function rebuild(id, force = false, agent = false) {
  const build = app.build = { runtime: state.runtime, id, started: false, startedAt: performance.now(), message: id ? 'Preparing build for ' + id : 'Preparing Build All' };
  const timer = setInterval(showBuildProgress, 1000);
  log(build.message);
  showBuildProgress();
  render();
  try {
    await refresh();
    if (build.cancelled) throw new Error('Build was cancelled.');
    build.started = true;
    if (id) {
      return await build.runtime.rebuild(id, { force });
    }
    log('Building all models');
    const results = await build.runtime.buildAll();
    log('Built ' + results.length + ' model packages');
    return results;
  } catch (error) {
    if (agent || !build.cancelled) throw error;
  } finally {
    clearInterval(timer);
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
  log('Exporting ' + id + ' to ' + format.toUpperCase());
  await refresh(files);
  const result = await runtime.exportModel(id, format);
  await refresh(files);
  const summary = 'Wrote ' + result.path + ' · ' + elapsedSeconds(result.exportMs);
  if (result.failures?.length) {
    const counts = result.exportedCount + ' exported, ' + result.failures.length + ' failed';
    const details = result.failures.map(({ id, message }) => id + ': ' + message);
    log([summary + ' · ' + counts, ...details].join('\n'), 'warning');
  } else log(summary);
  return result;
}
add('model.export', 'Export active model', async (id = state.activeModel, format) => {
  if (!format) format = (await ask('Export model', [['Format', select(['step', '3dm'])]], 'Export'))?.[0];
  if (format) return runProjectWork(() => runModelExport(id, format));
}, modelActive);
add('model.reloadParameters', 'Reload model settings', async () => {
  const entry = app.modelEditor.entry;
  if (!await confirmDrafts('reloading model settings', (draft) => draft === entry)) return;
  if (entry) app.parameterDrafts.delete(entry.path);
  app.modelEditor.id = null;
  log('Reloaded model settings');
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
add('selection.group', 'Select objects', (records, append = false) => {
  const refs = new Map((append ? selectedObjects(state) : []).map((reference) => [objectKey(reference), reference]));
  const remove = append && records.every((record) => refs.has(objectKey(record)));
  for (const { modelId, id } of records) {
    const key = objectKey({ modelId, id });
    if (remove) refs.delete(key);
    else refs.set(key, { modelId, id });
  }
  context.update({ selection: refs.size ? { type: 'objects', refs: [...refs.values()] } : null,
    isolated: refs.size > 0 && state.isolated });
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
  if (app.editingView() && selectedObjects(state).length) {
    return commands.run('view.visibility', selectedObjects(state), false);
  }
  const hidden = new Set([...state.hidden, ...selectedObjects(state).map(objectKey)]);
  if (state.selection?.type === 'objects') context.update({ hidden, selection: null, isolated: false });
}, ready);
add('selection.showAll', 'Show all working-view objects', () => context.update({ hidden: new Set(), isolated: false }), ready);
add('viewer.frame', 'Frame selection or model', () => app.viewport?.frame(selectedObjects(state)), ready);
async function discardView(previous, next) {
  if (!previous || previous === next) return;
  const entry = app.viewDrafts.get(previous);
  if (!entry) return;
  await saves.discard(entry);
  app.viewDrafts.delete(previous);
}
add('viewer.view', 'Activate a saved view', async (id) => {
  if (id === undefined) id = (await ask('Activate view', [['View', select(state.project.resources.view.map((resource) => [resource.descriptor.id, resourceName(resource)]))]], 'Activate'))?.[0];
  if (id === undefined) return;
  if (id) byId(state.project, 'view', id);
  const next = id ?? defaultView(state.project)?.id ?? null;
  await discardView(state.viewerView, next);
  context.update({ viewerView: next, viewerViewRevision: (state.viewerViewRevision ?? 0) + 1,
    selection: null, hidden: new Set(), workingObjectLocks: [], isolated: false });
  openPanel('viewer');
}, ready);
add('object.lock', 'Edit global object lock', async (modelId, ids, locked) => {
  const project = state.project;
  const model = byId(project, 'model', modelId);
  const build = state.runtime.states.get(modelId);
  if (!ids.length || build?.scope != null || build?.status === 'building') return;
  const raw = app.parameterDrafts.has(model.path) ? undefined : await project.files.readText(model.path);
  if (project.files !== state.project?.files || build?.scope != null || build?.status === 'building') return;
  let entry = app.parameterDrafts.get(model.path);
  if (!entry) {
    const draft = JSON.parse(raw.replace(/^\uFEFF/, ''));
    const legacy = typeof draft.parameters === 'string'
      ? JSON.parse((await project.files.readText(sourcePath(model, draft.parameters))).replace(/^\uFEFF/, '')) : undefined;
    if (project.files !== state.project?.files || build?.scope != null || build?.status === 'building') return;
    entry = app.parameterDrafts.get(model.path) ?? { path: model.path, savedText: raw, draft, legacy };
    app.parameterDrafts.set(model.path, entry);
  }
  const properties = { ...entry.draft.objectProperties };
  for (const id of ids) {
    Object.defineProperty(properties, id, { enumerable: true, configurable: true,
      value: { ...(Object.hasOwn(properties, id) ? properties[id] : {}), locked } });
  }
  entry.draft.objectProperties = properties;
  app.markDraft(entry, 'object properties for ' + resourceName(model));
}, ready);
add('object.assign', 'Edit object assignments', async (modelId, ids, field, value) => {
  if (!modelId || !ids?.length) return;
  const project = state.project;
  const model = byId(project, 'model', modelId);
  const build = state.runtime.states.get(modelId);
  const assignmentKeys = build?.assignmentKeys;
  const keys = assignmentKeys ? ids.map((id) => assignmentKeys[id]) : ids;
  if (build?.scope != null || build?.status === 'building' || keys.some((key) => !key)) return;
  if (!model.descriptor.assignments || !model.descriptor.editable?.some(({ id }) => id === field)) return;
  const path = sourcePath(model, model.descriptor.assignments);
  if (!app.assignments.has(path)) {
    if (!app.assignmentLoads.has(path)) app.assignmentLoads.set(path, project.files.readText(path));
    const load = app.assignmentLoads.get(path);
    const savedText = await load.finally(() => {
      if (app.assignmentLoads.get(path) === load) app.assignmentLoads.delete(path);
    });
    if (project.files !== state.project?.files) return;
    if (!app.assignments.has(path)) app.assignments.set(path, { path, savedText, draft: parseJSON(savedText) });
  }
  if (build?.scope != null || build?.status === 'building' || build?.assignmentKeys !== assignmentKeys) return;
  const assignment = app.assignments.get(path);
  for (const id of keys) {
    const entry = assignment.draft[id] ??= {};
    if (value === undefined) delete entry[field]; else entry[field] = value;
    if (!Object.keys(entry).length) delete assignment.draft[id];
  }
  app.markDraft(assignment, 'assignments for ' + ids.length + ' objects');
}, ready);
add('object.reloadAssignments', 'Reload object assignments', async () => {
  if (!await confirmDrafts('reloading object assignments', (entry) => app.assignments.get(entry.path) === entry)) return;
  app.assignments.clear();
  render();
}, () => app.assignments.size > 0);

async function editorOpen(path, line) {
  if (!path) path = (await ask('Open source file', [['File', select(state.project.tree.filter(({ kind }) => kind === 'file').map(({ path }) => path))]], 'Open'))?.[0];
  if (!path) return;
  if (/\.(3dm|png|jpe?g|pdf|wasm|zip)$/i.test(path)) throw new Error('Choose a text source file.');
  if (app.editor.file?.path !== path) {
    let entry = app.textDrafts.get(path);
    if (!entry) {
      const project = state.project;
      const savedText = await project.files.readText(path);
      if (project.files !== state.project?.files) return;
      entry = { path, savedText, draft: savedText };
      app.textDrafts.set(path, entry);
    }
    app.editor.file = entry;
  }
  app.editor.line = line;
  openPanel('editor');
}
add('editor.open', 'Open source file', editorOpen, ready);
add('editor.reload', 'Reload active source file', async () => {
  const file = app.editor.file;
  if (!await confirmDrafts('reloading ' + file.path, (entry) => entry === file)) return;
  const latest = await state.project.files.readText(file.path);
  app.editor.file = { path: file.path, draft: latest, savedText: latest };
  app.textDrafts.set(file.path, app.editor.file);
  log('Reloaded ' + file.path);
  openPanel('editor');
}, () => Boolean(app.editor.file));
add('editor.close', 'Close active source file', async () => {
  const file = app.editor.file;
  if (!await confirmDrafts('closing ' + file.path, (entry) => entry === file)) return;
  app.textDrafts.delete(file.path);
  app.editor.file = null;
  render();
}, () => Boolean(app.editor.file));
add('editor.wrap', 'Toggle Word Wrap', () => app.editor.toggleWrap(), () => Boolean(app.editor?.file));
add('console.clear', 'Clear diagnostic console', () => context.update({ messages: [] }));

for (const [type, factory, active, available] of [['view', newView, 'activeView', viewActive], ['page', newPage, 'activePage', pageActive]]) {
  const text = type === 'view' ? 'View' : 'Page';
  add(type + '.new', 'Create saved ' + type, async () => {
    const names = await ask('Create ' + type, [['Name', input('Untitled ' + type)]], 'Create');
    if (!names) return;
    const id = crypto.randomUUID();
    const name = nonempty(names[0]);
    const descriptor = factory(id, name, state.project.models.map(({ descriptor }) => descriptor.id));
    await writeJSON(state.project.files, resourcePath(state.project, type, name), descriptor);
    await refresh(); await commands.run(type + '.open', id);
  }, ready);
  add(type + '.open', 'Open saved ' + type, async (id) => {
    if (!id) id = (await ask('Open ' + type, [[text, select(state.project.resources[type].map((resource) => [resource.descriptor.id, resourceName(resource)]))]], 'Open'))?.[0];
    if (!id) return;
    byId(state.project, type, id);
    if (type === 'view') await discardView(state.activeView, id);
    context.update({ [active]: id, selection: type === 'page' ? { type, pageId: id } : { type, viewId: id }, isolated: false });
    openPanel(type);
  }, ready);
  add(type + '.reload', 'Reload current ' + type + ' from disk', async (id = selectedResource(type)) => {
    const drafts = type === 'page' ? app.pageDrafts : app.viewDrafts;
    if (!await confirmDrafts('reloading the ' + type.toLowerCase(), (entry) => entry === drafts.get(id))) return;
    drafts.delete(id);
    await refresh();
    log('Reloaded ' + type);
    render();
  }, () => Boolean(selectedResource(type)));
  add(type + '.duplicate', 'Duplicate current ' + type, async (id = state[active]) => {
    if (!id) return;
    const resource = byId(state.project, type, id);
    const name = resourceName(resource) + '-copy';
    const copy = { ...resource.descriptor, id: crypto.randomUUID(), name };
    await writeJSON(state.project.files, resourcePath(state.project, type, name), copy);
    await refresh(); await commands.run(type + '.open', copy.id);
  }, available);
}
function selectedResource(type) {
  return type === 'page' ? selectedPage(state) ?? state.activePage : app.inspectedView() ?? state.activeView;
}

function markResource(type, id) {
  const entry = resourceDraft(app, type, id);
  app.markDraft(entry, resourceName(entry));
}

add('selection.view', 'Select view or annotation', (viewId, annotationId) => {
  if (!viewId) return;
  context.update({
    selection: annotationId ? { type: 'view-annotation', viewId, annotationId } : { type: 'view', viewId },
    isolated: false,
  });
}, ready);
add('view.properties.edit', 'Edit view properties', (id, patch) => {
  if (!id || !patch) return;
  Object.assign(resourceDraft(app, 'view', id).draft, patch);
  markResource('view', id);
}, ready);
add('view.camera', 'Edit view camera', (id, camera) => {
  if (!id || !camera) return;
  return commands.run('view.properties.edit', id, { camera });
}, ready);
add('view.captureCamera', 'Capture current camera', (id = selectedResource('view')) => {
  const snapshot = editingContext === 'view' ? app.viewViewport?.snapshot : app.viewport?.snapshot;
  if (snapshot) return commands.run('view.camera', id, snapshot());
}, () => Boolean(selectedResource('view')));
add('view.visibility', 'Set view visibility', (records, visible, modelId) => {
  const id = app.editingView();
  if (!id) {
    const hidden = new Set(state.hidden);
    for (const record of records) visible ? hidden.delete(objectKey(record)) : hidden.add(objectKey(record));
    context.update({ hidden, isolated: false });
    return;
  }
  const view = resourceDraft(app, 'view', id).draft;
  const allModels = state.project.models.map(({ descriptor }) => descriptor.id);
  const patch = {};
  if (modelId || visible) {
    const models = new Set(view.models === 'all' ? allModels : view.models);
    if (modelId && !visible) models.delete(modelId);
    else for (const target of modelId ? [modelId] : records.map(({ modelId }) => modelId)) models.add(target);
    const sameModels = allModels.length === models.size && allModels.every((target) => models.has(target));
    patch.models = sameModels ? 'all' : [...models];
  }
  if (!modelId) {
    const resolveKey = objectKeys(records);
    const hidden = new Map((view.hidden ?? []).map((ref) => [resolveKey(ref), ref]));
    for (const { modelId, id } of records) {
      const key = objectKey({ modelId, id });
      if (visible) hidden.delete(key);
      else hidden.set(key, { modelId, id });
    }
    patch.hidden = [...hidden.values()];
  }
  return commands.run('view.properties.edit', id, patch);
}, ready);
add('view.lock', 'Set view lock', (records, locked, modelId) => {
  const id = app.editingView();
  const view = id ? resourceDraft(app, 'view', id).draft : null;
  const previous = view?.objectLocks ?? (id ? [] : state.workingObjectLocks ?? []);
  const resolveKey = objectKeys(records);
  const targets = new Set(records.map(objectKey));
  const objectLocks = previous.filter((rule) => modelId ? rule.modelId !== modelId :
    rule.id === undefined || !targets.has(resolveKey(rule)));
  if (modelId) objectLocks.push({ modelId, locked });
  else for (const { modelId, id } of records) objectLocks.push({ modelId, id, locked });
  if (id) return commands.run('view.properties.edit', id, { objectLocks });
  context.update({ workingObjectLocks: objectLocks });
}, ready);
add('view.annotation.add', 'Add view annotation', async (id = state.activeView, data) => {
  if (!data) { openPanel('view'); queueMicrotask(() => app.viewTool?.('label')); return; }
  const annotation = { id: crypto.randomUUID(), ...data };
  const view = resourceDraft(app, 'view', id).draft;
  (view.annotations ??= []).push(annotation);
  markResource('view', id);
  await commands.run('selection.view', id, annotation.id);
}, viewActive);
add('view.annotation.edit', 'Edit view annotation', (id, key, patch) => {
  if (!id || !key || !patch) return;
  const annotation = resourceDraft(app, 'view', id).draft.annotations?.find((value, index) => annotationKey(value, index) === key);
  if (!annotation) return;
  Object.assign(annotation, patch);
  markResource('view', id);
}, ready);
add('view.annotation.remove', 'Remove view annotation', (id = state.selection?.viewId, key = state.selection?.annotationId) => {
  if (!id || !key) return;
  const view = resourceDraft(app, 'view', id).draft;
  view.annotations = view.annotations?.filter((value, index) => annotationKey(value, index) !== key);
  markResource('view', id);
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
  markResource('page', id);
}, ready);
add('page.element.add', 'Add page element', async (id = state.activePage, type) => {
  if (!type) type = (await ask('Add page element', [['Type', select(['text', 'view', 'image', 'shape', 'line'])]], 'Add'))?.[0];
  if (!id || !type) return;
  const element = { id: crypto.randomUUID(), type, x: 12, y: 12, width: 80, height: type === 'line' ? 1 : 32 };
  if (type === 'text') Object.assign(element, { text: 'Text', size: 5 });
  if (type === 'view') element.viewId = state.project.resources.view[0]?.descriptor.id ?? '';
  if (type === 'image') element.path = state.project.tree.find(({ path }) => /\.(png|jpe?g)$/i.test(path))?.path ?? '';
  pageDraft(app, id).draft.elements.push(element);
  markResource('page', id);
  await commands.run('selection.page', id, element.id);
}, pageActive);
add('page.element.edit', 'Edit page element', (pageId, elementId, patch) => {
  if (!pageId || !elementId || !patch) return;
  const element = pageElement(app, pageId, elementId);
  if (!element) return;
  Object.assign(element, patch);
  markResource('page', pageId);
}, ready);
add('page.element.order', 'Reorder page element', (pageId, elementId, direction) => {
  if (!pageId || !elementId || ![-1, 1].includes(direction)) return;
  const items = pageDraft(app, pageId).draft.elements;
  const index = items.findIndex(({ id }) => id === elementId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return;
  [items[index], items[target]] = [items[target], items[index]];
  markResource('page', pageId);
}, ready);
add('page.element.remove', 'Remove page element', (pageId, elementId) => {
  if (!pageId || !elementId) return;
  const page = pageDraft(app, pageId).draft;
  page.elements = page.elements.filter(({ id }) => id !== elementId);
  markResource('page', pageId);
  return commands.run('selection.page', pageId);
}, ready);
async function runArtworkExport(type, id, options) {
  const runtime = state.runtime;
  log('Exporting ' + type + ' ' + id + ' to ' + options.format.toUpperCase());
  await refresh();
  const project = state.project;
  const result = await exportArtwork(project, runtime, type, id, options);
  await refresh(project.files);
  log('Wrote ' + result.path + ' · ' + elapsedSeconds(result.exportMs));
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

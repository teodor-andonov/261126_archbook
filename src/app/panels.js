import { Compartment } from '@codemirror/state';
import { resourceName } from '../tools/project/project.js';
import {
  Box, CircleStop, Copy, Download,
  Eye, EyeOff, File, FileCode, FileText, Focus, Folder, FolderOpen, FolderPlus,
  Layers3, Move, Play, RefreshCw, RotateCcw, Scan, SquarePlus, Trash2, X,
} from 'lucide';
import { basicSetup, EditorView } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { byId, sourcePath } from '../tools/project/project.js';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { button, el, field, group, icon, iconButton, input, jsonInput, select, toolbar } from './dom.js';
import { buildViewPanel, viewProperties } from './view-panel.js';
import { buildPagePanel } from './page-panel.js';
import { pageProperties } from './page-properties.js';
import { selectedObjects, selectedPage } from './selection.js';
import { showMenu } from './context-menu.js';
import { createScene, objectKey } from './scene.js';
import { viewerSelectionColor } from './selection-highlight.js';
import { defaultCamera, workingView } from '../tools/project/views.js';
import { panelSave } from './panel-save.js';

function message(panel, text) {
  panel.replaceChildren(el('p', 'empty', text));
}

function projectExplorer(panel, app) {
  const { state, run } = app;
  const createFolder = iconButton(FolderPlus, 'New folder', () => run('project.folder'));
  const createModel = iconButton(SquarePlus, 'New model', () => run('model.new'));
  const refresh = iconButton(RefreshCw, 'Refresh project', () => run('project.refresh'));
  const top = toolbar(createFolder, createModel, refresh);
  const title = el('div', 'project-name');
  const tree = el('div', 'tree');
  panel.append(top, title, tree);
  const collapsed = new Set(['.agents', '.archbook', 'outputs']);
  let previousProject;
  let pagePaths = new Map();
  let viewPaths = new Map();

  function drawTree(project) {
    const modelFolders = new Map(project.models.map(({ path, descriptor }) => [path.slice(0, -'/model.json'.length), descriptor.id]));
    const resources = new Map(Object.entries(project.resources).flatMap(([type, entries]) =>
      entries.map(({ path, descriptor }) => [path, [type, descriptor.id]])));
    pagePaths = new Map(project.resources.page.map(({ path, descriptor }) => [descriptor.id, path]));
    viewPaths = new Map(project.resources.view.map(({ path, descriptor }) => [descriptor.id, path]));

    function open(path, kind) {
      if (modelFolders.has(path)) return run('model.activate', modelFolders.get(path));
      if (resources.has(path)) return run(resources.get(path)[0] + '.open', resources.get(path)[1]);
      if (kind === 'file') return run('editor.open', path);
      collapsed.has(path) ? collapsed.delete(path) : collapsed.add(path);
      drawTree(project);
      markSelected();
    }

    tree.replaceChildren(...project.tree.filter(({ path }) => ![...collapsed].some((prefix) => path.startsWith(prefix + '/'))).map(({ path, name, kind }) => {
      const folder = kind === 'directory';
      const glyph = modelFolders.has(path) ? Box : resources.has(path) ? FileText :
        folder ? collapsed.has(path) ? Folder : FolderOpen : /\.(js|json|mjs)$/.test(path) ? FileCode : File;
      const entry = button(name, (event) => {
        run('selection.resource', path);
        if ((folder && !modelFolders.has(path)) || event.detail === 0) open(path, kind);
      }, 'tree-entry');
      entry.prepend(icon(glyph));
      entry.dataset.path = path;
      entry.ondblclick = () => { if (!folder || modelFolders.has(path)) open(path, kind); };
      const menu = (point) => {
        run('selection.resource', path);
        showMenu(entry, [
          { label: 'Open', glyph: FolderOpen, action: () => open(path, kind) },
          { label: 'Move or rename', glyph: Move, action: () => run('project.move', path), disabled: path === 'project.json' },
          { label: 'Duplicate', glyph: Copy, action: () => run('project.duplicate', path), disabled: path === 'project.json' },
          { label: 'Delete', glyph: Trash2, action: () => run('project.delete', path), disabled: path === 'project.json' },
        ], point);
      };
      entry.oncontextmenu = (event) => {
        event.preventDefault();
        menu(event.detail === 0 && !event.clientX && !event.clientY ? undefined : { x: event.clientX, y: event.clientY });
      };
      entry.onkeydown = (event) => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
        event.preventDefault();
        menu();
      };
      entry.style.paddingLeft = (6 + (path.split('/').length - 1) * 12) + 'px';
      entry.title = path;
      return entry;
    }));
  }

  function markSelected() {
    const path = state.selection?.type === 'resource' ? state.selection.path :
      viewPaths.get(state.selection?.viewId) ?? pagePaths.get(selectedPage(state));
    for (const row of tree.querySelectorAll('[data-path]')) {
      const active = row.dataset.path === path;
      row.classList.toggle('selected', active);
      if (active) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
  }

  return () => {
    const project = state.project;
    title.textContent = project?.project.name ?? 'No project open';
    for (const control of [createFolder, createModel, refresh]) control.disabled = !project;
    if (project !== previousProject) {
      previousProject = project;
      if (project) drawTree(project);
      else { tree.replaceChildren(); pagePaths.clear(); viewPaths.clear(); }
    }
    markSelected();
  };
}

function objectsPanel(panel, app) {
  const { state, run, records } = app;
  const search = input('', 'search');
  search.placeholder = 'Search names, types and groups';
  const facet = select(['type', 'layer', 'group'], 'type');
  const results = el('div', 'tree');
  panel.append(toolbar(
    iconButton(Eye, 'Show all objects', () => run('selection.showAll')),
    iconButton(X, 'Clear selection', () => run('selection.clear')),
  ), toolbar(search, facet), results);
  const update = () => {
    const query = search.value.trim().toLowerCase();
    const groups = new Map();
    for (const record of records()) {
      const value = facet.value === 'group' ? record.groups?.join(', ') : record[facet.value];
      const title = record.modelId + ' / ' + (value || 'Uncategorised');
      if (query && ![title, record.id, record.name, record.type].join(' ').toLowerCase().includes(query)) continue;
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title).push(record);
    }
    results.replaceChildren(...[...groups].map(([title, entries]) => group(title, ...entries.map((record) => {
      const active = selectedObjects(state).some((selected) => objectKey(selected) === objectKey(record));
      const row = button(record.name ?? record.id, (event) => run('selection.set', record, event.ctrlKey || event.metaKey || event.shiftKey),
        'tree-entry' + (active ? ' selected' : '') + (state.hidden.has(objectKey(record)) ? ' muted' : ''));
      row.oncontextmenu = (event) => {
        event.preventDefault();
        if (!active) run('selection.set', record);
        showMenu(row, [
          { label: 'Frame selection', glyph: Focus, action: () => run('viewer.frame') },
          { label: 'Isolate', glyph: Scan, action: () => run('selection.isolate') },
          { label: 'Hide', glyph: EyeOff, action: () => run('selection.hide') },
        ], event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined);
      };
      return row;
    }))));
    if (!groups.size) results.append(el('p', 'empty', 'Build a model to inspect its objects.'));
  };
  search.oninput = update;
  facet.onchange = update;
  return update;
}

function inspector(root, app) {
  const panel = el('div', 'inspector-content');
  const save = panelSave(app, () => {
    const { state } = app;
    if (!state.project) return;
    const viewId = app.inspectedView();
    if (viewId) return app.viewDrafts.get(viewId);
    const pageId = selectedPage(state);
    if (pageId) return app.pageDrafts.get(pageId);
    const selection = selectedObjects(state);
    const modelId = selection[0]?.modelId;
    if (!modelId || selection.some((ref) => ref.modelId !== modelId)) return;
    const model = state.project.models.find(({ descriptor }) => descriptor.id === modelId);
    if (model?.descriptor.assignments) return app.assignments.get(sourcePath(model, model.descriptor.assignments));
  });
  root.append(toolbar(save.button, save.status), panel);
  const inspectPage = pageProperties(panel, app);
  const inspectView = viewProperties(panel, app);
  let inspectedObjects;
  let syncAssignments = [];
  return () => {
    const { state, records, run } = app;
    save.update();
    const pageId = selectedPage(state);
    const viewId = app.inspectedView();
    if (viewId && state.project && state.project.resources.view.some(({ descriptor }) => descriptor.id === viewId)) {
      inspectedObjects = undefined;
      inspectView(viewId, state.selection?.annotationId);
      return;
    }
    if (pageId && state.project) {
      inspectedObjects = undefined;
      inspectPage(pageId, state.selection.elementId);
      return;
    }
    if (state.selection?.type === 'resource' && state.project) {
      inspectedObjects = undefined;
      const path = state.selection.path;
      const item = state.project.tree.find((entry) => entry.path === path);
      if (item) {
        panel.replaceChildren(group(item.name, el('p', 'muted', path), el('p', '', item.kind === 'file' ? 'File' : 'Folder')));
        return;
      }
    }
    const chosen = selectedObjects(state).map((ref) => records().find((r) => objectKey(r) === objectKey(ref))).filter(Boolean);
    if (!chosen.length) { inspectedObjects = undefined; message(panel, 'Select an object, file, view, or page element.'); return; }
    if (inspectedObjects?.selection === state.selection && chosen.length === inspectedObjects.records.length &&
        chosen.every((record, index) => record === inspectedObjects.records[index])) {
      for (const sync of syncAssignments) sync();
      return;
    }
    inspectedObjects = { selection: state.selection, records: chosen };
    syncAssignments = [];
    const properties = chosen.length === 1 ? Object.entries(chosen[0].attributes) : Object.entries(chosen[0].attributes)
      .filter(([name, value]) => chosen.every((record) => JSON.stringify(record.attributes[name]) === JSON.stringify(value)));
    const table = el('dl', 'properties');
    for (const [key, value] of properties) table.append(el('dt', '', key), el('dd', '', typeof value === 'string' ? value : JSON.stringify(value)));
    const title = chosen.length === 1 ? chosen[0].name ?? chosen[0].id : chosen.length + ' objects selected';
    panel.replaceChildren(group(title, el('p', 'muted', chosen.map(({ modelId, id }) => modelId + '/' + id).join(', ')), table));
    if (chosen.length === 1) {
      const record = chosen[0];
      for (const [relation, refs] of Object.entries(record.relationships)) {
        panel.append(group(relation, ...refs.map((ref) => button(ref.modelId + '/' + ref.id, () => run('selection.set', ref)))));
      }
      if (record.provenance?.file) panel.append(group('Source', button(record.provenance.file, () => {
        const model = byId(state.project, 'model', record.modelId);
        run('editor.open', sourcePath(model, record.provenance.file));
      })));
    }
    if (!chosen.every((record) => record.modelId === chosen[0].modelId)) return;
    const { descriptor } = byId(state.project, 'model', chosen[0].modelId);
    if (!descriptor.assignments || !descriptor.editable?.length) return;
    const assignments = group('Manual assignments');
    const path = sourcePath(byId(state.project, 'model', descriptor.id), descriptor.assignments);
    const ids = chosen.map(({ id }) => id);
    for (const editable of descriptor.editable) {
      const initial = () => app.assignments.get(path)?.draft[ids[0]]?.[editable.id] ?? chosen[0].attributes[editable.id];
      const control = editable.type === 'enum' ? select(editable.options, initial())
        : input(initial() ?? '', editable.type === 'number' ? 'number' : 'text');
      syncAssignments.push(() => { if (document.activeElement !== control) control.value = initial() ?? ''; });
      if (editable.type === 'number') control.step = 'any';
      const apply = () => run('object.assign', descriptor.id, ids, editable.id,
        editable.type === 'number' ? control.valueAsNumber : control.value);
      control.onchange = () => {
        if (editable.type === 'number' && !Number.isFinite(control.valueAsNumber)) { control.value = initial() ?? ''; return; }
        apply();
      };
      if (editable.type !== 'enum') control.oninput = () => { if (control.validity.valid && control.value !== '') apply(); };
      assignments.append(toolbar(field(editable.label ?? editable.id, control), button('Clear', () => {
        run('object.assign', descriptor.id, ids, editable.id, undefined);
        control.value = chosen[0].attributes[editable.id] ?? '';
      })));
    }
    panel.append(assignments);
  };
}

function viewer(panel, app) {
  const { state, run, records } = app;
  const frame = el('div', 'viewer-frame model-canvas');
  const overlay = el('canvas', 'viewer-overlay');
  const banner = el('div', 'viewer-caption');
  const summary = el('span', 'muted');
  const views = select([]);
  views.onchange = () => run('viewer.view', views.value || null);
  views.setAttribute('aria-label', 'Saved view');
  panel.append(toolbar(iconButton(Focus, 'Frame selection or model', () => run('viewer.frame')),
    iconButton(Eye, 'Show all objects', () => run('selection.showAll')), views, summary), frame);
  let stage;
  let axis;
  let active;
  let activeRevision;
  let cameraSignature;
  let displaySignature;
  let displayedRecords;
  let viewOptions;
  let loadedProject;
  let start;
  let selectionColor;
  const fallback = workingView('fallback');
  function overlayNow() {
    if (!stage || !overlay.width) return;
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    stage.overlay(ctx, {
      annotationId: state.selection?.viewId === state.viewerView ? state.selection?.annotationId : undefined,
      selectionColor,
    });
  }
  function resize() {
    if (!stage || !frame.clientWidth || !frame.clientHeight) return;
    overlay.width = frame.clientWidth;
    overlay.height = frame.clientHeight;
    stage.resize(overlay.width, overlay.height);
    overlayNow();
  }
  function ensureStage() {
    const up = state.project?.project.upAxis ?? 'Z';
    if (stage && axis === up) return;
    stage?.dispose();
    stage = createScene(up);
    axis = up;
    cameraSignature = undefined;
    displaySignature = undefined;
    stage.connectControls();
    stage.canvas.tabIndex = 0;
    frame.replaceChildren(stage.canvas, overlay, banner);
    stage.canvas.onpointerdown = (event) => {
      stage.canvas.focus({ preventScroll: true });
      start = [event.clientX, event.clientY];
    };
    stage.canvas.onpointerup = (event) => {
      if (event.button || !start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return;
      const append = event.ctrlKey || event.metaKey || event.shiftKey;
      const annotationId = !append && state.viewerView && stage.pickAnnotation(event);
      if (annotationId) run('selection.view', state.viewerView, annotationId);
      else run('selection.set', stage.pick(event), append);
    };
    app.viewport = {
      snapshot: () => stage.snapshot(),
      frame: () => { stage.frame(selectedObjects(state)); stage.onChange(overlayNow); overlayNow(); },
      apply: (camera) => { stage.setCamera(camera); stage.onChange(overlayNow); overlayNow(); },
    };
    stage.onChange(overlayNow);
    resize();
  }
  new ResizeObserver(resize).observe(frame);
  return () => {
    if (!panel.isConnected && !stage) return;
    try { ensureStage(); }
    catch (error) { frame.replaceChildren(el('p', 'empty', 'WebGL unavailable: ' + error.message)); return; }
    const available = state.project?.resources.view ?? [];
    const all = records();
    const saved = available.find(({ descriptor }) => descriptor.id === state.viewerView)?.descriptor;
    const camera = saved?.camera ?? defaultCamera;
    const signature = JSON.stringify(camera);
    if (active !== saved?.id || activeRevision !== state.viewerViewRevision || loadedProject !== state.project?.files || cameraSignature !== signature) {
      active = saved?.id; loadedProject = state.project?.files; cameraSignature = signature;
      activeRevision = state.viewerViewRevision;
      stage.setCamera(camera); stage.onChange(overlayNow);
    }
    const options = available.map((resource) => [resourceName(resource), resource.descriptor.id]);
    if (!saved) options.unshift(['Working View', '']);
    const nextOptions = JSON.stringify(options);
    if (nextOptions !== viewOptions) {
      views.replaceChildren(...options.map(([name, id]) => new Option(name, id)));
      viewOptions = nextOptions;
    }
    views.value = saved?.id ?? '';
    const selection = selectedObjects(state);
    const display = JSON.stringify([saved, [...state.hidden], state.isolated, state.isolated && selection]);
    if (displaySignature !== display || displayedRecords.length !== all.length ||
        displayedRecords.some((record, index) => record !== all[index])) {
      stage.setRecords(all, saved ?? fallback, { hidden: state.hidden, isolated: state.isolated, selection });
      displaySignature = display;
      displayedRecords = all;
    }
    selectionColor = viewerSelectionColor(overlay);
    stage.setSelection(selection, selectionColor);
    summary.textContent = all.length ? all.length + ' objects' : '';
    const stale = [...(state.runtime?.states ?? [])].filter(([, model]) => model.records.length && model.status !== 'ready');
    banner.textContent = !state.project ? 'Open a project or load the sample from Commands.' : !all.length
      ? 'Build a model to see its geometry.' : stale.length ? 'Retained results: ' + stale.map(([id, model]) => id + ' (' + model.status + ')').join(', ') : '';
    banner.hidden = !banner.textContent;
    overlayNow();
  };
}

const codeColors = syntaxHighlighting(HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--syntax-keyword)' },
  { tag: [tags.string, tags.regexp], color: 'var(--syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null, tags.propertyName], color: 'var(--syntax-literal)' },
  { tag: tags.comment, color: 'var(--muted)', fontStyle: 'italic' },
]));

function editor(panel, app) {
  const local = app.editor = { file: null };
  const host = el('div', 'code-host');
  const status = el('div', 'panel-status');
  status.setAttribute('role', 'status');
  const open = iconButton(FolderOpen, 'Open file', () => app.run('editor.open'));
  const reload = iconButton(RefreshCw, 'Reload source file', () => app.run('editor.reload'));
  const close = iconButton(X, 'Close source file', () => app.run('editor.close'));
  const save = panelSave(app, () => local.file);
  const wrapSetting = new Compartment();
  const wrapKey = 'archbook:editor-wrap';
  let wrapped = false;
  try { wrapped = localStorage.getItem(wrapKey) === 'true'; } catch {}
  const wrap = button('Word Wrap', () => app.run('editor.wrap'));
  const wrapExtension = () => wrapped ? EditorView.lineWrapping : [];
  local.toggleWrap = () => {
    wrapped = !wrapped;
    try { localStorage.setItem(wrapKey, String(wrapped)); } catch {}
    wrap.setAttribute('aria-pressed', wrapped);
    view?.dispatch({ effects: wrapSetting.reconfigure(wrapExtension()) });
  };
  wrap.setAttribute('aria-pressed', wrapped);
  panel.append(toolbar(save.button, open, reload, close, wrap), host, status);
  let active;
  let view;
  let syncing = false;
  return () => {
    const file = local.file;
    save.update();
    open.disabled = !app.state.project;
    reload.disabled = close.disabled = wrap.disabled = !file;
    if (active !== file) {
      const sameFile = active?.path === file?.path;
      const focused = sameFile && view?.hasFocus;
      const selection = sameFile && view?.state.selection.main;
      const scroll = sameFile ? view?.scrollDOM.scrollTop ?? 0 : 0;
      active = file;
      view?.destroy();
      view = undefined;
      host.replaceChildren();
      if (!file) host.append(el('p', 'empty', 'Open a source file from Project Explorer.'));
      else {
        const language = /\.m?js$/i.test(file.path) ? javascript() : /\.json$/i.test(file.path) ? json() : [];
        const serialize = (value) => {
          if (/\.json$/i.test(file.path)) JSON.parse(value.replace(/^\uFEFF/, ''));
          return value;
        };
        view = new EditorView({ parent: host, doc: file.draft, extensions: [
          basicSetup, codeColors, language, wrapSetting.of(wrapExtension()), EditorView.updateListener.of((change) => {
            if (!change.docChanged || syncing) return;
            file.draft = change.state.doc.toString();
            app.markDraft(file, file.path, serialize);
          }),
        ] });
        if (selection) view.dispatch({ selection: {
          anchor: Math.min(selection.anchor, file.draft.length), head: Math.min(selection.head, file.draft.length),
        } });
        view.scrollDOM.scrollTop = scroll;
        if (focused) view.focus();
      }
    }
    if (view && file.draft !== view.state.doc.toString()) {
      syncing = true;
      try { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: file.draft } }); }
      finally { syncing = false; }
    }
    const text = file ? file.path + ' · ' + app.saves.status(file) : '';
    if (status.textContent !== text) status.textContent = text;
  };
}

function modelControls(panel, app) {
  const { run, state } = app;
  const local = app.modelEditor = { id: null, entry: null, tolerance: 0.5, scope: null };
  const save = panelSave(app, () => local.id === state.activeModel ? local.entry : null);
  const actions = toolbar(save.button);
  const controls = el('div');
  const rebuild = iconButton(Play, 'Rebuild', () => run('model.rebuild', state.activeModel));
  const buildAll = iconButton(Layers3, 'Build All', () => run('model.buildAll'));
  const cancel = iconButton(CircleStop, 'Cancel build', () => run('model.cancel'));
  const download = iconButton(Download, 'Export model', (event) => showMenu(event.currentTarget, [
    { label: 'Export STEP', glyph: Download, action: () => run('model.export', state.activeModel, 'step') },
    { label: 'Export 3DM', glyph: Download, action: () => run('model.export', state.activeModel, '3dm') },
  ]));
  const reload = iconButton(RotateCcw, 'Reload parameters', () => run('model.reloadParameters'));
  actions.append(rebuild, buildAll, cancel, download, reload, save.status);
  panel.append(actions, controls);
  const status = el('p', 'muted');
  const error = el('p', 'error');
  let generation = 0;
  let rendered;
  return async () => {
    const ticket = ++generation;
    const project = state.project;
    const id = state.activeModel;
    save.update();
    for (const action of [rebuild, buildAll, cancel, download, reload]) action.hidden = !id;
    if (!id) { rendered = undefined; message(controls, 'Open a project with model packages, or create one.'); return; }
    const model = byId(project, 'model', id);
    const { descriptor } = model;
    const path = descriptor.parameters && sourcePath(model, descriptor.parameters);
    if (local.id !== id || local.entry?.path !== (path || undefined)) {
      let entry = path ? app.parameterDrafts.get(path) : null;
      const raw = path && !entry ? await project.files.readText(path) : undefined;
      if (ticket !== generation || state.project?.files !== project.files || state.activeModel !== id) return;
      if (local.id !== id && rendered?.id !== id) local.scope = null;
      local.id = id;
      if (!entry && raw !== undefined) {
        entry = { path, savedText: raw, draft: JSON.parse(raw.replace(/^\uFEFF/, '')) };
        app.parameterDrafts.set(path, entry);
      }
      local.entry = entry ?? null;
      save.update();
      rendered = undefined;
    }
    const signature = JSON.stringify([descriptor, project.models.map((resource) => [resource.descriptor.id, resourceName(resource)])]);
    if (rendered?.signature !== signature || rendered?.parameters !== local.entry?.draft) {
      const kind = select(project.models.map((resource) => [resource.descriptor.id, resourceName(resource)]), id);
      kind.onchange = async () => { await run('model.activate', kind.value); kind.value = state.activeModel; };
      controls.replaceChildren(group('Model', field('Active model', kind), status));
      if (local.entry) {
        const entry = local.entry;
        const parameters = group('Parameters');
        for (const definition of descriptor.controls ?? Object.keys(entry.draft).map((key) => ({ id: key, type: typeof entry.draft[key] }))) {
          const number = ['number', 'integer'].includes(definition.type);
          const control = definition.type === 'enum' ? select(definition.options, entry.draft[definition.id])
            : input(entry.draft[definition.id] ?? '', number ? 'number' : definition.type === 'boolean' ? 'checkbox' : 'text');
          if (definition.type === 'boolean') control.checked = Boolean(entry.draft[definition.id]);
          if (definition.min !== undefined) control.min = definition.min;
          if (definition.max !== undefined) control.max = definition.max;
          if (number) control.step = definition.type === 'integer' ? '1' : 'any';
          const apply = (resetInvalid) => {
            if (number && (!control.validity.valid || !Number.isFinite(control.valueAsNumber))) {
              if (resetInvalid) control.value = entry.draft[definition.id];
              return;
            }
            const value = number ? control.valueAsNumber : definition.type === 'boolean' ? control.checked : control.value;
            if (value === entry.draft[definition.id]) return;
            entry.draft[definition.id] = value;
            app.markDraft(entry, 'parameters for ' + resourceName(model));
          };
          control.onchange = () => apply(true);
          if (!['boolean', 'enum'].includes(definition.type)) control.oninput = () => apply(false);
          parameters.append(field((definition.label ?? definition.id) + (definition.units ? ' / ' + definition.units : ''), control));
        }
        controls.append(parameters);
      }
      const quality = select([['1.5', 'Draft'], ['0.5', 'Medium'], ['0.15', 'Fine']], String(local.tolerance));
      quality.onchange = () => { local.tolerance = Number(quality.value); };
      const evaluation = group('Evaluation', field('Preview quality', quality));
      if (descriptor.scopes?.length) {
        const scope = select([['', 'All objects'], ...descriptor.scopes.map(({ id, label }) => [id, label])], local.scope ?? '');
        scope.onchange = () => { local.scope = scope.value || null; };
        evaluation.insertBefore(field('Build scope', scope), evaluation.lastChild);
      }
      controls.append(evaluation, error);
      rendered = { id, signature, parameters: local.entry?.draft };
    }
    const results = state.runtime.states;
    const current = results.get(id);
    const inputs = Object.entries(descriptor.inputs ?? {}).map(([key, value]) =>
      key + ' → ' + value + ' · ' + (results.get(value)?.status ?? 'unbuilt'));
    status.textContent = [descriptor.engine + ' · ' + (current?.status ?? 'unbuilt'), ...inputs].join('\n');
    status.style.whiteSpace = 'pre-line';
    error.textContent = current?.error ?? '';
    error.hidden = !error.textContent;
    reload.hidden = !local.entry;
    rebuild.disabled = buildAll.disabled = Boolean(app.build);
    cancel.disabled = !app.build?.started;
  };
}
function consolePanel(panel, app) {
  return () => {
    panel.replaceChildren(toolbar(iconButton(Trash2, 'Clear console', () => app.run('console.clear'))),
      ...app.state.messages.map(({ text, type }) => el('div', 'log ' + type, text)));
  };
}

export function commandsPanel(panel, app, entries = () => app.commands.list()) {
  const search = input('', 'search');
  search.placeholder = 'Search commands';
  search.setAttribute('aria-label', 'Search commands');
  const list = el('div', 'command-list');
  panel.append(toolbar(search), list);
  let signature;
  const update = () => {
    const text = search.value.toLowerCase();
    const entriesToShow = entries().filter(({ label, id }) => (label + ' ' + id).toLowerCase().includes(text)).map((command) => [command, command.available()]);
    const next = JSON.stringify(entriesToShow.map(([{ id }, available]) => [id, available]));
    if (signature === next) return;
    signature = next;
    list.replaceChildren(...entriesToShow.map(([command, available]) => {
      const entry = button(command.label, () => app.run(command.id), 'command-entry');
      entry.prepend(icon(command.icon));
      entry.disabled = !available;
      return entry;
    }));
  };
  search.oninput = update;
  search.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); list.querySelector('button:not(:disabled)')?.click(); }
  };
  return update;
}

export const panelDefinitions = {
  project: projectExplorer, objects: objectsPanel, viewer, inspector, editor, model: modelControls,
  view: buildViewPanel, page: buildPagePanel, console: consolePanel, commands: commandsPanel,
};

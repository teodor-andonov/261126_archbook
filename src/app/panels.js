import { Compartment } from '@codemirror/state';
import { resourceName } from '../tools/project/project.js';
import {
  Box, Braces, ChevronDown, ChevronRight, CircleStop, Copy, Download,
  Eye, EyeOff, File, FileCode, FileText, Focus, Folder, FolderOpen, FolderPlus,
  Layers3, Lock, LockOpen, Move, Play, RefreshCw, RotateCcw, Scan, SquarePlus, Trash2, WrapText, X,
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
import { annotationKey, createScene, objectKey, objectKeys } from './scene.js';
import { viewerSelectionColor } from './selection-highlight.js';
import { defaultCamera, viewModelStatus, viewObjectLocks, workingView } from '../tools/project/views.js';
import { resourceDraft } from './page-drafts.js';
import { panelSave } from './panel-save.js';
import { jsonProperties } from './inspector-json.js';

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
  const expanded = new Set();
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
      toggle(path);
    }

    function toggle(path) {
      expanded.has(path) ? expanded.delete(path) : expanded.add(path);
      drawTree(project);
      markSelected();
      [...tree.querySelectorAll('[data-path]')].find((row) => row.dataset.path === path)?.focus();
    }

    tree.replaceChildren(...project.tree.filter(({ path }) => {
      const parts = path.split('/');
      return parts.slice(0, -1).every((_, index) => expanded.has(parts.slice(0, index + 1).join('/')));
    }).map(({ path, name, kind }) => {
      const folder = kind === 'directory';
      const glyph = modelFolders.has(path) ? Box : resources.has(path) ? FileText :
        folder ? expanded.has(path) ? FolderOpen : Folder : /\.(js|json|mjs)$/.test(path) ? FileCode : File;
      const entry = button(name, (event) => {
        run('selection.resource', path);
        if (folder && !modelFolders.has(path)) return toggle(path);
        if (event.detail === 0) open(path, kind);
      }, 'tree-entry');
      entry.prepend(icon(glyph));
      entry.dataset.path = path;
      entry.ondblclick = () => { if (!folder || modelFolders.has(path)) open(path, kind); };
      const menu = (point) => {
        run('selection.resource', path);
        showMenu(entry, [
          { label: 'Open', glyph: FolderOpen, action: () => open(path, kind) },
          ...(kind === 'file' && !/\.(3dm|png|jpe?g|pdf|wasm|zip)$/i.test(path)
            ? [{ label: 'Open in Text Editor', glyph: FileCode, action: () => run('editor.open', path) }] : []),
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
      if (folder) entry.setAttribute('aria-expanded', String(expanded.has(path)));
      entry.style.paddingLeft = (6 + (path.split('/').length - 1) * 12) + 'px';
      entry.title = path;
      if (!modelFolders.has(path)) return entry;
      const label = (expanded.has(path) ? 'Collapse ' : 'Expand ') + name;
      const disclosure = iconButton(expanded.has(path) ? ChevronDown : ChevronRight, label, () => toggle(path));
      disclosure.setAttribute('aria-expanded', String(expanded.has(path)));
      const row = el('div', 'object-tree-row');
      row.style.paddingInlineStart = entry.style.paddingLeft;
      entry.style.paddingLeft = '0';
      row.append(disclosure, entry);
      return row;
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
      if (previousProject?.files !== project?.files) expanded.clear();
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
  search.placeholder = 'Search objects';
  const facet = select([['layer', 'Layers'], ['group', 'Groups'], ['type', 'Types']], 'layer');
  const results = el('div', 'tree');
  const expanded = new Set();
  let projectFiles;
  let lastSignature;
  let lastRecords = [];
  panel.append(toolbar(search, facet, iconButton(X, 'Clear selection', () => run('selection.clear'))), results);

  function update() {
    if (projectFiles !== state.project?.files) {
      projectFiles = state.project?.files;
      expanded.clear();
    }
    const view = resourceDraft(app, 'view', app.editingView())?.draft;
    const query = search.value.trim().toLowerCase();
    const all = records();
    const models = state.project?.models ?? [];
    const selected = new Set(selectedObjects(state).map(objectKey));
    const resolveKey = objectKeys(all);
    const hidden = new Set((view?.hidden ?? [...state.hidden]).map(resolveKey));
    const locks = view?.objectLocks ?? (view ? [] : state.workingObjectLocks ?? []);
    const isLocked = viewObjectLocks({ objectLocks: locks }, resolveKey);
    const modelScope = Array.isArray(view?.models) ? new Set(view.models) : null;
    const signature = JSON.stringify([query, facet.value, models.map(resourceName), [...expanded],
      [...selected], [...hidden], view?.models, locks]);
    if (signature === lastSignature && all.length === lastRecords.length &&
        all.every((record, index) => record === lastRecords[index])) return;
    lastSignature = signature;
    lastRecords = all;
    const modelRecords = new Map();
    for (const record of all) {
      if (!modelRecords.has(record.modelId)) modelRecords.set(record.modelId, []);
      modelRecords.get(record.modelId).push(record);
    }
    const shown = (record) => (!modelScope || modelScope.has(record.modelId)) && !hidden.has(objectKey(record));
    const previousControl = results.contains(document.activeElement) ? document.activeElement.dataset.control : null;

    function row(label, key, depth, entries, options = {}) {
      const { children, record, modelId, members = entries } = options;
      const open = Boolean(query) || expanded.has(key);
      const visible = modelId && view ? !modelScope || modelScope.has(modelId) : members.some(shown);
      const wrap = el('div', 'object-tree-row');
      wrap.style.paddingInlineStart = (depth * 12) + 'px';
      const name = button(label, (event) => {
        const append = event.ctrlKey || event.metaKey || event.shiftKey;
        if (record) run('selection.set', record, append);
        else if (members.length) run('selection.group', members, append);
        else if (modelId) run('selection.resource', models.find(({ descriptor }) => descriptor.id === modelId)?.path);
      }, 'tree-entry');
      name.dataset.control = key;
      name.title = label;
      name.prepend(icon(record ? Box : modelId ? Folder : Layers3));
      if (members.length && members.every((item) => selected.has(objectKey(item)))) name.classList.add('selected');
      const arrow = children && entries.length ? iconButton(open ? ChevronDown : ChevronRight,
        (open ? 'Collapse ' : 'Expand ') + label, () => {
          expanded.has(key) ? expanded.delete(key) : expanded.add(key);
          update();
        }, 'object-tree-arrow') : el('span', 'object-tree-arrow');
      arrow.dataset.control = key + ':expand';
      if (arrow.tagName === 'BUTTON') arrow.setAttribute('aria-expanded', String(open));
      const eyeLabel = (visible ? 'Hide ' : 'Show ') + label;
      const eye = iconButton(visible ? Eye : EyeOff, eyeLabel, () => run('view.visibility', members, !visible, modelId));
      eye.dataset.control = key + ':visibility';
      eye.disabled = !members.length && (!modelId || !view);
      const frame = iconButton(Focus, 'Frame ' + label, () => app.frameRecords(entries));
      frame.disabled = !entries.some(shown);
      const lockedCount = members.reduce((count, item) => count + Number(isLocked(item, objectKey(item))), 0);
      const locked = members.length > 0 && lockedCount === members.length;
      const lock = iconButton(locked ? Lock : LockOpen, (locked ? 'Unlock ' : 'Lock ') + label,
        () => run('view.lock', members, !locked, modelId));
      lock.disabled = !members.length;
      lock.setAttribute('aria-pressed', locked ? 'true' : lockedCount ? 'mixed' : 'false');
      wrap.append(arrow, name, eye, frame, lock);
      if (record) {
        name.oncontextmenu = (event) => {
          event.preventDefault();
          if (!selected.has(objectKey(record))) run('selection.set', record);
          showMenu(name, [
            { label: 'Frame object', glyph: Focus, action: () => app.frameRecords([record]) },
            { label: 'Isolate', glyph: Scan, action: () => run('selection.isolate') },
            { label: eyeLabel, glyph: visible ? EyeOff : Eye, action: () => run('view.visibility', [record], !visible) },
          ], event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined);
        };
      }
      return open && children ? [wrap, ...children()] : [wrap];
    }

    const rows = models.flatMap((model) => {
      const id = model.descriptor.id;
      const label = resourceName(model);
      const entries = modelRecords.get(id) ?? [];
      const root = { groups: new Map(), visible: new Set(), leaves: [] };
      for (const record of entries) {
        const names = facet.value === 'group' ? record.groups : [record[facet.value]];
        for (const groupLabel of names?.some(Boolean) ? names : ['Uncategorised']) {
          const matches = !query || [label, groupLabel, record.id, record.name, record.rhinoGuid, record.type].join(' ').toLowerCase().includes(query);
          const path = facet.value === 'layer' ? groupLabel.split('::').filter(Boolean) : [groupLabel];
          let node = root;
          if (matches) root.visible.add(record);
          for (const segment of path) {
            if (!node.groups.has(segment)) node.groups.set(segment, { groups: new Map(), members: [], visible: [], leaves: [] });
            node = node.groups.get(segment);
            node.members.push(record);
            if (matches) node.visible.push(record);
          }
          if (matches) node.leaves.push(record);
        }
      }
      function children(node, path, depth) {
        return [...node.groups].flatMap(([name, child]) => {
          if (!child.visible.length) return [];
          const key = [...path, name];
          return row(name, JSON.stringify(key), depth, child.visible, { members: child.members,
            children: () => children(child, key, depth + 1) });
        }).concat(node.leaves.flatMap((record) =>
          row(record.id, JSON.stringify([...path, { id: record.id }]), depth, [record], { record })));
      }
      if (query && !root.visible.size) return [];
      return row(label, JSON.stringify([id]), 0, [...root.visible], { modelId: id, members: entries,
        children: () => children(root, [id, facet.value], 1) });
    });
    results.replaceChildren(...rows);
    if (!rows.length) results.append(el('p', 'empty', query ? 'No matching objects.' : 'Open a project to inspect its objects.'));
    if (previousControl) [...results.querySelectorAll('[data-control]')].find((control) => control.dataset.control === previousControl)?.focus();
  }
  search.oninput = update;
  facet.onchange = update;
  return update;
}

function inspector(root, app) {
  const panel = el('div', 'inspector-content');
  const properties = el('div');
  const raw = el('pre', 'inspector-json');
  let jsonMode = false;
  let previousJSON;
  const toggle = iconButton(Braces, 'JSON view', () => { jsonMode = !jsonMode; update(); });

  function showRecord(value, options) {
    toggle.disabled = value === undefined;
    const showingJSON = jsonMode && !toggle.disabled;
    toggle.setAttribute('aria-pressed', showingJSON);
    panel.hidden = showingJSON;
    properties.hidden = showingJSON || toggle.disabled;
    raw.hidden = !showingJSON;
    const serialized = JSON.stringify(value, null, 2);
    const inlineTags = options?.editableTags ?? false;
    if (previousJSON?.value === serialized && previousJSON?.mode === showingJSON && previousJSON?.inlineTags === inlineTags) return;
    previousJSON = { value: serialized, mode: showingJSON, inlineTags };
    if (showingJSON) raw.textContent = serialized;
    else properties.replaceChildren(...(toggle.disabled ? [] : [jsonProperties(value, options)]));
  }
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
    const build = state.runtime.states.get(modelId);
    if (build?.scope != null || build?.status === 'building') return;
    const settings = app.parameterDrafts.get(model?.path);
    if (app.saves.canSave(settings)) return settings;
    if (model?.descriptor.assignments) return app.assignments.get(sourcePath(model, model.descriptor.assignments));
  });
  root.append(toolbar(save.button, toggle, save.status), panel, properties, raw);
  const inspectPage = pageProperties(panel, app);
  const inspectView = viewProperties(panel, app);
  let inspectedObjects;
  let syncAssignments = [];
  const update = () => {
    const { state, records, run } = app;
    save.update();
    const pageId = selectedPage(state);
    const viewId = app.inspectedView();
    if (viewId && state.project && state.project.resources.view.some(({ descriptor }) => descriptor.id === viewId)) {
      inspectedObjects = undefined;
      const key = state.selection?.annotationId;
      const { draft } = resourceDraft(app, 'view', viewId);
      const annotation = draft.annotations?.find((value, index) => annotationKey(value, index) === key);
      showRecord(annotation ?? draft, { selectReference: (ref) => run('selection.set', ref) });
      inspectView(viewId, key);
      return;
    }
    if (pageId && state.project) {
      inspectedObjects = undefined;
      const { draft } = resourceDraft(app, 'page', pageId);
      const item = draft.elements.find(({ id }) => id === state.selection.elementId);
      showRecord(item ?? draft);
      inspectPage(pageId, state.selection.elementId);
      return;
    }
    if (state.selection?.type === 'resource' && state.project) {
      inspectedObjects = undefined;
      const path = state.selection.path;
      const item = state.project.tree.find((entry) => entry.path === path);
      if (item) {
        const model = state.project.models.find((resource) => resource.path === path);
        const value = path === 'project.json' ? state.project.project : app.parameterDrafts.get(path)?.draft ?? model?.descriptor;
        showRecord(value);
        panel.replaceChildren(group(item.name, el('p', 'muted', path), el('p', '', item.kind === 'file' ? 'File' : 'Folder')));
        return;
      }
    }
    const all = records();
    const resolveKey = objectKeys(all);
    const linked = new Map(all.map((record) => [objectKey(record), record]));
    const chosen = selectedObjects(state).map((ref) => linked.get(resolveKey(ref))).filter(Boolean);
    if (!chosen.length) {
      inspectedObjects = undefined;
      showRecord();
      message(panel, 'Select an object, file, view, or page element.');
      return;
    }
    const record = chosen.length === 1 ? chosen[0] : undefined;
    const build = state.runtime.states.get(chosen[0].modelId);
    const editableResult = build?.status !== 'building' && build?.scope == null;
    if (record) {
      const { parts, ...published } = record;
      const model = byId(state.project, 'model', record.modelId);
      const { assignments } = model.descriptor;
      const address = build?.assignmentKeys?.[record.id];
      if (editableResult && address && assignments) {
        const edits = app.assignments.get(sourcePath(model, assignments))?.draft[address];
        if (edits) published.attributes = { ...published.attributes, ...edits };
      }
      showRecord(published, {
        objectRecord: true,
        editableTags: Boolean(editableResult && address && assignments),
        selectReference: (ref) => run('selection.set', linked.get(resolveKey(ref)) ?? ref),
        showKey: (key) => all.find((item) => item.rhinoGuid === key)?.id,
      });
    } else {
      const common = Object.entries(chosen[0].attributes).filter(([key, value]) =>
        chosen.every((item) => JSON.stringify(item.attributes[key]) === JSON.stringify(value)));
      showRecord({ attributes: Object.fromEntries(common) });
    }
    if (inspectedObjects?.selection === state.selection && inspectedObjects.editableResult === editableResult &&
        chosen.length === inspectedObjects.records.length &&
        chosen.every((record, index) => record === inspectedObjects.records[index])) {
      for (const sync of syncAssignments) sync();
      return;
    }
    inspectedObjects = { selection: state.selection, records: chosen, editableResult };
    syncAssignments = [];
    panel.replaceChildren(group(record ? record.name ?? record.id : chosen.length + ' objects selected',
      ...(record ? [el('p', 'muted', [record.type, record.layer].filter(Boolean).join(' · '))] : [])));
    if (record) {
      if (record.stepSource) {
        const { file, entity, line } = record.stepSource;
        const model = byId(state.project, 'model', record.modelId);
        panel.append(group('STEP source', button(file + ' · ' + entity + ' · line ' + line,
          () => run('editor.open', sourcePath(model, model.descriptor.stepCompanion?.step ?? file), line))));
      }
      if (record.provenance?.file) panel.append(group('Source', button(record.provenance.file, () => {
        const model = byId(state.project, 'model', record.modelId);
        run('editor.open', sourcePath(model, record.provenance.file));
      })));
    }
    if (!chosen.every((record) => record.modelId === chosen[0].modelId)) return;
    if (editableResult) {
      const locked = input('', 'checkbox');
      locked.checked = chosen.every((item) => item.locked === true);
      locked.indeterminate = !locked.checked && chosen.some((item) => item.locked === true);
      locked.onchange = () => run('object.lock', chosen[0].modelId, chosen.map(({ id }) => id), locked.checked);
      panel.append(group('Object properties', field('Locked in all views', locked)));
    }
    const { descriptor } = byId(state.project, 'model', chosen[0].modelId);
    if (!descriptor.assignments || !descriptor.editable?.length) return;
    if (!editableResult || (build?.assignmentKeys && chosen.some(({ id }) => !Object.hasOwn(build.assignmentKeys, id)))) return;
    const tagsOnly = descriptor.editable.length === 1 && descriptor.editable[0].id === 'tags';
    const assignments = group(tagsOnly ? '' : 'Manual assignments');
    const path = sourcePath(byId(state.project, 'model', descriptor.id), descriptor.assignments);
    const ids = chosen.map(({ id }) => id);
    const keys = ids.map((id) => build?.assignmentKeys?.[id] ?? id);
    for (const editable of descriptor.editable) {
      const initial = (index = 0) => app.assignments.get(path)?.draft[keys[index]]?.[editable.id] ?? chosen[index].attributes[editable.id];
      if (editable.type === 'string-list') {
        const control = el('textarea', 'assignment-list');
        control.rows = 3;
        control.spellcheck = false;
        const print = () => {
          const values = chosen.map((_, index) => (initial(index) ?? []).join('\n'));
          control.placeholder = values.every((value) => value === values[0]) ? 'One tag per line' : 'Mixed values · one tag per line';
          control.value = values.every((value) => value === values[0]) ? values[0] : '';
        };
        print();
        syncAssignments.push(() => { if (document.activeElement !== control) print(); });
        control.oninput = () => {
          const tags = [...new Set(control.value.split('\n').map((line) => line.trim()).filter(Boolean))];
          run('object.assign', descriptor.id, ids, editable.id, tags);
        };
        assignments.append(field(editable.label ?? editable.id, control));
        continue;
      }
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
  return update;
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
      start = event.button === 0 ? [event.clientX, event.clientY] : undefined;
    };
    stage.canvas.onpointermove = (event) => {
      if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) start = undefined;
    };
    stage.canvas.onpointercancel = () => { start = undefined; };
    stage.canvas.onpointerup = (event) => {
      const down = start;
      start = undefined;
      if (event.button || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
      const append = event.ctrlKey || event.metaKey || event.shiftKey;
      const annotationId = !append && state.viewerView && stage.pickAnnotation(event);
      if (annotationId) run('selection.view', state.viewerView, annotationId);
      else run('selection.set', stage.pick(event), append);
    };
    app.viewport = {
      snapshot: () => stage.snapshot(),
      frame: (references) => { stage.frame(references); overlayNow(); },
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
    const draft = saved ? resourceDraft(app, 'view', saved.id).draft :
      { ...fallback, objectLocks: state.workingObjectLocks };
    const camera = draft.camera ?? defaultCamera;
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
    const { camera: _camera, ...appearance } = draft;
    const display = JSON.stringify([appearance, [...state.hidden], state.isolated, state.isolated && selection]);
    if (displaySignature !== display || displayedRecords.length !== all.length ||
        displayedRecords.some((record, index) => record !== all[index])) {
      stage.setRecords(all, draft, { hidden: state.hidden, isolated: state.isolated, selection });
      displaySignature = display;
      displayedRecords = all;
    }
    selectionColor = viewerSelectionColor(overlay);
    stage.setSelection(selection, selectionColor);
    const { ids, message } = viewModelStatus(draft, state.project, state.runtime?.states);
    const count = all.reduce((total, record) => total + Number(ids.has(record.modelId)), 0);
    summary.textContent = count ? count + ' objects' : '';
    banner.textContent = state.project ? message : 'Open a project or load the sample from Commands.';
    banner.hidden = !banner.textContent;
    if (app.pendingFrame?.panel === 'viewer') {
      stage.frame(app.pendingFrame.references);
      app.pendingFrame = undefined;
    }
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
  const wrap = iconButton(WrapText, 'Word Wrap', () => app.run('editor.wrap'));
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
    if (view && Number.isInteger(local.line)) {
      const { from } = view.state.doc.line(Math.min(Math.max(1, local.line), view.state.doc.lines));
      local.line = undefined;
      view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
      view.focus();
    }
    const text = file ? file.path + ' · ' + app.saves.status(file) : '';
    if (status.textContent !== text) status.textContent = text;
  };
}

function modelControls(panel, app) {
  const { run, state } = app;
  const local = app.modelEditor = { id: null, entry: null };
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
  const reload = iconButton(RotateCcw, 'Reload model settings', () => run('model.reloadParameters'));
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
    const path = model.path;
    if (local.id !== id || local.entry?.path !== path) {
      let entry = app.parameterDrafts.get(path);
      const raw = !entry && await project.files.readText(path);
      const legacy = !entry && typeof descriptor.parameters === 'string'
        ? JSON.parse((await project.files.readText(sourcePath(model, descriptor.parameters))).replace(/^\uFEFF/, '')) : undefined;
      if (ticket !== generation || state.project?.files !== project.files || state.activeModel !== id) return;
      local.id = id;
      if (!entry) {
        entry = { path, savedText: raw, draft: JSON.parse(raw.replace(/^\uFEFF/, '')), legacy };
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
      const entry = local.entry;
      const values = (typeof entry.draft.parameters === 'string' ? entry.legacy : entry.draft.parameters) ?? {};
      const change = (patch) => {
        if (typeof entry.draft.parameters === 'string') entry.draft.parameters = values;
        Object.assign(entry.draft, patch);
        app.markDraft(entry, 'settings for ' + resourceName(model));
      };
      if (descriptor.engine !== 'rhino' && (descriptor.controls?.length || Object.keys(values).length)) {
        const parameters = group('Parameters');
        for (const definition of descriptor.controls ?? Object.keys(values).map((key) => ({ id: key, type: typeof values[key] }))) {
          const number = ['number', 'integer'].includes(definition.type);
          const control = definition.type === 'enum' ? select(definition.options, values[definition.id])
            : input(values[definition.id] ?? '', number ? 'number' : definition.type === 'boolean' ? 'checkbox' : 'text');
          if (definition.type === 'boolean') control.checked = Boolean(values[definition.id]);
          if (definition.min !== undefined) control.min = definition.min;
          if (definition.max !== undefined) control.max = definition.max;
          if (number) control.step = definition.step ?? (definition.type === 'integer' ? '1' : 'any');
          const apply = (resetInvalid) => {
            if (number && (!control.validity.valid || !Number.isFinite(control.valueAsNumber))) {
              if (resetInvalid) control.value = values[definition.id] ?? '';
              return;
            }
            const value = number ? control.valueAsNumber : definition.type === 'boolean' ? control.checked : control.value;
            if (value === values[definition.id]) return;
            values[definition.id] = value;
            change({ parameters: values });
          };
          control.onchange = () => apply(true);
          if (!['boolean', 'enum'].includes(definition.type)) control.oninput = () => apply(false);
          parameters.append(field((definition.label ?? definition.id) + (definition.units ? ' / ' + definition.units : ''), control));
        }
        controls.append(parameters);
      }
      const qualities = [['1.5', 'Draft'], ['0.5', 'Medium'], ['0.15', 'Fine']];
      const previewTolerance = String(entry.draft.previewTolerance ?? 0.5);
      if (!qualities.some(([value]) => value === previewTolerance)) qualities.push([previewTolerance, previewTolerance]);
      const quality = select(qualities, previewTolerance);
      quality.onchange = () => change({ previewTolerance: Number(quality.value) });
      const evaluation = group('Evaluation', field('Preview quality', quality));
      if (descriptor.scopes?.length) {
        const scope = select([['', 'All objects'], ...descriptor.scopes.map(({ id, label }) => [id, label])], entry.draft.buildScope ?? '');
        scope.onchange = () => change({ buildScope: scope.value || null });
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

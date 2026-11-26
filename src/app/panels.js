import {
  ArrowDownToLine, Box, Camera, CircleStop, Copy, Download,
  Eye, EyeOff, File, FileCode, FileText, Focus, Folder, FolderOpen, FolderPlus,
  GitFork, Move, Play, Plus, RefreshCw, RotateCcw, Save, Scan, SquarePlus, Trash2, X,
} from 'lucide';
import { basicSetup, EditorView } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { byId, sourcePath } from '../tools/project/project.js';
import { readJSON } from '../tools/project/files.js';
import { button, el, field, group, icon, iconButton, input, jsonInput, select, toolbar } from './dom.js';
import { buildPagePanel } from './page-panel.js';
import { pageProperties } from './page-properties.js';
import { selectedObjects, selectedPage } from './selection.js';
import { showMenu } from './context-menu.js';
import { createScene, defaultCamera, objectKey } from './scene.js';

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

  function drawTree(project) {
    const modelFolders = new Map(project.models.map(({ path, descriptor }) => [path.slice(0, -'/model.json'.length), descriptor.id]));
    const resources = new Map(Object.entries(project.resources).flatMap(([type, entries]) =>
      entries.map(({ path, descriptor }) => [path, [type, descriptor.id]])));
    pagePaths = new Map(project.resources.page.map(({ path, descriptor }) => [descriptor.id, path]));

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
    const path = state.selection?.type === 'resource' ? state.selection.path : pagePaths.get(selectedPage(state));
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
      else { tree.replaceChildren(); pagePaths.clear(); }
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

function inspector(panel, app) {
  const inspectPage = pageProperties(panel, app);
  return () => {
    const { state, records, run } = app;
    const pageId = selectedPage(state);
    if (pageId && state.project) {
      inspectPage(pageId, state.selection.elementId);
      return;
    }
    if (state.selection?.type === 'resource' && state.project) {
      const path = state.selection.path;
      const item = state.project.tree.find((entry) => entry.path === path);
      if (item) {
        panel.replaceChildren(group(item.name, el('p', 'muted', path), el('p', '', item.kind === 'file' ? 'File' : 'Folder')));
        return;
      }
    }
    const chosen = selectedObjects(state).map((ref) => records().find((r) => objectKey(r) === objectKey(ref))).filter(Boolean);
    if (!chosen.length) { message(panel, 'Select an object, file, or page element.'); return; }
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
    for (const editable of descriptor.editable) {
      const control = editable.type === 'enum' ? select(editable.options, chosen[0].attributes[editable.id])
        : input(chosen[0].attributes[editable.id] ?? '', editable.type === 'number' ? 'number' : 'text');
      assignments.append(toolbar(field(editable.label ?? editable.id, control), button('Assign', () => run(
        'object.assign', descriptor.id, chosen.map(({ id }) => id), editable.id,
        editable.type === 'number' ? Number(control.value) : control.value,
      )), button('Clear', () => run('object.assign', descriptor.id, chosen.map(({ id }) => id), editable.id, undefined))));
    }
    panel.append(assignments);
  };
}

function viewer(panel, app) {
  const { state, run, records } = app;
  const frame = el('div', 'viewer-frame');
  const overlay = el('canvas', 'viewer-overlay');
  const banner = el('div', 'viewer-caption');
  const summary = el('span', 'muted');
  const views = select([['', 'Working view']], '');
  views.onchange = () => run('viewer.view', views.value || null);
  views.setAttribute('aria-label', 'Saved view');
  panel.append(toolbar(iconButton(Focus, 'Frame selection or model', () => run('viewer.frame')),
    iconButton(Eye, 'Show all objects', () => run('selection.showAll')), views, summary), frame);
  let stage;
  let axis;
  let active;
  let loadedProject;
  let start;
  function overlayNow() {
    if (!stage || !overlay.width) return;
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    stage.overlay(ctx);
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
    stage.connectControls();
    frame.replaceChildren(stage.canvas, overlay, banner);
    stage.canvas.onpointerdown = (event) => { start = [event.clientX, event.clientY]; };
    stage.canvas.onpointerup = (event) => {
      if (event.button || !start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return;
      run('selection.set', stage.pick(event), event.ctrlKey || event.metaKey || event.shiftKey);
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
    if (active !== saved?.id || loadedProject !== state.project?.project.id) {
      active = saved?.id; loadedProject = state.project?.project.id;
      stage.setCamera(saved?.camera ?? defaultCamera); stage.onChange(overlayNow);
    }
    views.replaceChildren(new Option('Working view', ''), ...available.map(({ descriptor }) => new Option(descriptor.name, descriptor.id)));
    views.value = saved?.id ?? '';
    stage.setRecords(all, saved ?? {}, { ...state, selection: selectedObjects(state) });
    summary.textContent = all.length ? all.length + ' objects' : '';
    const stale = [...(state.runtime?.states ?? [])].filter(([, model]) => model.records.length && model.status !== 'ready');
    banner.textContent = !state.project ? 'Open a project or load the sample from Commands.' : !all.length
      ? 'Build a model to see its geometry.' : stale.length ? 'Retained results: ' + stale.map(([id, model]) => id + ' (' + model.status + ')').join(', ') : '';
    banner.hidden = !banner.textContent;
    overlayNow();
  };
}

function editor(panel, app) {
  const local = app.editor = { tabs: new Map(), active: null };
  const tabs = toolbar();
  const host = el('div', 'code-host');
  const status = el('div', 'panel-status');
  panel.append(toolbar(iconButton(FolderOpen, 'Open file', () => app.run('editor.open')),
    iconButton(Save, 'Save source file', () => app.run('editor.save'), 'primary'),
    iconButton(RefreshCw, 'Reload source file', () => app.run('editor.reload')),
    iconButton(X, 'Close source file', () => app.run('editor.close'))), tabs, host, status);
  let active;
  let view;
  return () => {
    const file = local.tabs.get(local.active);
    if (active !== file) {
      active = file;
      view?.destroy();
      host.replaceChildren();
      if (!file) host.append(el('p', 'empty', 'Open a source file from Project Explorer.'));
      else {
        const language = file.path.endsWith('.js') ? javascript() : file.path.endsWith('.json') ? json() : [];
        view = new EditorView({ parent: host, doc: file.draft, extensions: [
          basicSetup, language, EditorView.updateListener.of((change) => {
            if (!change.docChanged) return;
            file.draft = change.state.doc.toString();
            status.textContent = file.path + (file.draft !== file.original ? ' · unsaved changes' : '');
          }),
        ] });
      }
    }
    tabs.replaceChildren(...[...local.tabs].map(([path, item]) => button(path.split('/').at(-1) + (item.draft !== item.original ? ' *' : ''),
      () => app.run('editor.switch', path), local.active === path ? 'selected' : '')));
    status.textContent = file ? file.path + (file.draft !== file.original ? ' · unsaved changes' : '') : '';
  };
}

function modelControls(panel, app) {
  const { run, state } = app;
  const local = app.modelEditor = { id: null, values: {}, savedText: '', tolerance: 0.5, scope: null, dirty: false };
  let generation = 0;
  return async () => {
    const ticket = ++generation;
    if (!state.project?.models.length) { message(panel, 'Open a project with model packages, or create one.'); return; }
    const id = state.activeModel ?? state.project.models[0].descriptor.id;
    let model;
    try { model = byId(state.project, 'model', id); }
    catch (error) { message(panel, error.message); return; }
    const { descriptor } = model;
    if (local.id !== id) {
      const raw = descriptor.parameters ? await state.project.files.readText(sourcePath(model, descriptor.parameters)) : '{}';
      if (ticket !== generation) return;
      local.id = id;
      local.scope = null;
      local.savedText = raw;
      local.values = JSON.parse(raw);
      local.dirty = false;
    }
    const kind = select(state.project.models.map(({ descriptor }) => [descriptor.id, descriptor.name]), id);
    kind.onchange = () => run('model.activate', kind.value);
    const current = state.runtime.states.get(id);
    const actions = toolbar(
      iconButton(Play, 'Rebuild', () => run('model.rebuild', id), 'primary'),
      iconButton(GitFork, 'With dependencies', () => run('model.dependencies', id)),
      iconButton(CircleStop, 'Cancel build', () => run('model.cancel', id)),
      iconButton(Download, 'Export model', (event) => showMenu(event.currentTarget, [
        { label: 'Export STEP', glyph: ArrowDownToLine, action: () => run('model.export', id, 'step') },
        { label: 'Export 3DM', glyph: ArrowDownToLine, action: () => run('model.export', id, '3dm') },
      ])),
    );
    if (descriptor.parameters) actions.append(
      iconButton(Save, 'Save parameters', () => run('model.parameters')),
      iconButton(RotateCcw, 'Reload parameters', () => run('model.reloadParameters')),
    );
    panel.replaceChildren(actions, group('Model', field('Active model', kind), el('p', 'muted', descriptor.engine + ' · ' + (current?.status ?? 'unbuilt')),
      ...Object.entries(descriptor.inputs ?? {}).map(([key, value]) => el('p', '', key + ' → ' + value + ' · ' + (state.runtime.states.get(value)?.status ?? 'unbuilt')))));
    if (descriptor.parameters) {
      const parameters = group('Parameters');
      for (const definition of descriptor.controls ?? Object.keys(local.values).map((key) => ({ id: key, type: typeof local.values[key] }))) {
        const number = ['number', 'integer'].includes(definition.type);
        const control = definition.type === 'enum' ? select(definition.options, local.values[definition.id])
          : input(local.values[definition.id] ?? '', number ? 'number' : definition.type === 'boolean' ? 'checkbox' : 'text');
        if (definition.type === 'boolean') control.checked = Boolean(local.values[definition.id]);
        if (definition.min !== undefined) control.min = definition.min;
        if (definition.max !== undefined) control.max = definition.max;
        if (definition.type === 'integer') control.step = '1';
        if (definition.type === 'number') control.step = 'any';
        control.onchange = () => {
          local.values[definition.id] = number ? Number(control.value) : definition.type === 'boolean' ? control.checked : control.value;
          local.dirty = true;
        };
        parameters.append(field((definition.label ?? definition.id) + (definition.units ? ' / ' + definition.units : ''), control));
      }
      panel.append(parameters);
    }
    const quality = select([['1.5', 'Draft'], ['0.5', 'Medium'], ['0.15', 'Fine']], String(local.tolerance));
    quality.onchange = () => { local.tolerance = Number(quality.value); };
    panel.append(group('Evaluation', field('Preview quality', quality)));
    if (descriptor.scopes?.length) {
      const scope = select([['', 'All objects'], ...descriptor.scopes.map(({ id, label }) => [id, label])], local.scope ?? '');
      scope.onchange = () => { local.scope = scope.value || null; };
      panel.querySelector('.group:last-of-type').prepend(field('Build scope', scope));
    }
    if (current?.error) panel.append(el('p', 'error', current.error));
  };
}

function viewEditor(panel, app) {
  const local = app.viewEditor = { id: null, draft: null };
  return () => {
    const { state, run } = app;
    const actions = toolbar(iconButton(Plus, 'New view', () => run('view.new')),
      iconButton(Copy, 'Duplicate view', () => run('view.duplicate', local.id)),
      iconButton(Save, 'Save view', () => run('view.save', local.draft), 'primary'),
      iconButton(Eye, 'Activate view', () => run('viewer.view', local.id)),
      iconButton(Download, 'Export PNG', () => run('view.export', local.id)));
    panel.replaceChildren(actions);
    if (!state.activeView || !state.project) { local.id = null; local.draft = null; panel.append(el('p', 'empty', 'Open or create a saved view.')); return; }
    if (local.id !== state.activeView) {
      local.id = state.activeView;
      local.draft = structuredClone(byId(state.project, 'view', local.id).descriptor);
      local.original = structuredClone(local.draft);
    }
    const view = local.draft;
    const name = input(view.name);
    name.onchange = () => { view.name = name.value; };
    const projection = select(['perspective', 'orthographic'], view.camera.projection);
    projection.onchange = () => { view.camera.projection = projection.value; };
    const models = group('Models');
    for (const { descriptor } of state.project.models) {
      const check = input('', 'checkbox');
      check.checked = view.models.includes(descriptor.id);
      check.onchange = () => {
        view.models = view.models.filter((id) => id !== descriptor.id);
        if (check.checked) view.models.push(descriptor.id);
      };
      models.append(field(descriptor.name, check));
    }
    const style = group('Appearance');
    for (const [key, label] of [['background', 'Background'], ['surface', 'Surfaces'], ['edge', 'Edges']]) {
      const control = input(view.style[key] ?? '#889988', 'color');
      control.onchange = () => { view.style[key] = control.value; };
      style.append(field(label, control));
    }
    const opacity = input(view.style.opacity ?? 1, 'number');
    opacity.min = 0; opacity.max = 1; opacity.step = 0.05;
    opacity.onchange = () => { view.style.opacity = Math.max(0, Math.min(1, Number(opacity.value))); };
    const mode = select(['material', 'white', 'clay', 'random'], view.style.mode ?? 'material');
    mode.onchange = () => { view.style.mode = mode.value; };
    const edges = input('', 'checkbox');
    edges.checked = view.style.edges !== false;
    edges.onchange = () => { view.style.edges = edges.checked; };
    style.append(field('Mode', mode), field('Opacity', opacity), field('Show edges', edges));
    const annotationText = input('');
    const types = select(['label', 'point', 'line', 'arrow'], 'label');
    const parts = group('Diagrams & analysis', toolbar(field('Element', types), field('Label text', annotationText), button('Add', () => {
      const type = types.value;
      const at = app.viewport?.snapshot().target ?? [0, 0, 0];
      const selected = selectedObjects(state)[0];
      const annotation = type === 'label' && selected
        ? { type, object: selected, text: annotationText.value }
        : ['line', 'arrow'].includes(type) ? { type, from: at, to: [at[0] + 20, at[1], at[2]] }
          : { type, at, text: annotationText.value };
      view.annotations = [...view.annotations ?? [], annotation];
      app.render();
    })));
    for (const [key, label] of [['filters', 'Filters'], ['analysis', 'Analysis colours and legend'], ['annotations', 'Annotations and geometry'], ['highlights', 'Highlighted objects']]) {
      const control = jsonInput(view[key] ?? (key === 'analysis' ? {} : []));
      control.onchange = () => { try { view[key] = JSON.parse(control.value); control.setCustomValidity(''); } catch (error) { control.setCustomValidity(error.message); control.reportValidity(); } };
      parts.append(field(label, control));
    }
    actions.append(
      iconButton(Camera, 'Capture camera', () => { if (app.viewport) view.camera = app.viewport.snapshot(); app.render(); }),
      iconButton(EyeOff, 'Capture visibility', () => {
        view.hidden = [...state.hidden].map((key) => { const [modelId, id] = JSON.parse(key); return { modelId, id }; });
      }),
      iconButton(Box, 'Camera orientation', (event) => showMenu(event.currentTarget, ['Isometric', 'Top', 'Front'].map((label, index) => ({
        label,
        action() {
          const target = view.camera.target;
          const delta = [[260, -260, 230], [0, 0, 420], [0, -420, 0]][index];
          view.camera = { ...view.camera, position: target.map((value, i) => value + delta[i]), up: index === 1 ? [0, 1, 0] : [0, 0, 1] };
          app.viewport?.apply(view.camera);
        },
      })))),
    );
    panel.append(group('Saved view', field('Name', name), field('Projection', projection)), models, style, parts);
  };
}

function consolePanel(panel, app) {
  return () => {
    panel.replaceChildren(toolbar(iconButton(Trash2, 'Clear console', () => app.run('console.clear'))),
      ...app.state.messages.map(({ text, type }) => el('div', 'log ' + type, text)));
  };
}

function commandsPanel(panel, app) {
  const search = input('', 'search');
  search.placeholder = 'Search commands';
  search.setAttribute('aria-label', 'Search commands');
  const list = el('div', 'command-list');
  panel.append(search, list);
  const update = () => {
    const text = search.value.toLowerCase();
    list.replaceChildren(...app.commands.list().filter(({ label, id }) => (label + ' ' + id).toLowerCase().includes(text)).map((command) => {
      const entry = button(command.label, () => app.run(command.id), 'command-entry');
      entry.disabled = !command.available();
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
  project: ['Project Explorer', projectExplorer], objects: ['Object Explorer', objectsPanel], viewer: ['Viewer', viewer],
  inspector: ['Inspector', inspector], editor: ['Editor', editor], model: ['Model Controls', modelControls],
  view: ['View Editor', viewEditor], page: ['Page Editor', buildPagePanel], console: ['Console', consolePanel],
  commands: ['Commands', commandsPanel],
};

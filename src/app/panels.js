import { basicSetup, EditorView } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { byId, sourcePath } from '../tools/project/project.js';
import { readJSON } from '../tools/project/files.js';
import { button, el, field, group, input, jsonInput, select, toolbar } from './dom.js';
import { buildPagePanel } from './page-panel.js';
import { createScene, defaultCamera, objectKey } from './scene.js';

function message(panel, text) {
  panel.replaceChildren(el('p', 'empty', text));
}

function projectExplorer(panel, app) {
  const { state, run } = app;
  const top = toolbar(button('Open', () => run('project.open')), button('New', () => run('project.create')),
    button('Refresh', () => run('project.refresh')));
  const title = el('div', 'project-name');
  const tree = el('div', 'tree');
  const menu = toolbar();
  panel.append(top, title, tree, menu);
  const collapsed = new Set(['.agents', '.archbook', 'outputs']);
  let selected;
  return function update() {
    const p = state.project;
    title.textContent = p?.project.name ?? 'No project open';
    if (!p) { tree.replaceChildren(); menu.replaceChildren(); return; }
    const modelFolders = new Map(p.models.map(({ path, descriptor }) => [path.slice(0, -'/model.json'.length), descriptor.id]));
    const resources = new Map(Object.entries(p.resources).flatMap(([type, entries]) => entries.map(({ path, descriptor }) => [path, [type, descriptor.id]])));
    const open = (path) => {
      if (modelFolders.has(path)) return run('model.activate', modelFolders.get(path));
      if (resources.has(path)) return run(resources.get(path)[0] + '.open', resources.get(path)[1]);
      if (p.tree.find((item) => item.path === path)?.kind === 'file') return run('editor.open', path);
      collapsed.has(path) ? collapsed.delete(path) : collapsed.add(path);
      update();
    };
    tree.replaceChildren(...p.tree.filter(({ path }) => ![...collapsed].some((prefix) => path.startsWith(prefix + '/'))).map(({ path, name, kind }) => {
      const marker = modelFolders.has(path) ? '◇' : resources.has(path) ? '▤' : kind === 'file' ? '·' : collapsed.has(path) ? '▸' : '▾';
      const entry = button(marker + '  ' + name, (event) => {
        selected = path;
        if ((kind === 'directory' && !modelFolders.has(path)) || event.detail === 0) {
          open(path);
          return;
        }
        for (const row of tree.querySelectorAll('.tree-entry.selected')) row.classList.remove('selected');
        entry.classList.add('selected');
      }, 'tree-entry' + (path === selected ? ' selected' : ''));
      entry.ondblclick = () => { if (kind !== 'directory' || modelFolders.has(path)) open(path); };
      entry.style.paddingLeft = (10 + path.split('/').length * 11) + 'px';
      entry.title = path;
      return entry;
    }));
    menu.replaceChildren(
      button('Open entry', () => selected && open(selected)),
      button('New folder', () => run('project.folder')),
      button('New model', () => run('model.new')),
      button('Move', () => selected && run('project.move', selected)),
      button('Duplicate', () => selected && run('project.duplicate', selected)),
      button('Delete', () => selected && run('project.delete', selected)),
    );
  };
}

function objectsPanel(panel, app) {
  const { state, run, records } = app;
  const search = input('', 'search');
  search.placeholder = 'Search names, types and groups';
  const facet = select(['type', 'layer', 'group'], 'type');
  const results = el('div', 'tree');
  panel.append(toolbar(search, facet), toolbar(
    button('Isolate', () => run('selection.isolate')), button('Hide', () => run('selection.hide')),
    button('Show all', () => run('selection.showAll')), button('Clear', () => run('selection.clear')),
  ), results);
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
      const active = state.selection.some((selected) => objectKey(selected) === objectKey(record));
      return button(record.name ?? record.id, (event) => run('selection.set', record, event.ctrlKey || event.metaKey || event.shiftKey),
        'tree-entry' + (active ? ' selected' : '') + (state.hidden.has(objectKey(record)) ? ' muted' : ''));
    }))));
    if (!groups.size) results.append(el('p', 'empty', 'Build a model to inspect its objects.'));
  };
  search.oninput = update;
  facet.onchange = update;
  return update;
}

function inspector(panel, app) {
  return () => {
    const { state, records, run } = app;
    const chosen = state.selection.map((ref) => records().find((r) => objectKey(r) === objectKey(ref))).filter(Boolean);
    if (!chosen.length) { message(panel, 'Select an object in the Viewer or Object Explorer.'); return; }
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
  panel.append(toolbar(button('Frame', () => run('viewer.frame')), button('Isolate', () => run('selection.isolate')),
    button('Show all', () => run('selection.showAll')), views, summary), frame);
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
      frame: () => { stage.frame(state.selection); stage.onChange(overlayNow); overlayNow(); },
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
    stage.setRecords(all, saved ?? {}, state);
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
  panel.append(toolbar(button('Open file', () => app.run('editor.open')),
    button('Save', () => app.run('editor.save'), 'primary'), button('Reload', () => app.run('editor.reload')),
    button('Close file', () => app.run('editor.close'))), tabs, host, status);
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
    panel.replaceChildren(group('Model', field('Active model', kind), el('p', 'muted', descriptor.engine + ' · ' + (current?.status ?? 'unbuilt')),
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
      parameters.append(toolbar(button('Save parameters', () => run('model.parameters')), button('Reload parameters', () => run('model.reloadParameters'))));
      panel.append(parameters);
    }
    const quality = select([['1.5', 'Draft'], ['0.5', 'Medium'], ['0.15', 'Fine']], String(local.tolerance));
    quality.onchange = () => { local.tolerance = Number(quality.value); };
    panel.append(group('Evaluation', field('Preview quality', quality),
      toolbar(button('Rebuild', () => run('model.rebuild', id), 'primary'), button('With dependencies', () => run('model.dependencies', id)),
        button('Cancel', () => run('model.cancel', id))),
      toolbar(button('Export STEP', () => run('model.export', id, 'step')), button('Export 3DM', () => run('model.export', id, '3dm')))));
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
    const actions = toolbar(button('New view', () => run('view.new')), button('Duplicate', () => run('view.duplicate', local.id)),
      button('Save', () => run('view.save', local.draft), 'primary'), button('Activate', () => run('viewer.view', local.id)),
      button('Export PNG', () => run('view.export', local.id)));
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
      const selected = state.selection[0];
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
    panel.append(group('Saved view', field('Name', name), field('Projection', projection), toolbar(
      button('Capture camera', () => { if (app.viewport) view.camera = app.viewport.snapshot(); app.render(); }),
      button('Capture visibility', () => { view.hidden = [...state.hidden].map((key) => { const [modelId, id] = JSON.parse(key); return { modelId, id }; }); }),
      ...['Isometric', 'Top', 'Front'].map((name, index) => button(name, () => {
        const target = view.camera.target;
        const delta = [[260, -260, 230], [0, 0, 420], [0, -420, 0]][index];
        view.camera = { ...view.camera, position: target.map((value, i) => value + delta[i]), up: index === 1 ? [0, 1, 0] : [0, 0, 1] };
        app.viewport?.apply(view.camera);
      })),
    )), models, style, parts);
  };
}

function consolePanel(panel, app) {
  return () => {
    panel.replaceChildren(toolbar(button('Clear', () => app.run('console.clear'))),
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

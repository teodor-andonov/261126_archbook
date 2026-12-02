import { resourceName } from '../tools/project/project.js';
import { viewStyle } from '../tools/project/views.js';
import { ArrowUpRight, Box, Camera, CircleDot, Copy, Download, Eye, Minus, MousePointer2, Plus, Trash2, Type } from 'lucide';
import { el, field, group, iconButton, input, jsonInput, select, toolbar } from './dom.js';
import { showMenu } from './context-menu.js';
import { resourceDraft } from './page-drafts.js';
import { annotationKey, createScene } from './scene.js';
import { viewerSelectionColor } from './selection-highlight.js';
import { panelSave } from './panel-save.js';
import { objectPropertyOptions } from './view-colors.js';

const tools = [
  ['select', 'Select annotation', MousePointer2], ['label', 'Label', Type], ['point', 'Point', CircleDot],
  ['line', 'Line', Minus], ['arrow', 'Arrow', ArrowUpRight],
];
const orientations = [
  ['Isometric', [260, -260, 230], [0, 0, 1]],
  ['Top', [0, 0, 420], [0, 1, 0]],
  ['Front', [0, -420, 0], [0, 0, 1]],
];

export function buildViewPanel(panel, app) {
  const { run, state } = app;
  const frame = el('div', 'viewer-frame view-canvas');
  const overlay = el('canvas', 'viewer-overlay');
  const empty = el('p', 'empty', 'Open or create a saved view.');
  const hint = el('span', 'muted');
  hint.setAttribute('aria-live', 'polite');
  const toolButtons = tools.map(([id, label, glyph]) => [id, iconButton(glyph, label, () => setTool(id))]);
  const create = iconButton(Plus, 'New view', () => run('view.new'));
  const duplicate = iconButton(Copy, 'Duplicate view', () => run('view.duplicate'));
  const activate = iconButton(Eye, 'Activate view in Model Editor', () => run('viewer.view', current()?.id));
  const download = iconButton(Download, 'Export PNG', () => run('view.export'));
  const orientation = iconButton(Box, 'Camera orientation', (event) => showMenu(event.currentTarget, orientations.map(([label, offset, up]) => ({
    label, glyph: Camera, action: () => {
      const view = current();
      const { camera } = view;
      run('view.camera', view.id, { ...camera, position: camera.target.map((value, i) => value + offset[i]), up });
    },
  }))));
  const save = panelSave(app, () => app.viewDrafts.get(state.activeView));
  panel.append(toolbar(save.button, create, duplicate, activate, download, orientation, ...toolButtons.map(([, button]) => button), hint, save.status), frame, empty);
  let stage;
  let axis;
  let tool = 'select';
  let start;
  let firstPoint;
  let cameraSignature;
  let loaded;
  let records;
  let displaySignature;
  let selectionColor;
  const current = () => resourceDraft(app, 'view', state.activeView)?.draft;

  function redraw() {
    if (!stage || !loaded || !overlay.width) return;
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    const selection = state.selection?.viewId === state.activeView ? state.selection.annotationId : undefined;
    stage.overlay(ctx, { annotationId: selection, selectionColor, pending: firstPoint });
  }

  function resize() {
    if (!stage || !frame.clientWidth || !frame.clientHeight) return;
    overlay.width = frame.clientWidth;
    overlay.height = frame.clientHeight;
    stage.resize(overlay.width, overlay.height);
    redraw();
  }

  function setTool(id) {
    if (!current()) return;
    tool = id;
    firstPoint = undefined;
    updateTools();
    redraw();
  }

  function updateTools() {
    stage?.setNavigationEnabled(tool === 'select');
    frame.classList.toggle('placing', tool !== 'select');
    for (const [id, button] of toolButtons) button.setAttribute('aria-pressed', String(id === tool));
    hint.textContent = tool === 'select' ? '' : firstPoint ? 'Click the end point' :
      ['line', 'arrow'].includes(tool) ? 'Click the start point' : 'Click to place';
  }

  function clickCanvas(event) {
    const view = current();
    const down = start;
    start = undefined;
    if (!view || event.button !== 0 || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
    if (tool === 'select') { run('selection.view', view.id, stage.pickAnnotation(event)); return; }
    const point = stage.annotationPosition(event);
    if (!point) return;
    if (['line', 'arrow'].includes(tool) && !firstPoint) {
      firstPoint = point;
      updateTools();
      redraw();
      return;
    }
    const annotation = firstPoint ? { type: tool, from: firstPoint, to: point } :
      { type: tool, at: point, ...(tool === 'label' ? { text: 'Label' } : {}) };
    run('view.annotation.add', view.id, annotation);
    setTool('select');
  }

  function ensureStage(up) {
    if (stage && axis === up) return;
    stage?.dispose();
    stage = createScene(up);
    loaded = undefined;
    axis = up;
    stage.connectControls();
    stage.onChange(redraw);
    app.viewViewport = { snapshot: () => stage.snapshot() };
    stage.canvas.tabIndex = 0;
    stage.canvas.setAttribute('aria-label', 'View canvas');
    stage.canvas.addEventListener('pointerdown', (event) => {
      start = event.button === 0 ? [event.clientX, event.clientY] : undefined;
      stage.canvas.focus({ preventScroll: true });
    });
    stage.canvas.addEventListener('pointermove', (event) => {
      if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) start = undefined;
    });
    stage.canvas.addEventListener('pointerup', clickCanvas);
    stage.canvas.addEventListener('pointercancel', () => { start = undefined; });
    frame.replaceChildren(stage.canvas, overlay);
    resize();
  }

  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && tool !== 'select') { event.preventDefault(); setTool('select'); }
  });
  new ResizeObserver(resize).observe(frame);
  app.viewTool = (id) => { setTool(id); stage?.canvas.focus({ preventScroll: true }); };

  return () => {
    const view = current();
    save.update();
    create.disabled = !state.project;
    frame.hidden = !view;
    empty.hidden = Boolean(view);
    for (const control of [duplicate, activate, download, orientation, ...toolButtons.map(([, button]) => button)]) control.disabled = !view;
    if (!view) { loaded = undefined; hint.textContent = ''; return; }
    try { ensureStage(state.project.project.upAxis ?? 'Z'); }
    catch (error) { frame.hidden = true; empty.hidden = false; empty.textContent = 'WebGL unavailable: ' + error.message; return; }
    selectionColor = viewerSelectionColor(overlay);
    const signature = JSON.stringify(view.camera);
    if (loaded !== view || cameraSignature !== signature) {
      stage.setCamera(view.camera);
      cameraSignature = signature;
    }
    const nextRecords = app.records();
    const nextDisplay = JSON.stringify([view.models, view.style, view.hidden, view.filters, view.highlights, view.analysis, view.objectLocks]);
    if (loaded !== view || displaySignature !== nextDisplay || records.length !== nextRecords.length ||
        records.some((item, index) => item !== nextRecords[index])) {
      stage.setRecords(nextRecords, view);
      records = nextRecords;
      displaySignature = nextDisplay;
    }
    if (loaded !== view) {
      loaded = view;
      setTool('select');
    }
    if (app.pendingFrame?.panel === 'view') {
      stage.frame(app.pendingFrame.references);
      app.pendingFrame = undefined;
    }
    updateTools();
    redraw();
  };
}

export function viewProperties(panel, app) {
  let displayed;
  let rendered;
  let sync;
  let modelsSignature;
  return (id, key) => {
    const { state, run } = app;
    const entry = resourceDraft(app, 'view', id);
    const view = entry.draft;
    const annotation = view.annotations?.find((value, index) => annotationKey(value, index) === key);
    const models = state.project.models.map((resource) => [resource.descriptor.id, resourceName(resource)]);
    const signature = JSON.stringify(models);
    if (displayed === (annotation ?? view) && rendered?.parentNode === panel && modelsSignature === signature) {
      sync();
      return;
    }
    displayed = annotation ?? view;
    modelsSignature = signature;
    const controls = [];
    function bind(label, control, read, write) {
      const checkbox = control.type === 'checkbox';
      const json = control.classList.contains('json');
      const update = () => {
        const value = read();
        if (checkbox) control.checked = Boolean(value);
        else control.value = json ? JSON.stringify(value, null, 2) : value;
      };
      controls.push(() => { if (document.activeElement !== control && control.validity.valid) update(); });
      update();
      control.oninput = () => {
        control.setCustomValidity('');
        if (json) {
          try { write(JSON.parse(control.value)); } catch {}
          return;
        }
        if (['text', 'number', 'color'].includes(control.type) && control.validity.valid &&
            (control.type !== 'number' || Number.isFinite(control.valueAsNumber))) {
          const value = control.type === 'number' ? control.valueAsNumber : control.value;
          if (value !== read()) write(value);
        }
      };
      control.onchange = () => {
        control.setCustomValidity('');
        try {
          const value = json ? JSON.parse(control.value) : checkbox ? control.checked :
            control.type === 'number' ? control.valueAsNumber : control.value;
          if (control.type === 'number' && (!Number.isFinite(value) || !control.checkValidity())) return update();
          if (json ? JSON.stringify(value) !== JSON.stringify(read()) : value !== read()) write(value);
        } catch (error) { control.setCustomValidity(error.message); control.reportValidity(); }
      };
      return field(label, control);
    }
    const update = (patch) => run('view.properties.edit', id, patch);
    const edit = (label, property, control = input(), fallback = '') =>
      bind(label, control, () => view[property] ?? fallback, (value) => {
        if (Array.isArray(fallback) && !Array.isArray(value)) throw new Error('Enter a JSON array.');
        if (fallback && !Array.isArray(fallback) && typeof fallback === 'object' &&
            (!value || typeof value !== 'object' || Array.isArray(value))) throw new Error('Enter a JSON object.');
        update({ [property]: value });
      });
    if (annotation) {
      const change = (patch) => run('view.annotation.edit', id, key, patch);
      const annotationField = (label, property, control = input(), fallback = '') =>
        bind(label, control, () => annotation[property] ?? fallback, (value) => change({ [property]: value }));
      rendered = group(annotation.type[0].toUpperCase() + annotation.type.slice(1));
      if (annotation.type === 'label' || annotation.text !== undefined) rendered.append(annotationField('Text', 'text'));
      rendered.append(annotationField('Colour', 'color', input('', 'color'), '#24372e'));
      for (const property of ['at', 'from', 'to']) {
        if (!annotation[property]) continue;
        const label = { at: 'Position', from: 'Start', to: 'End' }[property];
        const coordinates = el('fieldset', 'coordinate-fields');
        coordinates.append(el('legend', '', label), ...['X', 'Y', 'Z'].map((axis, index) => {
          const control = input('', 'number');
          control.step = 'any';
          control.setAttribute('aria-label', label + ' ' + axis);
          return bind(axis, control, () => Number(Number(annotation[property][index]).toFixed(3)), (value) => {
            const point = [...annotation[property]];
            point[index] = value;
            change({ [property]: point });
          });
        }));
        rendered.append(coordinates);
      }
      if (annotation.object) rendered.append(el('p', 'muted', annotation.object.modelId + '/' + annotation.object.id));
      panel.replaceChildren(toolbar(iconButton(Trash2, 'Remove annotation', () => run('view.annotation.remove', id, key))), rendered);
    } else {
      const filename = input(resourceName(entry));
      filename.readOnly = true;
      controls.push(() => { filename.value = resourceName(entry); });
      rendered = group('View', field('Name', filename), bind('Projection', select(['perspective', 'orthographic']),
        () => view.camera.projection, (projection) => update({ camera: { ...view.camera, projection } })));
      const camera = group('Camera',
        toolbar(iconButton(Camera, 'Capture current camera', () => run('view.captureCamera', id))),
        bind('Position and target', jsonInput({}), () => ({ position: view.camera.position, target: view.camera.target }), (value) => {
          if (![value?.position, value?.target].every((coordinate) =>
            Array.isArray(coordinate) && coordinate.length === 3 && coordinate.every(Number.isFinite))) {
            throw new Error('Enter three finite coordinates each for position and target.');
          }
          if (JSON.stringify(value.position) === JSON.stringify(value.target)) throw new Error('Position and target must differ.');
          update({ camera: { ...view.camera, position: value.position, target: value.target } });
        }));
      const scope = bind('Model scope', select([['all', 'All models'], ['selected', 'Selected models']]),
        () => view.models === 'all' ? 'all' : 'selected',
        (mode) => update({ models: mode === 'all' ? 'all' : models.map(([modelId]) => modelId) }));
      const references = group('Models', scope, ...models.map(([modelId, label]) =>
        bind(label, input('', 'checkbox'), () => view.models === 'all' || view.models.includes(modelId), (checked) => {
          const ids = (view.models === 'all' ? models.map(([value]) => value) : view.models).filter((value) => value !== modelId);
          if (checked) ids.push(modelId);
          update({ models: ids });
        })));
      const appearance = group('Appearance');
      const changeStyle = (property, value) => update({ style: { ...viewStyle(view), [property]: value } });
      const style = (label, property, control, fallback) =>
        bind(label, control, () => viewStyle(view)[property] ?? fallback, (value) => changeStyle(property, value));
      appearance.append(style('Mode', 'mode', select([
        ['material', 'Material'], ['override', 'Override'], ['random', 'Random'], ['property', 'Per property'],
      ]), 'material'));
      const propertySelect = select([]);
      const propertyValue = () => {
        const path = viewStyle(view).property;
        return JSON.stringify(Array.isArray(path) ? path : []);
      };
      let propertyRecords = [];
      let propertyModels;
      let selectedProperty;
      function syncPropertyOptions() {
        if (viewStyle(view).mode !== 'property') return;
        const records = app.records();
        const selected = propertyValue();
        const models = JSON.stringify(view.models);
        if (models === propertyModels && selected === selectedProperty && records.length === propertyRecords.length &&
            records.every((record, index) => record === propertyRecords[index])) return;
        const options = objectPropertyOptions(records, view.models);
        if (selected !== '[]' && !options.some(([key]) => key === selected)) options.unshift([selected, JSON.parse(selected).join(' › ')]);
        propertySelect.replaceChildren(new Option('Choose a property', '[]'),
          ...options.map(([key, label]) => new Option(label, key)));
        propertySelect.value = selected;
        propertyModels = models;
        propertyRecords = records;
        selectedProperty = selected;
      }
      syncPropertyOptions();
      const propertyField = bind('Colour by property', propertySelect, propertyValue,
        (value) => changeStyle('property', JSON.parse(value)));
      const showProperty = () => { propertyField.hidden = viewStyle(view).mode !== 'property'; };
      showProperty();
      controls.push(syncPropertyOptions, showProperty);
      appearance.append(propertyField);
      for (const [key, label, fallback] of [['background', 'Background', '#f2f2f2'], ['surface', 'Surfaces', '#b6b6b6'], ['edge', 'Edges', '#444444']]) {
        appearance.append(style(label, key, input('', 'color'), fallback));
        if (key === 'background') {
          const opacity = input('', 'number');
          opacity.min = 0;
          opacity.max = 1;
          opacity.step = 'any';
          appearance.append(style('Background opacity', 'backgroundOpacity', opacity, 1));
        }
      }
      const opacity = input('', 'number');
      opacity.min = 0;
      opacity.max = 1;
      opacity.step = 'any';
      appearance.append(style('Surface opacity', 'opacity', opacity, 1),
        style('Show edges', 'edges', input('', 'checkbox'), true));
      const details = group('Visibility and analysis',
        edit('Hidden objects', 'hidden', jsonInput([]), []), edit('Filters', 'filters', jsonInput([]), []),
        edit('Analysis colours and legend', 'analysis', jsonInput({}), {}), edit('Highlighted objects', 'highlights', jsonInput([]), []));
      details.append(bind('Object lock overrides', jsonInput([]), () => view.objectLocks ?? [], (value) => {
        if (!Array.isArray(value) || value.some((rule) => typeof rule?.modelId !== 'string' || !rule.modelId ||
            (rule.id !== undefined && (typeof rule.id !== 'string' || !rule.id)) || typeof rule.locked !== 'boolean')) {
          throw new Error('Enter an array of objects with modelId, optional id, and a boolean locked value.');
        }
        update({ objectLocks: value });
      }));
      panel.replaceChildren(rendered, camera, references, appearance, details);
    }
    sync = () => controls.forEach((control) => control());
  };
}

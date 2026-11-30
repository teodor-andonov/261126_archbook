import { ArrowDown, ArrowUp, Copy, Download, FileDown, FileImage, Image, Plus, RefreshCw, Shapes, Square, Trash2, Type, View } from 'lucide';
import { button, el, iconButton, toolbar } from './dom.js';
import { showMenu } from './context-menu.js';
import { pageDraft } from './page-drafts.js';
import { panelSave } from './panel-save.js';
import { drawPageElement, pageArtwork } from './presentation.js';

const elementTypes = [
  ['text', 'Text', Type], ['view', 'Linked view', View], ['image', 'Image', Image],
  ['shape', 'Shape', Square], ['line', 'Line', Shapes],
];

export function pageElementMenu(trigger, app, pageId, elementId, point) {
  const { run } = app;
  const items = pageDraft(app, pageId).draft.elements;
  const index = items.findIndex(({ id }) => id === elementId);
  showMenu(trigger, [
    { label: 'Bring forward', glyph: ArrowUp, disabled: index === items.length - 1, action: () => run('page.element.order', pageId, elementId, 1) },
    { label: 'Send backward', glyph: ArrowDown, disabled: index <= 0, action: () => run('page.element.order', pageId, elementId, -1) },
    { label: 'Remove element', glyph: Trash2, action: () => run('page.element.remove', pageId, elementId) },
  ], point);
}

export function buildPagePanel(panel, app) {
  const { state, run } = app;
  const preview = el('div', 'page-preview');
  const canvas = el('canvas', 'sheet');
  const empty = el('p', 'empty', 'Open or create a page.');
  preview.append(canvas, empty);
  const create = iconButton(Plus, 'New page', () => run('page.new'));
  const add = iconButton(Shapes, 'Add element', (event) => showMenu(event.currentTarget, elementTypes.map(([type, label, glyph]) => ({
    label, glyph, action: () => run('page.element.add', state.activePage, type),
  }))));
  const reload = iconButton(RefreshCw, 'Reload page', () => run('page.reload', state.activePage));
  const duplicate = iconButton(Copy, 'Duplicate page', () => run('page.duplicate'));
  const download = iconButton(Download, 'Export page', (event) => showMenu(event.currentTarget, [
    { label: 'PNG', glyph: FileImage, action: () => run('page.export', state.activePage, 'png') },
    { label: 'PDF', glyph: FileDown, action: () => run('page.export', state.activePage, 'pdf') },
  ]));
  const save = panelSave(app, () => app.pageDrafts.get(state.activePage));
  panel.append(toolbar(save.button, create, add, duplicate, download, reload, save.status), preview);
  let generation = 0;
  let artwork = new Map();
  let artworkInputs;
  let viewScale = 1;
  let drag;

  function current() { return pageDraft(app, state.activePage)?.draft; }

  function draw() {
    const page = current();
    if (!page || !preview.clientWidth) return;
    viewScale = Math.min((preview.clientWidth - 32) / page.width, (preview.clientHeight - 32) / page.height, 3.2);
    if (!(viewScale > 0)) return;
    canvas.width = Math.round(page.width * viewScale);
    canvas.height = Math.round(page.height * viewScale);
    const context = canvas.getContext('2d');
    context.scale(viewScale, viewScale);
    context.fillStyle = page.background;
    context.fillRect(0, 0, page.width, page.height);
    const elements = page.elements.map((item) => item.id === drag?.element.id ? drag.preview : item);
    for (const item of elements) drawPageElement(context, item, artwork.get(item.id));
    const selection = state.selection;
    if (selection?.type !== 'page-element' || selection.pageId !== page.id) return;
    const item = elements.find(({ id }) => id === selection.elementId);
    if (!item) return;
    context.strokeStyle = '#fff';
    context.lineWidth = 3 / viewScale;
    context.strokeRect(item.x, item.y, item.width, item.height);
    context.strokeStyle = context.fillStyle = '#444';
    context.lineWidth = 1.3 / viewScale;
    context.strokeRect(item.x, item.y, item.width, item.height);
    const handle = 6 / viewScale;
    context.fillRect(item.x + item.width - handle, item.y + item.height - handle, handle, handle);
  }

  async function loadArtwork(page) {
    const dependencies = page.elements.filter(({ type }) => type === 'view' || type === 'image');
    const signature = JSON.stringify([page.id, dependencies]);
    const records = [...state.runtime.states.values()].map((result) => result.records);
    if (artworkInputs?.signature === signature && artworkInputs.project === state.project &&
        records.length === artworkInputs.records.length &&
        records.every((value, index) => value === artworkInputs.records[index])) return;
    artworkInputs = { signature, project: state.project, records };
    const ticket = ++generation;
    try {
      const result = await pageArtwork(state.project, state.runtime, page, Math.max(2, viewScale), false);
      if (ticket !== generation) return;
      artwork = result;
      draw();
    } catch (error) {
      if (ticket === generation) app.log(error.message, 'error');
    }
  }

  function refresh() {
    const page = current();
    create.disabled = !state.project;
    for (const control of [add, reload, duplicate, download]) control.disabled = !page;
    canvas.hidden = !page;
    empty.hidden = Boolean(page);
    if (!page) {
      artworkInputs = undefined;
      artwork = new Map();
      generation++;
      return;
    }
    draw();
    loadArtwork(page);
  }

  function pointerPosition(event) {
    const bounds = canvas.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / viewScale, y: (event.clientY - bounds.top) / viewScale };
  }

  function hitTest(page, x, y) {
    return page.elements.findLast((item) =>
      x >= item.x && y >= item.y && x <= item.x + item.width && y <= item.y + item.height);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const page = current();
    if (!page || event.button !== 0) return;
    const { x, y } = pointerPosition(event);
    const element = hitTest(page, x, y);
    run('selection.page', page.id, element?.id);
    if (!element) return;
    const handle = 8 / viewScale;
    drag = { element, preview: element, pageId: page.id, x, y,
      resize: x > element.x + element.width - handle && y > element.y + element.height - handle };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const { x, y } = pointerPosition(event);
    const dx = x - drag.x, dy = y - drag.y;
    const { element } = drag;
    const snap = (value) => event.altKey ? value : Math.round(value / 2) * 2;
    drag.preview = drag.resize
      ? { ...element, width: Math.max(2, snap(element.width + dx)), height: Math.max(2, snap(element.height + dy)) }
      : { ...element, x: snap(element.x + dx), y: snap(element.y + dy) };
    draw();
  });
  canvas.addEventListener('pointerup', () => {
    if (!drag) return;
    const { pageId, element, preview } = drag;
    drag = null;
    if (element !== preview) {
      const { x, y, width, height } = preview;
      run('page.element.edit', pageId, element.id, { x, y, width, height });
    }
  });
  canvas.addEventListener('pointercancel', () => { drag = null; draw(); });
  canvas.addEventListener('contextmenu', (event) => {
    const page = current();
    if (!page) return;
    event.preventDefault();
    const { x, y } = pointerPosition(event);
    const element = hitTest(page, x, y);
    run('selection.page', page.id, element?.id);
    if (element) pageElementMenu(canvas, app, page.id, element.id, { x: event.clientX, y: event.clientY });
  });
  new ResizeObserver(draw).observe(preview);
  return () => {
    save.update();
    return refresh();
  };
}

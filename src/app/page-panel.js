import { byId } from '../tools/project/project.js';
import { button, el, field, group, input, select, toolbar } from './dom.js';
import { drawPageElement, pageArtwork } from './presentation.js';

export function buildPagePanel(panel, app) {
  const { state, run } = app;
  const local = app.pageEditor ??= { id: null, draft: null, selected: null };
  const preview = el('div', 'page-preview');
  const canvas = el('canvas', 'sheet');
  preview.append(canvas);
  const form = el('div', 'editor-form');
  panel.append(toolbar(
    button('New page', () => run('page.new')),
    button('Save', () => run('page.save', local.draft), 'primary'),
    button('Duplicate', () => run('page.duplicate', local.id)),
    button('PNG', () => run('page.export', local.id, 'png')),
    button('PDF', () => run('page.export', local.id, 'pdf')),
  ), preview, form);
  let generation = 0;
  let artwork = new Map();
  let viewScale = 1;
  let drag;

  function draw() {
    const page = local.draft;
    if (!page || !preview.clientWidth) return;
    viewScale = Math.min((preview.clientWidth - 22) / page.width, (preview.clientHeight - 22) / page.height, 2.8);
    if (!(viewScale > 0)) return;
    canvas.width = Math.round(page.width * viewScale);
    canvas.height = Math.round(page.height * viewScale);
    const context = canvas.getContext('2d');
    context.scale(viewScale, viewScale);
    context.fillStyle = page.background;
    context.fillRect(0, 0, page.width, page.height);
    for (const item of page.elements) drawPageElement(context, item, artwork.get(item.id));
    const item = page.elements.find(({ id }) => id === local.selected);
    if (item) {
      context.strokeStyle = '#b65138';
      context.lineWidth = 0.6;
      context.strokeRect(item.x, item.y, item.width, item.height);
      context.fillStyle = '#b65138';
      context.fillRect(item.x + item.width - 2, item.y + item.height - 2, 2, 2);
    }
  }

  async function loadArtwork() {
    const ticket = ++generation;
    if (!local.draft || !state.runtime || !panel.isConnected) return;
    try {
      const result = await pageArtwork(state.project, state.runtime, local.draft, Math.max(2, viewScale), false);
      if (ticket !== generation) return;
      artwork = result; draw();
    } catch (error) { if (ticket === generation) app.log(error.message, 'error'); }
  }

  function refresh() {
    if (!state.activePage || !state.project) {
      local.id = null;
      local.draft = null;
      form.replaceChildren(el('p', 'muted', 'Open or create a page.'));
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    if (local.id !== state.activePage) {
      local.id = state.activePage;
      local.draft = structuredClone(byId(state.project, 'page', local.id).descriptor);
      local.original = structuredClone(local.draft);
      local.selected = null;
      artwork = new Map();
    }
    refreshForm(); draw(); loadArtwork();
  }

  function refreshForm() {
    const page = local.draft;
    const item = page.elements.find(({ id }) => id === local.selected);
    const edit = (object, key, label, type = 'text') => {
      const control = input(object[key] ?? '', type);
      control.onchange = () => {
        const value = type === 'number' ? Number(control.value) : control.value;
        if (['width', 'height', 'size'].includes(key) && !(value > 0)) {
          control.value = object[key];
          return;
        }
        object[key] = value;
        draw(); loadArtwork();
      };
      return field(label, control);
    };
    const items = select([['', 'Select an element'], ...page.elements.map((value) => [value.id, value.type + ' · ' + (value.text ?? value.viewId ?? value.id).slice(0, 28)])], local.selected);
    items.onchange = () => { local.selected = items.value; refreshForm(); draw(); };
    const add = select(['text', 'view', 'image', 'shape', 'line'], 'text');
    const pageControls = group('Page', edit(page, 'name', 'Name'), edit(page, 'width', 'Width', 'number'), edit(page, 'height', 'Height', 'number'), edit(page, 'background', 'Background', 'color'));
    const controls = group('Elements', toolbar(items, add, button('Add', () => {
      const type = add.value;
      const value = { id: crypto.randomUUID(), type, x: 12, y: 12, width: 80, height: type === 'line' ? 1 : 32 };
      if (type === 'text') Object.assign(value, { text: 'Text', size: 5 });
      if (type === 'view') value.viewId = state.project.resources.view[0]?.descriptor.id ?? '';
      if (type === 'image') value.path = state.project.tree.find(({ path }) => /\.(png|jpe?g)$/i.test(path))?.path ?? '';
      page.elements.push(value); local.selected = value.id; refreshForm(); draw(); loadArtwork();
    })));
    if (item) {
      const position = toolbar(...['x', 'y', 'width', 'height'].map((key) => edit(item, key, key.toUpperCase(), 'number')));
      controls.append(position);
      if (item.type === 'text') {
        const align = select(['left', 'center', 'right'], item.align ?? 'left');
        align.onchange = () => { item.align = align.value; draw(); };
        const bold = input('', 'checkbox');
        bold.checked = item.bold ?? false;
        bold.onchange = () => { item.bold = bold.checked; draw(); };
        controls.append(edit(item, 'text', 'Text'), toolbar(edit(item, 'size', 'Type size', 'number'), field('Align', align), field('Bold', bold)));
      }
      if (item.type === 'view') {
        const source = select(state.project.resources.view.map(({ descriptor }) => [descriptor.id, descriptor.name]), item.viewId);
        source.onchange = () => { item.viewId = source.value; loadArtwork(); };
        controls.append(field('View source', source));
      }
      if (item.type === 'image') controls.append(edit(item, 'path', 'Image path'));
      if (['view', 'image'].includes(item.type)) {
        const fit = select(['contain', 'cover'], item.fit ?? 'contain');
        fit.onchange = () => { item.fit = fit.value; draw(); };
        controls.append(field('Fit', fit));
      } else controls.append(edit(item, 'color', 'Colour', 'color'));
      const move = (delta) => {
        const index = page.elements.indexOf(item);
        const target = index + delta;
        if (target < 0 || target >= page.elements.length) return;
        page.elements.splice(index, 1);
        page.elements.splice(target, 0, item);
        refreshForm(); draw();
      };
      controls.append(toolbar(button('Back', () => move(-1)), button('Forward', () => move(1)),
        button('Remove', () => { page.elements = page.elements.filter(({ id }) => id !== item.id); local.selected = null; refreshForm(); draw(); })));
    }
    form.replaceChildren(pageControls, controls);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const page = local.draft;
    if (!page) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / viewScale;
    const y = (event.clientY - bounds.top) / viewScale;
    const item = [...page.elements].reverse().find((entry) => x >= entry.x && y >= entry.y && x <= entry.x + entry.width && y <= entry.y + entry.height);
    local.selected = item?.id;
    if (item) {
      drag = { item, x, y, left: item.x, top: item.y, width: item.width, height: item.height,
        resize: x > item.x + item.width - 4 && y > item.y + item.height - 4 };
      canvas.setPointerCapture(event.pointerId);
    }
    refreshForm(); draw();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const bounds = canvas.getBoundingClientRect();
    const dx = (event.clientX - bounds.left) / viewScale - drag.x;
    const dy = (event.clientY - bounds.top) / viewScale - drag.y;
    const snap = (value) => event.altKey ? value : Math.round(value / 2) * 2;
    if (drag.resize) {
      drag.item.width = Math.max(2, snap(drag.width + dx));
      drag.item.height = Math.max(2, snap(drag.height + dy));
    } else {
      drag.item.x = snap(drag.left + dx);
      drag.item.y = snap(drag.top + dy);
    }
    draw();
  });
  const end = () => { if (drag) { drag = null; refreshForm(); loadArtwork(); } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  new ResizeObserver(draw).observe(preview);
  return refresh;
}

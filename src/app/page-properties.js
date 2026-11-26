import { Ellipsis, Save } from 'lucide';
import { el, field, group, iconButton, input, select, toolbar } from './dom.js';
import { pageDraft, pageElement } from './page-drafts.js';
import { pageElementMenu } from './page-panel.js';

export function pageProperties(panel, app) {
  let displayed;
  let rendered;
  let sync;
  return (pageId, elementId) => {
    const { state, run } = app;
    const page = pageDraft(app, pageId).draft;
    const item = elementId ? pageElement(app, pageId, elementId) : undefined;
    const value = item ?? page;
    if (displayed === value && rendered?.parentNode === panel) {
      sync();
      return;
    }
    displayed = value;
    const update = (patch) => item
      ? run('page.element.edit', pageId, elementId, patch)
      : run('page.properties.edit', pageId, patch);
    const controls = [];
    const edit = (key, label, type = 'text', choices) => {
      const control = choices ? select(choices, value[key]) : input(value[key] ?? '', type);
      if (type === 'number') control.step = 'any';
      if (type === 'color') control.value = value[key] ?? '#262626';
      const syncControl = () => {
        if (type === 'checkbox') control.checked = Boolean(value[key]);
        else if (type === 'color') control.value = value[key] ?? '#262626';
        else control.value = value[key] ?? (key === 'align' ? 'left' : key === 'fit' ? 'contain' : '');
      };
      controls.push(() => { if (document.activeElement !== control) syncControl(); });
      syncControl();
      control.onchange = () => {
        const next = type === 'checkbox' ? control.checked : type === 'number' ? control.valueAsNumber : control.value;
        if (type === 'number' && (!Number.isFinite(next) || (['width', 'height', 'size'].includes(key) && next <= 0))) {
          syncControl();
          return;
        }
        update({ [key]: next });
      };
      return field(label, control);
    };
    const actions = toolbar();
    if (!item) {
      const save = iconButton(Save, 'Save page properties', () => run('page.save', page));
      const updateSave = () => { actions.hidden = state.activePage === pageId && app.panelVisible('page'); };
      actions.append(save);
      controls.push(updateSave);
      updateSave();
    }
    else {
      actions.append(iconButton(Ellipsis, 'Element actions', (event) => pageElementMenu(event.currentTarget, app, pageId, elementId)));
    }
    if (!item) {
      rendered = group('Page', edit('name', 'Name'), edit('units', 'Units', 'text', ['mm', 'in']),
        el('div', 'field-pair'), edit('background', 'Background', 'color'));
      rendered.querySelector('.field-pair').append(edit('width', 'Width', 'number'), edit('height', 'Height', 'number'));
    } else {
      const names = { text: 'Text', view: 'Linked view', image: 'Image', shape: 'Shape', line: 'Line' };
      const position = el('div', 'field-pair');
      position.append(...['x', 'y', 'width', 'height'].map((key) => edit(key, key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1), 'number')));
      rendered = group(names[item.type] ?? 'Element', position);
      if (item.type === 'text') {
        rendered.append(edit('text', 'Text'), edit('size', 'Type size', 'number'),
          edit('align', 'Alignment', 'text', ['left', 'center', 'right']), edit('bold', 'Bold', 'checkbox'));
      }
      if (item.type === 'image') rendered.append(edit('path', 'Image path'));
      if (item.type === 'view') {
        rendered.append(edit('viewId', 'View source', 'text', state.project.resources.view.map(({ descriptor }) => [descriptor.id, descriptor.name])));
      }
      rendered.append(['view', 'image'].includes(item.type)
        ? edit('fit', 'Fit', 'text', ['contain', 'cover'])
        : edit('color', 'Colour', 'color'));
    }
    sync = () => controls.forEach((control) => control());
    panel.replaceChildren(actions, rendered);
  };
}

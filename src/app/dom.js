import { createElement } from 'lucide';

export function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

export function button(label, handler, className = '') {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

export function icon(glyph) {
  return createElement(glyph, { class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' });
}

export function iconButton(glyph, label, handler, className = '') {
  const node = button(label, handler, 'icon-button ' + className);
  node.replaceChildren(icon(glyph));
  node.setAttribute('aria-label', label);
  node.title = label;
  return node;
}

export function field(label, input) {
  const node = el('label', 'field');
  node.append(el('span', '', label), input);
  return node;
}

export function input(value = '', type = 'text') {
  const node = el('input');
  node.type = type;
  node.value = value;
  return node;
}

export function select(options, value) {
  const node = el('select');
  for (const option of options) {
    const [key, label] = Array.isArray(option) ? option : [option, option];
    node.add(new Option(label, key, false, key === value));
  }
  return node;
}

export function toolbar(...children) {
  const node = el('div', 'toolbar');
  node.append(...children);
  return node;
}

export function group(title, ...children) {
  const node = el('section', 'group');
  if (title) node.append(el('h3', '', title));
  node.append(...children);
  return node;
}

export function jsonInput(value) {
  const node = el('textarea', 'json');
  node.spellcheck = false;
  node.value = JSON.stringify(value, null, 2);
  return node;
}

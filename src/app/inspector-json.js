import { button, el, group } from './dom.js';

export function jsonProperties(value, { selectReference, showKey, objectRecord, editableTags } = {}) {
  const isReference = (item) => item && typeof item.modelId === 'string' && typeof item.id === 'string' && Object.keys(item).length === 2;
  const label = (key) => {
    if (/^(id|u|v|uv)$/i.test(key)) return key.toUpperCase();
    if (!/^[a-z][a-zA-Z-]*$/.test(key)) return key;
    return (key[0].toUpperCase() + key.slice(1)).replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('-', ' ');
  };
  function render(item, depth) {
    if (typeof item === 'number') {
      const numeric = el('span', 'property-number', String(Number(item.toPrecision(8))));
      numeric.title = String(item);
      return numeric;
    }
    if (item == null || typeof item !== 'object') return document.createTextNode(String(item));
    if (Array.isArray(item)) {
      if (!item.length) return document.createTextNode('[]');
      if (depth > 1 && item.every((part) => typeof part === 'number')) {
        const numbers = el('span', '', '(' + item.map((part) => Number(part.toPrecision(6))).join(', ') + ')');
        numbers.title = JSON.stringify(item);
        return numbers;
      }
      const list = el('ol', 'attribute-values');
      if (item.every((part) => typeof part === 'string')) list.classList.add('scalar-values');
      list.start = 0;
      for (const part of item) {
        const row = el('li');
        const singletonReference = selectReference && Array.isArray(part) && part.length === 1 && isReference(part[0]);
        row.append(render(singletonReference ? part[0] : part, depth + 1));
        list.append(row);
      }
      return list;
    }
    const entries = Object.entries(item);
    if (!entries.length) return document.createTextNode('{}');
    if (selectReference && depth > 0 && isReference(item)) {
      const link = button(item.id, () => selectReference(item), 'reference-link');
      link.title = item.modelId + ' / ' + item.id;
      return link;
    }
    const properties = el('dl', 'properties');
    for (const [key, part] of entries) {
      const section = part !== null && typeof part === 'object' && !isReference(part);
      const field = el('dd', section ? 'property-children' : '');
      field.append(render(part, depth + 1));
      properties.append(el('dt', section ? 'property-section' : '', showKey?.(key) ?? label(key)), field);
    }
    return properties;
  }
  if (!objectRecord) return group('Properties', render(value, 0));
  const { attributes = {}, relationships = {}, ...details } = value;
  const simple = {};
  const complex = {};
  for (const [key, part] of Object.entries(attributes)) {
    if (key === 'tags' && editableTags) continue;
    const nested = part && typeof part === 'object' && (!Array.isArray(part) || part.some((item) => item && typeof item === 'object'));
    (nested ? complex : simple)[key] = part;
  }
  const body = el('div', 'object-properties');
  if (Object.keys(simple).length) body.append(group('Properties', render(simple, 0)));
  if (Object.keys(relationships).length) body.append(group('Relationships', render(relationships, 0)));
  if (Object.keys(complex).length) body.append(disclosure('Detailed properties', complex));
  body.append(disclosure('Record details', details));
  return body;

  function disclosure(title, data) {
    const box = el('details', 'group property-disclosure');
    box.append(el('summary', '', title), render(data, 0));
    return box;
  }
}

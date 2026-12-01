import { jsonLanguage } from '@codemirror/lang-json';
import { button, el } from './dom.js';

export function jsonProperties(value, { selectReference, showKey } = {}) {
  const isReference = (item) => item && typeof item.modelId === 'string' && typeof item.id === 'string' && Object.keys(item).length === 2;
  function render(item, depth) {
    if (item == null || typeof item !== 'object') return document.createTextNode(String(item));
    if (Array.isArray(item)) {
      if (!item.length) return document.createTextNode('[]');
      if (depth > 1 && item.every((part) => typeof part === 'number')) {
        const numbers = el('span', '', '(' + item.map((part) => Number(part.toPrecision(6))).join(', ') + ')');
        numbers.title = JSON.stringify(item);
        return numbers;
      }
      const list = el('ol', 'attribute-values');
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
    const properties = el('dl', depth ? 'attribute-entries' : 'properties');
    for (const [key, part] of entries) {
      const section = part !== null && typeof part === 'object';
      const field = el('dd', section ? 'property-children' : '');
      field.append(render(part, depth + 1));
      properties.append(el('dt', section ? 'property-section' : '', showKey?.(key) ?? key), field);
    }
    return properties;
  }
  return render(value, 0);
}

export function sidecarObjectLine(text, record) {
  const sidecar = JSON.parse(text.replace(/^\uFEFF/, ''));
  const matchesID = (item) => item && (item.id === record.id || (record.rhinoGuid && item.id === record.rhinoGuid));
  const geometric = sidecar.objects?.find(({ record }) => matchesID(record))?.record;
  const saved = geometric ?? sidecar.nonGeometricObjects?.find(matchesID);
  if (!saved) return;
  if (record.role !== 'input') {
    const { parts, ...published } = record;
    if (JSON.stringify(saved) !== JSON.stringify(published)) return;
  }
  // Generated sidecars have fixed indentation. Skip building a syntax tree
  // for these files, which can hold tens of thousands of object records.
  const lineAt = (offset) => text.slice(0, offset).split('\n').length;
  const boundary = text.indexOf('\n  "nonGeometricObjects":');
  const key = '\n' + ' '.repeat(geometric ? 8 : 6) + '"id": ' + JSON.stringify(saved.id);
  const offset = text.indexOf(key, geometric ? 0 : Math.max(0, boundary));
  if (offset >= 0 && (!geometric || boundary < 0 || offset < boundary) && /^[,\r\n]/.test(text[offset + key.length])) {
    return lineAt(offset + 1);
  }
  const root = jsonLanguage.parser.parse(text).topNode.getChild('Object');
  const read = (node) => node && JSON.parse(text.slice(node.from, node.to));
  const property = (object, key) => object?.getChildren('Property').find((entry) =>
    read(entry.getChild('PropertyName')) === key);
  const objects = (section) => property(root, section)?.getChild('Array')?.getChildren('Object') ?? [];
  const records = objects('objects').map((item) => property(item, 'record')?.getChild('Object'));
  records.push(...objects('nonGeometricObjects'));
  for (const item of records) {
    const id = property(item, 'id')?.getChild('String');
    if (read(id) === saved.id) return lineAt(id.from);
  }
}

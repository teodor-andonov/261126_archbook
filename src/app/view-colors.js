import { Color, MathUtils } from 'three';

// Limit the palette so objects can still share render batches in large models.
function paletteColor(key) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = (hash ^ (hash >>> 13)) >>> 0;
  const hue = (hash % 32) * 360 / 32;
  const lightness = [42, 54, 66, 76][(hash >>> 5) % 4];
  return `hsl(${Math.round(hue)}, 65%, ${lightness}%)`;
}

export function objectPropertyOptions(records, models) {
  const options = new Map();
  const wanted = Array.isArray(models) ? new Set(models) : null;
  function add(value, path) {
    const key = JSON.stringify(path);
    if (!options.has(key)) options.set(key, path.join(' › '));
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [name, child] of Object.entries(value)) add(child, [...path, name]);
    }
  }
  for (const record of records) {
    if (wanted && !wanted.has(record.modelId)) continue;
    for (const [name, value] of Object.entries(record)) {
      if (name !== 'parts') add(value, [name]);
    }
  }
  return [...options].sort((a, b) => a[1].localeCompare(b[1]));
}

export function viewColorAnalysis(style, analysis) {
  const path = style.property;
  if (style.mode === 'property' && Array.isArray(path) && path.length === 2 &&
      path[0] === 'attributes' && path[1] === analysis?.attribute) return analysis;
}

function orderedValue(value) {
  if (Array.isArray(value)) return value.map(orderedValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, orderedValue(value[key])]));
  }
  return value;
}

export function recordColor(record, key, style, analysis) {
  if (style.mode === 'random') return paletteColor(key);
  if (style.mode === 'material') return record.material?.color ?? record.attributes?.material?.color ?? record.attributes?.color;
  if (style.mode !== 'property' || !Array.isArray(style.property) || !style.property.length) return;

  const value = style.property.reduce((current, name) => current != null && Object.hasOwn(current, name)
    ? current[name] : undefined, record);
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return;
  if (analysis?.categories && Object.hasOwn(analysis.categories, value)) return analysis.categories[value];
  if (typeof value === 'number' && analysis?.range?.length === 2) {
    const [min, max] = analysis.range;
    const t = MathUtils.clamp((value - min) / (max - min || 1), 0, 1);
    return new Color(analysis.from ?? '#d7dfd0').lerp(new Color(analysis.to ?? '#b4513a'), t);
  }
  const category = style.property.at(-1) === 'tags' && Array.isArray(value) ? [...new Set(value)].sort() : value;
  return paletteColor(JSON.stringify(orderedValue(category)));
}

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

export const appearanceTargets = {
  background: ['color', 'opacity', 'show'],
  surfaces: ['color', 'opacity', 'show'],
  surfaceEdges: ['color', 'opacity', 'show'],
  curves: ['color', 'opacity', 'show', 'thickness'],
};

function propertyValue(record, path) {
  return path.reduce((value, name) => value != null && Object.hasOwn(value, name) ? value[name] : undefined, record);
}

export function appearanceGroup(record, path) {
  if (path != null && !Array.isArray(path)) return;
  if (!path?.length) return { key: '', label: '' };
  const value = propertyValue(record, path);
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return;
  const scalarKey = (item) => item && typeof item === 'object' ? JSON.stringify(orderedValue(item)) : String(item);
  if (!Array.isArray(value)) {
    const key = scalarKey(value);
    return { key, label: key };
  }
  const items = [...new Set(value.map((item) => JSON.stringify(orderedValue(item))))].sort();
  const labels = items.map((item) => scalarKey(JSON.parse(item)));
  return { key: items.length === 1 ? labels[0] : '[' + items.join(',') + ']', label: labels.join(', ') };
}

export function applyAppearanceRules(settings, rules, target, record) {
  let result = settings;
  for (const rule of rules) {
    if (rule?.geometry !== target || !appearanceTargets[target].includes(rule.property)) continue;
    if (Array.isArray(rule.filter) && rule.filter.some((filter) => {
      const { path, value, operator } = filter ?? {};
      if (!record || !Array.isArray(path)) return true;
      const actual = propertyValue(record, path);
      const matches = JSON.stringify(actual) === JSON.stringify(value) ||
        (Array.isArray(actual) && actual.includes(value));
      return operator === 'neq' ? matches : !matches;
    })) continue;
    const group = rule.groupBy?.length && !record ? undefined : appearanceGroup(record, rule.groupBy);
    if (group === undefined) continue;
    let value = rule.value;
    if (rule.mode === 'random') {
      if (rule.property !== 'color') continue;
      value = paletteColor(JSON.stringify([rule.seed ?? 0, group.key]));
    } else if (rule.groupBy?.length) {
      value = rule.values && Object.hasOwn(rule.values, group.key) ? rule.values[group.key] : undefined;
    }
    if (rule.property === 'color' && typeof value !== 'string' ||
        rule.property === 'show' && typeof value !== 'boolean' ||
        rule.property === 'opacity' && !Number.isFinite(value) ||
        rule.property === 'thickness' && !(Number.isFinite(value) && value > 0)) continue;
    if (result === settings) result = { ...settings };
    result[rule.property] = rule.property === 'opacity' ? MathUtils.clamp(value, 0, 1) : value;
  }
  return result;
}

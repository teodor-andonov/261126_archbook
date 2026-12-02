import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide';
import { el, field, group, iconButton, input, jsonInput, select, toolbar } from './dom.js';
import { appearanceGroup, appearanceTargets, objectPropertyOptions } from './view-colors.js';

const geometries = [['surfaces', 'Surfaces'], ['surfaceEdges', 'Surface edges'], ['curves', 'Curves'], ['background', 'Background']];
const defaults = { color: '#808080', opacity: 1, show: true, thickness: 2 };

function valueControl(property, value = defaults[property]) {
  if (property === 'color') return input(value, 'color');
  if (property === 'show') {
    const control = input('', 'checkbox');
    control.checked = value === true;
    return control;
  }
  const control = input(value, 'number');
  control.step = 'any';
  control.min = property === 'opacity' ? 0 : 0.1;
  if (property === 'opacity') control.max = 1;
  return control;
}

export function appearanceEditor(view, app, update) {
  const section = group('Appearance rules');
  let previous;
  let properties = [];
  let scoped = [];
  function propertyPicker(path = []) {
    const key = JSON.stringify(path);
    const options = [['[]', 'None'], ...properties];
    if (!options.some(([value]) => value === key)) options.push([key, path.join(' › ')]);
    return select(options, key);
  }
  function sync() {
    const records = app.records();
    const sameRecords = previous && previous.models === view.models && records.length === previous.records.length &&
      records.every((record, index) => record === previous.records[index]);
    if (sameRecords && previous.rules === view.appearanceRules) return;
    previous = { rules: view.appearanceRules, models: view.models, records };
    const rules = Array.isArray(view.appearanceRules) ? view.appearanceRules : [];
    if (!sameRecords) {
      scoped = Array.isArray(view.models) ? records.filter((record) => view.models.includes(record.modelId)) : records;
      const options = new Map(['id', 'modelId', 'type', 'layer', 'material'].map((key) => [JSON.stringify([key]), key]));
      for (const [path, label] of objectPropertyOptions(scoped)) options.set(path, label);
      properties = [...options];
    }
    const fields = [el('h3', '', 'Appearance rules')];
    const changeRules = (appearanceRules) => update({ appearanceRules });
    function add(container, label, control, change, parse = (item) => item.value) {
      control.setAttribute('aria-label', label);
      control.onchange = () => {
        control.setCustomValidity('');
        try {
          if (!control.checkValidity()) return control.reportValidity();
          change(parse(control));
        } catch (error) { control.setCustomValidity(error.message); control.reportValidity(); }
      };
      control.oninput = () => control.setCustomValidity('');
      container.append(field(label, control));
    }
    const readJSON = (control) => JSON.parse(control.value);
    const readValue = (control) => control.type === 'checkbox' ? control.checked :
      control.type === 'number' ? control.valueAsNumber : control.value;
    for (const [index, rule] of rules.entries()) {
      const row = el('fieldset', 'appearance-rule');
      row.append(el('legend', '', 'Rule ' + (index + 1)));
      function change(patch) {
        changeRules(rules.map((item, position) => position === index ? { ...item, ...patch } : item));
      }
      function move(offset) {
        const next = [...rules];
        [next[index], next[index + offset]] = [next[index + offset], next[index]];
        changeRules(next);
      }
      const up = iconButton(ArrowUp, 'Move rule up', () => move(-1));
      const down = iconButton(ArrowDown, 'Move rule down', () => move(1));
      up.disabled = index === 0;
      down.disabled = index === rules.length - 1;
      row.append(toolbar(up, down, iconButton(Trash2, 'Remove rule', () => changeRules(rules.filter((_, position) => index !== position)))));
      add(row, 'Geometry', select(geometries, rule.geometry), (geometry) => {
        const property = appearanceTargets[geometry].includes(rule.property) ? rule.property : 'color';
        change({ geometry, property, ...(property !== rule.property && { value: defaults[property], values: {} }),
          ...(geometry === 'background' && { filter: [], groupBy: [] }) });
      });
      add(row, 'Property', select(appearanceTargets[rule.geometry] ?? [], rule.property), (property) =>
        change({ property, mode: 'explicit', value: defaults[property], values: {} }));
      if (rule.geometry !== 'background') {
        const filters = Array.isArray(rule.filter) ? rule.filter : [];
        for (const [index, item] of filters.entries()) {
          function changeFilter(patch) {
            change({ filter: filters.map((entry, position) => position === index ? { ...entry, ...patch } : entry) });
          }
          const filter = el('fieldset', 'appearance-rule');
          filter.append(el('legend', '', 'Filter ' + (index + 1)));
          add(filter, 'Property path', propertyPicker(item.path), (path) => {
            if (!path.length) throw new Error('Choose a property or remove this filter.');
            changeFilter({ path });
          }, readJSON);
          add(filter, 'Match', select([['eq', 'Equals or contains'], ['neq', 'Does not equal or contain']], item.operator ?? 'eq'),
            (operator) => changeFilter({ operator }));
          const value = input(typeof item.value === 'string' ? item.value : JSON.stringify(item.value));
          add(filter, 'Match value', value, (text) => {
            let parsed;
            try { parsed = JSON.parse(text); } catch { parsed = text; }
            changeFilter({ value: parsed });
          });
          filter.append(iconButton(Trash2, 'Remove filter', () =>
            change({ filter: filters.filter((_, position) => position !== index) })));
          row.append(filter);
        }
        row.append(toolbar(iconButton(Plus, 'Add filter', () =>
          change({ filter: [...filters, { path: ['type'], value: '' }] }))));
        add(row, 'Group by', propertyPicker(rule.groupBy), (groupBy) => change({ groupBy, values: {} }), readJSON);
      }
      add(row, 'Value mode', select(rule.property === 'color' ? ['explicit', 'random'] : ['explicit'], rule.mode ?? 'explicit'),
        (mode) => change({ mode }));
      if (rule.mode === 'random') {
        const seed = input(rule.seed ?? 0, 'number');
        seed.step = '1';
        seed.required = true;
        add(row, 'Seed', seed, (value) => change({ seed: value }), readValue);
      } else if (rule.groupBy?.length) {
        const keys = new Map(Object.keys(rule.values ?? {}).map((key) => [key, key]));
        for (const record of scoped) {
          const group = appearanceGroup(record, rule.groupBy);
          if (group) keys.set(group.key, group.label);
        }
        const candidates = [...keys].filter(([key]) => !Object.hasOwn(rule.values ?? {}, key));
        const available = select(candidates.slice(0, 200));
        for (const [key, value] of Object.entries(rule.values ?? {})) {
          add(row, keys.get(key), valueControl(rule.property, value), (next) => change({ values: { ...rule.values, [key]: next } }), readValue);
          row.append(iconButton(Trash2, 'Remove value for ' + keys.get(key), () => {
            const values = { ...rule.values };
            delete values[key];
            change({ values });
          }));
        }
        if (candidates.length) row.append(toolbar(available, iconButton(Plus, 'Add group value', () =>
          change({ values: { ...rule.values, [available.value]: defaults[rule.property] } }))));
        const values = jsonInput(rule.values ?? {});
        values.rows = 2;
        add(row, 'Values by group (JSON)', values, (value) => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Enter an object keyed by group.');
          change({ values: value });
        }, readJSON);
      } else {
        add(row, 'Value', valueControl(rule.property, rule.value), (value) => change({ value }), readValue);
      }
      fields.push(row);
    }
    fields.push(toolbar(iconButton(Plus, 'Add appearance rule', () => changeRules([
      ...rules, { geometry: 'surfaces', property: 'color', mode: 'explicit', value: '#808080' },
    ]))));
    section.replaceChildren(...fields);
  }
  const legend = group('Legend');
  let previousLegend;
  function syncLegend() {
    if (previousLegend?.value === view.legend && previousLegend?.properties === properties) return;
    previousLegend = { value: view.legend, properties };
    const setup = view.legend ?? {};
    const fields = [el('h3', '', 'Legend')];
    const groupBy = propertyPicker(setup.groupBy);
    groupBy.setAttribute('aria-label', 'Legend group by');
    groupBy.onchange = () => update({ legend: { ...setup, groupBy: JSON.parse(groupBy.value) } });
    const geometry = select(geometries.slice(0, 3), setup.geometry ?? 'surfaces');
    geometry.onchange = () => update({ legend: { ...setup, geometry: geometry.value } });
    fields.push(field('Group by', groupBy), field('Geometry', geometry));
    legend.replaceChildren(...fields);
  }
  return { section, legend, sync() { sync(); syncLegend(); } };
}

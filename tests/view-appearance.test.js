import assert from 'node:assert/strict';
import test from 'node:test';
import { appearanceGroup, applyAppearanceRules } from '../src/app/view-colors.js';
import { modelExportBase } from '../src/tools/model/runtime.js';
import { viewModelStatus } from '../src/tools/project/views.js';

test('appearance rules resolve independently by geometry, target and ordered group value', () => {
  const groupBy = ['attributes', 'tags'];
  const record = { type: 'cell', attributes: { tags: ['mep', 'glazing'] } };
  const reversed = { ...record, attributes: { tags: ['glazing', 'mep'] } };
  const rules = [
    { geometry: 'surfaces', property: 'color', groupBy, mode: 'random', seed: 0 },
    { geometry: 'surfaces', property: 'color', groupBy, mode: 'explicit', values: { glazing: '#123456' } },
    { geometry: 'curves', property: 'show', filter: [{ path: ['type'], value: 'cell' }], value: false },
  ];
  const base = { color: '#888888', show: true };
  const resolved = applyAppearanceRules(base, rules, 'surfaces', record);
  assert.match(resolved.color, /^hsl/);
  assert.deepEqual(resolved, applyAppearanceRules(base, rules, 'surfaces', reversed));
  assert.equal(appearanceGroup(record, groupBy).label, 'glazing, mep');
  assert.equal(applyAppearanceRules(base, rules, 'surfaces', { attributes: { tags: ['glazing'] } }).color, '#123456');
  assert.equal(applyAppearanceRules(base, rules, 'curves', record).show, false);
  assert.equal(applyAppearanceRules(base, rules, 'surfaceEdges', record), base);
});

test('view status only reports missing or retained results the view uses', () => {
  const states = new Map([['grid', { status: 'ready', records: [{}] }],
    ['details', { status: 'stale', records: [{}] }]]);
  assert.equal(viewModelStatus({ models: ['grid', 'reference'] }, null, states).message, 'Missing results: reference');
  assert.equal(viewModelStatus({ models: ['grid', 'details'] }, null, states).message, 'Retained results: details (stale)');
});

test('generated model basenames are relative to the package and separate evaluation exports', () => {
  const descriptor = { id: 'grid' };
  assert.equal(modelExportBase({ descriptor, path: 'models/grid/model.json' }, 'step'), 'models/grid/output/model');
  assert.equal(modelExportBase({ descriptor, path: 'models/moved/model.json' }, 'step', 'six-bay'), 'models/moved/output/model-evaluation');
});

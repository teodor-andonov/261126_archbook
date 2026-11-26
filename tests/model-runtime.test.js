import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { nodeProjectFiles } from '../src/cli/node-project-files.js';
import { nodeRuntime } from '../src/cli/node-runtime.js';
import { openProject, saveDraft } from '../src/tools/project/project.js';
import { createRuntime } from '../src/tools/model/runtime.js';

test('the independent Node runtime compiles and rebuilds a project model', async (t) => {
  const files = nodeProjectFiles(fileURLToPath(new URL('../demos/canopy-study/', import.meta.url)));
  const runtime = nodeRuntime(await openProject(files));
  t.after(() => runtime.close());
  const result = await runtime.rebuild('canopy');
  assert.equal(result.records.length, 4);
});

test('preview reuses accepted native work and cancellation or edits cannot replace it', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-lifecycle-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../demos/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  const project = await openProject(files);
  let counter = 0;
  let unblock;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const runtime = createRuntime(project, () => {
    const worker = ++counter;
    return {
      run(action) {
        if (worker > 1) { markStarted(); return new Promise((resolve) => { unblock = resolve; }); }
        return Promise.resolve({ records: [{ id: action === 'build' ? 'initial' : 'preview' }], tessellationMs: 0 });
      },
      close() {},
    };
  }, async () => '');
  t.after(() => runtime.close());
  await runtime.rebuild('frame');
  await runtime.rebuild('frame', { tolerance: 0.1 });
  assert.equal(counter, 1);
  assert.equal(runtime.states.get('frame').records[0].id, 'preview');
  const pending = runtime.rebuild('frame', { force: true });
  const cancelled = assert.rejects(pending, /cancelled|superseded/);
  await started;
  runtime.cancel('frame');
  unblock({ records: [{ id: 'obsolete' }] });
  await cancelled;
  assert.equal(runtime.states.get('frame').records[0].id, 'preview');
  const path = 'models/frame/parameters.json';
  const original = await files.readText(path);
  await files.write(path, '{ "width": 8 }');
  await assert.rejects(saveDraft(files, path, original, '{ "width": 9 }'), /changed on disk/);
  await assert.rejects(runtime.exportModel('frame', 'step'), /Rebuild/);
});

test('cancelling a dependency build stops the active child before the target starts', async (t) => {
  const files = nodeProjectFiles(fileURLToPath(new URL('../demos/canopy-study/', import.meta.url)));
  const project = await openProject(files);
  let counter = 0;
  let unblock;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const runtime = createRuntime(project, () => {
    counter++;
    return {
      run() { markStarted(); return new Promise((resolve) => { unblock = resolve; }); },
      close() {},
    };
  }, async () => '');
  t.after(() => runtime.close());
  const pending = runtime.rebuild('canopy');
  const cancelled = assert.rejects(pending, /cancelled|superseded/);
  await started;
  runtime.cancel('canopy');
  unblock({ records: [], tessellationMs: 0 });
  await cancelled;
  assert.equal(counter, 1);
  assert.equal(runtime.states.get('reference').status, 'cancelled');
  assert.equal(runtime.states.get('canopy').status, 'cancelled');
});

test('Build All orders shared inputs once and replaces scoped results before dependent builds', async (t) => {
  const files = nodeProjectFiles(fileURLToPath(new URL('../demos/canopy-study/', import.meta.url)));
  const project = await openProject(files);
  const builds = [];
  const runtime = createRuntime(project, () => ({
    async run(action, payload) {
      if (action === 'geometry') return [];
      if (action === 'build') builds.push([payload.id, payload.scope]);
      return { records: [], tessellationMs: 0 };
    },
    close() {},
  }), async () => '');
  t.after(() => runtime.close());
  await runtime.rebuild('canopy', { scope: 'supports' });
  assert.deepEqual(builds.splice(0), [['reference', null], ['canopy', 'supports']]);
  const results = await runtime.buildAll();
  const ids = results.map(([id]) => id);
  assert.equal(ids.length, project.models.length);
  assert.equal(new Set(ids).size, ids.length);
  assert(ids.indexOf('reference') < ids.indexOf('canopy'));
  assert(ids.indexOf('canopy') < ids.indexOf('check'));
  assert.deepEqual(builds.filter(([id]) => id === 'canopy'), [['canopy', null]]);
  assert(!builds.some(([id]) => id === 'reference'));
  assert(results.every(([, result]) => result.status === 'ready' && result.scope === null));
});

test('Build All preflights invalid inputs and stops on failure or cancellation', async (t) => {
  const files = nodeProjectFiles(fileURLToPath(new URL('../demos/canopy-study/', import.meta.url)));
  const project = await openProject(files);
  const reference = project.models.find(({ descriptor }) => descriptor.id === 'reference').descriptor;
  let behavior = 'fail';
  let start;
  let settle;
  const builds = [];
  const runtime = createRuntime(project, () => ({
    async run(action, payload) {
      if (action !== 'build') return [];
      builds.push(payload.id);
      if (payload.id === 'canopy') {
        if (behavior === 'fail') throw new Error('model failed');
        start();
        await new Promise((resolve) => { settle = resolve; });
      }
      return { records: [], tessellationMs: 0 };
    },
    close() {},
  }), async () => '');
  t.after(() => runtime.close());
  reference.inputs = { loop: 'canopy' };
  await assert.rejects(runtime.buildAll(), /cycle/);
  reference.inputs = { missing: 'nowhere' };
  await assert.rejects(runtime.buildAll(), /nowhere is missing/);
  assert.deepEqual(builds, []);
  delete reference.inputs;
  await assert.rejects(runtime.buildAll(), /model failed/);
  assert.deepEqual(builds.splice(0), ['reference', 'canopy']);
  assert.equal(runtime.states.get('reference').status, 'ready');
  behavior = 'block';
  const started = new Promise((resolve) => { start = resolve; });
  const cancelled = assert.rejects(runtime.buildAll(), /cancelled/);
  await started;
  runtime.cancelAll();
  settle();
  await cancelled;
  assert.deepEqual(builds, ['canopy']);
  assert.equal(runtime.states.get('canopy').status, 'cancelled');
  assert.equal(runtime.states.get('reference').status, 'ready');
});

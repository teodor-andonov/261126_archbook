import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { openProject, saveDraft } from '../src/tools/project/project.js';
import { createRuntime } from '../src/tools/model/runtime.js';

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
  const path = 'models/frame/model.json';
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

test('Build All and individual rebuilds use saved settings and pass scoped results downstream', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-model-settings-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../demos/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  const path = 'models/canopy/model.json';
  const settings = JSON.parse(await files.readText(path));
  await files.write(path, JSON.stringify({ ...settings, buildScope: 'supports', previewTolerance: 0.15 }));
  const project = await openProject(files);
  const builds = [];
  const runtime = createRuntime(project, () => ({
    async run(action, payload) {
      if (action === 'geometry') return {};
      if (action === 'build') {
        builds.push([payload.id, payload.scope, payload.tolerance]);
        if (payload.id === 'check') {
          assert(Object.values(payload.inputs).some(({ records }) => records.some(({ id }) => id === 'supports')));
        }
        return { records: payload.scope ? [{ id: payload.scope }] : [], tessellationMs: 0 };
      }
      return { records: [{ id: 'supports' }], tessellationMs: 0 };
    },
    close() {},
  }), async () => '');
  t.after(() => runtime.close());
  await runtime.rebuild('check');
  assert.deepEqual(builds.find(([id]) => id === 'canopy'), ['canopy', 'supports', 0.15]);
  builds.length = 0;
  const results = await runtime.buildAll();
  const ids = results.map(([id]) => id);
  assert.equal(ids.length, project.models.length);
  assert.equal(new Set(ids).size, ids.length);
  assert(ids.indexOf('reference') < ids.indexOf('canopy'));
  assert(ids.indexOf('canopy') < ids.indexOf('check'));
  assert(!builds.some(([id]) => id === 'canopy'));
  assert(!builds.some(([id]) => id === 'reference'));
  assert(results.every(([id, result]) => result.status === 'ready' && result.scope === (id === 'canopy' ? 'supports' : null)));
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

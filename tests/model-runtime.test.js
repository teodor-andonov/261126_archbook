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
  const result = await runtime.rebuild('canopy', { dependencies: true });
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
  const pending = runtime.rebuild('canopy', { dependencies: true });
  const cancelled = assert.rejects(pending, /cancelled|superseded/);
  await started;
  runtime.cancel('canopy');
  unblock({ records: [], tessellationMs: 0 });
  await cancelled;
  assert.equal(counter, 1);
  assert.equal(runtime.states.get('reference').status, 'cancelled');
  assert.equal(runtime.states.get('canopy').status, 'cancelled');
});

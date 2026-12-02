import assert from 'node:assert/strict';
import { cp, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { discoverProject } from '../src/tools/project/discover.js';
import { createProject, initializeWorkingView, openProject } from '../src/tools/project/project.js';
import { defaultView, viewObjectLocks } from '../src/tools/project/views.js';

test('view locks can override a model or an individual object in either direction', () => {
  const objectKey = ({ modelId, id }) => JSON.stringify([modelId, id === 'rhino-guid' ? 'curve' : id]);
  const locked = { modelId: 'reference', id: 'surface', locked: true };
  const curve = { modelId: 'reference', id: 'curve' };
  const grid = { modelId: 'grid', id: 'surface' };
  const inherited = viewObjectLocks({}, objectKey);
  assert.equal(inherited(locked, objectKey(locked)), true);
  assert.equal(inherited(curve, objectKey(curve)), false);
  const overridden = viewObjectLocks({ objectLocks: [
    { modelId: 'reference', id: 'rhino-guid', locked: true },
    { modelId: 'reference', locked: false },
    { modelId: 'grid', locked: true },
    { modelId: 'grid', id: 'surface', locked: false },
  ] }, objectKey);
  assert.equal(overridden(locked, objectKey(locked)), false);
  assert.equal(overridden(curve, objectKey(curve)), true);
  assert.equal(overridden(grid, objectKey(grid)), false);
  assert.equal(overridden({ modelId: 'grid', id: 'edge' }, objectKey({ modelId: 'grid', id: 'edge' })), true);
});

async function openFixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'archbook-discovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../examples/discovery/', import.meta.url), root, { recursive: true });
  return root;
}

test('nested model references follow identity after a folder rename', async (t) => {
  const root = await openFixture(t);
  const files = nodeProjectFiles(root);
  const original = await discoverProject(files);
  assert.equal(original.project.id, 'discovery-fixture');
  assert.equal(original.models.length, 2);
  assert.deepEqual(original.diagnostics, []);

  await rename(join(root, 'models/references/envelope'), join(root, 'models/references/renamed'));
  const moved = await discoverProject(files);
  assert.deepEqual(moved.diagnostics, []);
  const model = moved.models.find(({ descriptor }) => descriptor.id === 'envelope');
  assert.equal(model.path, 'models/references/renamed/model.json');
});

test('duplicate model IDs leave input references ambiguous', async (t) => {
  const root = await openFixture(t);
  await cp(join(root, 'models/references/envelope'), join(root, 'models/references/copy'), { recursive: true });
  const { diagnostics } = await discoverProject(nodeProjectFiles(root));
  assert.deepEqual(diagnostics.map(({ code }) => code), ['duplicate-model-id', 'ambiguous-input']);
  assert.equal(diagnostics[1].targetId, 'envelope');
});

test('invalid descriptors and unresolved inputs are both reported', async (t) => {
  const root = await openFixture(t);
  await writeFile(join(root, 'models/references/envelope/model.json'), '{');
  const { diagnostics } = await discoverProject(nodeProjectFiles(root));
  assert.deepEqual(diagnostics.map(({ code }) => code), ['invalid-descriptor', 'unresolved-input']);
});

test('a folder without a root descriptor is rejected', async (t) => {
  const root = await openFixture(t);
  await rm(join(root, 'project.json'));
  const result = await discoverProject(nodeProjectFiles(root));
  assert.equal(result.project, null);
  assert.deepEqual(result.models, []);
  assert.equal(result.diagnostics[0].code, 'missing-project');
});

test('new projects start with a transparent Working View for current and future models', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-create-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = await createProject(nodeProjectFiles(root), 'New Project', {});
  const view = defaultView(project);
  assert.equal(view.id, project.project.defaultViewId);
  assert.equal(view.models, 'all');
  assert.deepEqual([view.style.backgroundOpacity, view.style.mode, view.style.surface, view.style.edge], [0, 'override', '#808080', '#000000']);
});

test('legacy initialization recovers from a failed descriptor write and follows the View ID after a move', async (t) => {
  const root = await openFixture(t);
  const files = nodeProjectFiles(root);
  const original = await openProject(files);
  const writing = files.write;
  files.write = async (path, content) => {
    if (path === 'project.json') throw new Error('Write interrupted');
    return writing(path, content);
  };
  await assert.rejects(initializeWorkingView(original), /Write interrupted/);
  files.write = writing;
  const partial = await openProject(files);
  assert.equal(partial.resources.view.length, 1);
  const id = partial.resources.view[0].descriptor.id;
  const initialized = await initializeWorkingView(partial);
  assert.equal(initialized.resources.view.length, 1);
  assert.equal(initialized.project.defaultViewId, id);
  await rename(join(root, 'media/views/working/working.view.json'), join(root, 'media/views/moved.view.json'));
  assert.equal(defaultView(await openProject(files)).id, id);
});

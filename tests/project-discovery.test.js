import assert from 'node:assert/strict';
import { cp, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { discoverProject } from '../src/tools/project/discover.js';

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

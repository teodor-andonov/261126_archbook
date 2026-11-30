import assert from 'node:assert/strict';
import test from 'node:test';
import { createDraftSaves } from '../src/app/draft-saves.js';

const callbacks = { saved() {}, changed() {} };
const text = (value) => value;

test('Save writes just the snapshot taken when clicked', async () => {
  let disk = 'original';
  let started;
  let release;
  const firstWrite = new Promise((resolve) => { started = resolve; });
  const files = {
    async readText() { return disk; },
    async write(path, value) {
      if (value === 'first') {
        started();
        await new Promise((resolve) => { release = resolve; });
      }
      disk = value;
    },
  };
  const saves = createDraftSaves(callbacks);
  const entry = { path: 'source.txt', draft: 'first', savedText: disk };
  saves.mark(files, entry, text, 'source.txt');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(disk, 'original');
  assert.equal(saves.status(entry), 'Unsaved');
  const flushed = saves.save(entry);
  await firstWrite;
  entry.draft = 'second';
  saves.mark(files, entry, text, 'source.txt');
  release();
  await flushed;
  assert.equal(disk, 'first');
  assert.equal(saves.status(entry), 'Unsaved');
  await saves.save(entry);
  assert.equal(disk, 'second');
  assert.equal(entry.savedText, 'second');
  assert.equal(saves.entries().length, 0);
});

test('Save retries write failures and preserves conflicting drafts without overwriting disk', async () => {
  let disk = 'original';
  let canWrite = false;
  const files = {
    async readText() { return disk; },
    async write(path, value) {
      if (!canWrite) throw new Error('Permission denied');
      disk = value;
    },
  };
  const saves = createDraftSaves(callbacks);
  const entry = { path: 'source.txt', draft: 'local', savedText: disk };
  saves.mark(files, entry, text, 'source.txt');
  await assert.rejects(saves.save(entry), /Permission denied/);
  assert.equal(entry.draft, 'local');
  assert.equal(saves.status(entry), 'Permission denied');
  assert.equal(saves.canSave(entry), true);
  canWrite = true;
  await saves.save(entry);
  assert.equal(disk, 'local');
  disk = 'external';
  entry.draft = 'conflict';
  saves.mark(files, entry, text, 'source.txt');
  await assert.rejects(saves.save(entry), /changed on disk/);
  assert.equal(disk, 'external');
  assert.equal(entry.draft, 'conflict');
  await saves.discard(entry);
  assert.equal(saves.entries().length, 0);
});

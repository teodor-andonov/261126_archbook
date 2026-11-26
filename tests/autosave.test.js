import assert from 'node:assert/strict';
import test from 'node:test';
import { createAutosave } from '../src/app/autosave.js';

const callbacks = { saved() {}, failed() {}, changed() {} };
const text = (value) => value;

test('autosave retains the newest edit while the previous write is in flight', async () => {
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
  const saves = createAutosave(callbacks);
  const entry = { draft: 'first', savedText: disk };
  saves.schedule(files, 'source.txt', entry, text, 'source.txt', 60000);
  const flushed = saves.flush();
  await firstWrite;
  entry.draft = 'second';
  saves.schedule(files, 'source.txt', entry, text, 'source.txt', 60000);
  release();
  await flushed;
  assert.equal(disk, 'second');
  assert.equal(entry.savedText, 'second');
  assert.equal(saves.pending, false);
});

test('autosave retries write failures and preserves conflicting drafts without overwriting disk', async () => {
  let disk = 'original';
  let canWrite = false;
  const files = {
    async readText() { return disk; },
    async write(path, value) {
      if (!canWrite) throw new Error('Permission denied');
      disk = value;
    },
  };
  const saves = createAutosave(callbacks);
  const entry = { draft: 'local', savedText: disk };
  saves.schedule(files, 'source.txt', entry, text, 'source.txt', 60000);
  await assert.rejects(saves.flush(), /Permission denied/);
  assert.equal(entry.draft, 'local');
  assert.equal(saves.failures.length, 1);
  canWrite = true;
  await saves.flush();
  assert.equal(disk, 'local');
  disk = 'external';
  entry.draft = 'conflict';
  saves.schedule(files, 'source.txt', entry, text, 'source.txt', 60000);
  await assert.rejects(saves.flush(), /changed on disk/);
  assert.equal(disk, 'external');
  assert.equal(entry.draft, 'conflict');
  await saves.discard(entry);
  assert.equal(saves.pending, false);
});

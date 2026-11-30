import assert from 'node:assert/strict';
import test from 'node:test';
import { requestQueue } from '../src/tools/project/request-queue.js';

const requestPath = (id) => '.archbook/requests/' + id + '.json';
const resultPath = (id) => '.archbook/results/' + id + '.json';
const operation = { command: 'test' };

function harness() {
  const data = new Map();
  let calls = 0;
  let stopped = false;
  let failResult = false;
  const files = {
    async list(path) {
      return [...data.keys()].filter((key) => key.startsWith(path + '/'))
        .map((key) => ({ kind: 'file', name: key.slice(path.length + 1) }));
    },
    async readText(path) {
      if (data.has(path)) return data.get(path);
      throw new DOMException(path, 'NotFoundError');
    },
    async write(path, content) {
      if (failResult && JSON.parse(content).status === 'succeeded') throw new Error('Disk is full');
      data.set(path, content);
    },
  };
  const commands = new Map([['test', ({ fail, stop }) => async () => {
    calls++;
    if (fail) throw new Error('Failed step');
    if (stop) stopped = true;
    return { count: calls };
  }]]);
  const queue = () => requestQueue(files, commands, () => {}, () => stopped);
  function submit(operations) {
    const id = crypto.randomUUID();
    data.set(requestPath(id), JSON.stringify({ schemaVersion: 1, operations }));
    return id;
  }
  return { queue, data, submit, calls: () => calls, failResult: (fail) => { failResult = fail; } };
}

test('the queue validates an entire batch and ignores temporary files', async () => {
  const h = harness();
  h.data.set('.archbook/requests/publish.tmp', '{}');
  const id = h.submit([operation, { command: 'unknown' }]);
  const invalid = await h.queue()();
  assert.equal(invalid.requestId, id);
  assert.equal(invalid.status, 'failed');
  assert.equal(invalid.error.operationIndex, 1);
  assert.equal(h.calls(), 0);
  assert.equal(await h.queue()(), undefined);
});

test('failed steps retain prior results and completed requests survive a reopen', async () => {
  const h = harness();
  h.submit([operation, { ...operation, fail: true }, operation]);
  const result = await h.queue()();
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.results, [{ ...operation, count: 1 }]);
  assert.equal(result.error.operationIndex, 1);
  assert.equal(await h.queue()(), undefined);
  assert.equal(h.calls(), 2);
});

test('closing interrupts a batch and a persisted running result is never replayed', async () => {
  const interrupted = harness();
  interrupted.submit([{ ...operation, stop: true }, operation]);
  const result = await interrupted.queue()();
  assert.equal(result.status, 'interrupted');
  assert.equal(result.results.length, 1);
  const reopened = harness();
  const id = reopened.submit([operation]);
  reopened.data.set(resultPath(id), '{"status":"running","results":[]}');
  await reopened.queue()();
  assert.equal(JSON.parse(reopened.data.get(resultPath(id))).status, 'interrupted');
  assert.equal(reopened.calls(), 0);
});

test('a failed result write is retried without repeating operation side effects', async () => {
  const h = harness();
  const id = h.submit([operation]);
  const processNext = h.queue();
  h.failResult(true);
  await assert.rejects(processNext(), /Disk is full/);
  assert.equal(JSON.parse(h.data.get(resultPath(id))).status, 'running');
  h.failResult(false);
  await processNext();
  assert.equal(JSON.parse(h.data.get(resultPath(id))).status, 'succeeded');
  assert.equal(h.calls(), 1);
});

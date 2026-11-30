import { readJSON, writeJSON } from './files.js';

const requests = '.archbook/requests';
const results = '.archbook/results';
const requestName = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.json$/;
const missing = (error) => error.name === 'NotFoundError' || error.code === 'ENOENT';
const message = (error) => error?.message ?? String(error);

export function requestQueue(files, commands, synchronize, stopped) {
  const unwritten = new Map();
  const completed = new Set();
  const publish = (name, result) => writeJSON(files, results + '/' + name, result);

  async function complete(name, result) {
    unwritten.set(name, result);
    await publish(name, result);
    unwritten.delete(name);
    completed.add(name);
  }

  async function executeRequest(name) {
    const result = { schemaVersion: 1, requestId: name.slice(0, -5), status: 'running',
      startedAt: new Date().toISOString(), results: [] };
    let operationIndex;
    try {
      const request = await readJSON(files, requests + '/' + name);
      if (request?.schemaVersion !== 1 || !Array.isArray(request.operations) || !request.operations.length) {
        throw new Error('Expected schemaVersion 1 and a nonempty operations array.');
      }
      const operations = request.operations.map((operation, index) => {
        operationIndex = index;
        const command = commands.get(operation?.command);
        if (!command) throw new Error('Unknown request command: ' + operation?.command);
        return command(operation);
      });
      operationIndex = undefined;
      if (stopped()) return;
      await publish(name, result);
      await synchronize();
      for (const [index, execute] of operations.entries()) {
        operationIndex = index;
        if (stopped()) break;
        const step = { command: request.operations[index].command, ...await execute() };
        JSON.stringify(step);
        result.results.push(step);
      }
      result.status = stopped() ? 'interrupted' : 'succeeded';
    } catch (error) {
      result.status = stopped() ? 'interrupted' : 'failed';
      result.error = { operationIndex, message: message(error) };
    }
    if (result.status === 'interrupted' && !result.error) {
      result.error = { operationIndex, message: 'Archbook closed or switched projects during the request.' };
    }
    result.finishedAt = new Date().toISOString();
    await complete(name, result);
    return result;
  }

  return async function processNext(run = (execute) => execute()) {
    for (const [name, result] of unwritten) await complete(name, result);
    const entries = await files.list(requests);
    for (const { name } of entries.filter(({ kind, name }) => kind === 'file' && requestName.test(name))
      .sort((a, b) => a.name.localeCompare(b.name))) {
      if (stopped()) return;
      if (completed.has(name)) continue;
      const existing = await readJSON(files, results + '/' + name).catch((error) => {
        if (missing(error)) return undefined;
        if (error instanceof SyntaxError) return { status: 'invalid', requestId: name.slice(0, -5), schemaVersion: 1, results: [] };
        throw error;
      });
      if (existing?.status === 'running' || existing?.status === 'invalid') {
        await complete(name, { ...existing, status: 'interrupted', finishedAt: new Date().toISOString(),
          error: { message: 'Archbook stopped during execution. Check outputs before submitting a new request.' } });
        continue;
      }
      if (existing === undefined) return run(() => executeRequest(name));
      completed.add(name);
    }
  };
}

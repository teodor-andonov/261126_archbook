import { Worker } from 'node:worker_threads';
import * as esbuild from 'esbuild-wasm';
import { compileModel } from '../tools/model/load-source.js';
import { createRuntime } from '../tools/model/runtime.js';
import { attachWorker } from '../tools/model/worker-client.js';

export const nodeRuntime = (project, notify) => createRuntime(project, () => {
  const worker = new Worker(new URL('./model-worker.js', import.meta.url), { execArgv: [], stdout: true, stderr: true });
  worker.stdout.resume();
  worker.stderr.resume();
  return attachWorker((message) => worker.postMessage(message), () => worker.terminate(), (message, error) => {
    worker.on('message', message);
    worker.on('error', error);
    worker.on('exit', (code) => { if (code) error(new Error('Model worker exited with status ' + code)); });
  });
}, (files, entry) => compileModel(esbuild, files, entry), notify);

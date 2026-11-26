import * as esbuild from 'esbuild-wasm';
import compilerURL from 'esbuild-wasm/esbuild.wasm?url';
import { compileModel } from '../tools/model/load-source.js';
import { createRuntime } from '../tools/model/runtime.js';
import { attachWorker } from '../tools/model/worker-client.js';

let compiler;
export const browserRuntime = (project, notify) => createRuntime(project, () => {
  const worker = new Worker(new URL('./model-worker.js', import.meta.url), { type: 'module' });
  return attachWorker((message) => worker.postMessage(message), () => worker.terminate(), (message, error) => {
    worker.addEventListener('message', (event) => message(event.data));
    worker.addEventListener('error', (event) => error(new Error(event.message || 'Model worker failed to start.')));
  });
}, async (files, entry) => {
  await (compiler ??= esbuild.initialize({ wasmURL: compilerURL }));
  return compileModel(esbuild, files, entry);
}, notify);

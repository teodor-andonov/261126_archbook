import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import esbuild from 'esbuild-wasm/lib/browser.js';
import { compileModel } from '../tools/model/load-source.js';
import { createRuntime } from '../tools/model/runtime.js';
import { attachWorker } from '../tools/model/worker-client.js';

let compilerReady;

async function initializeCompiler() {
  // The esbuild-wasm CLI strips environment variables its Windows Node process needs.
  // The shared virtual-file compiler can run directly in Node using esbuild's portable API.
  globalThis.self ??= globalThis;
  const wasm = await readFile(new URL(import.meta.resolve('esbuild-wasm/esbuild.wasm')));
  await esbuild.initialize({ wasmModule: await WebAssembly.compile(wasm), worker: false });
}

export const nodeRuntime = (project, notify) => createRuntime(project, () => {
  const worker = new Worker(new URL('./model-worker.js', import.meta.url), { execArgv: [], stdout: true, stderr: true });
  worker.stdout.resume();
  worker.stderr.resume();
  return attachWorker((message) => worker.postMessage(message), () => worker.terminate(), (message, error) => {
    worker.on('message', message);
    worker.on('error', error);
    worker.on('exit', (code) => { if (code) error(new Error('Model worker exited with status ' + code)); });
  });
}, async (files, entry) => {
  await (compilerReady ??= initializeCompiler());
  return compileModel(esbuild, files, entry);
}, notify);

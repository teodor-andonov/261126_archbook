import { createEvaluator } from '../tools/model/execute.js';
import { exportRhino } from '../tools/model/rhino-export.js';
import { receiveRequests } from '../tools/model/worker-client.js';

const evaluator = createEvaluator(async (code) => {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return await import(/* @vite-ignore */ url); }
  finally { URL.revokeObjectURL(url); }
}, exportRhino);

receiveRequests(evaluator, (handler) => self.addEventListener('message', (event) => handler(event.data)), (result) => self.postMessage(result));

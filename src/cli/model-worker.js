import { parentPort } from 'node:worker_threads';
import { createEvaluator } from '../tools/model/execute.js';
import { exportRhino } from '../tools/model/rhino-export.js';
import { receiveRequests } from '../tools/model/worker-client.js';

const evaluator = createEvaluator((code) => import('data:text/javascript;base64,' + Buffer.from(code).toString('base64')), exportRhino);
receiveRequests(evaluator, (handler) => parentPort.on('message', handler), (result) => parentPort.postMessage(result));

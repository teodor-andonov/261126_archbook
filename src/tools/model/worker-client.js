export function attachWorker(post, terminate, subscribe) {
  const pending = new Map();
  let index = 0;
  let closed = false;
  function rejectAll(error) {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  }
  subscribe(({ requestId, result, error, progress }) => {
    const request = pending.get(requestId);
    if (!request) return;
    if (progress) { request.progress?.(progress); return; }
    pending.delete(requestId);
    if (error) request.reject(new Error(error));
    else request.resolve(result);
  }, (error) => {
    closed = true;
    rejectAll(error instanceof Error ? error : new Error('Model worker stopped.'));
  });
  return {
    run(action, payload, progress) {
      if (closed) return Promise.reject(new Error('Model worker is closed.'));
      const requestId = ++index;
      return new Promise((resolve, reject) => {
        pending.set(requestId, { resolve, reject, progress });
        try { post({ requestId, action, payload }); }
        catch (error) { pending.delete(requestId); reject(error); }
      });
    },
    close() {
      if (closed) return;
      closed = true;
      terminate();
      rejectAll(new Error('Model operation was cancelled.'));
    },
  };
}

export function receiveRequests(evaluate, subscribe, send) {
  let queue = Promise.resolve();
  subscribe((message) => {
    queue = queue.then(async () => {
      try { send({ requestId: message.requestId, result: await evaluate(message, (progress) => send({ requestId: message.requestId, progress })) }); }
      catch (error) { send({ requestId: message.requestId, error: error?.message ?? String(error) }); }
    });
  });
}

import { saveDraft } from '../tools/project/project.js';

export function createAutosave({ saved, failed, changed }) {
  const jobs = new Map();
  const writes = new Map();

  function commit(job) {
    clearTimeout(job.timer);
    if (job.running) return job.running;
    if (jobs.get(job.entry) !== job) return Promise.resolve();
    const { files, path, entry, serialize, label } = job;
    const previous = writes.get(path);
    const running = (async () => {
      await previous?.catch(() => {});
      while (job.dirty) {
        job.dirty = false;
        const snapshot = structuredClone(entry.draft);
        const text = serialize(snapshot);
        if (text !== entry.savedText) await saveDraft(files, path, entry.savedText, text);
        entry.savedText = text;
        await saved(label, files);
      }
      clearTimeout(job.timer);
      jobs.delete(entry);
    })();
    writes.set(path, running);
    job.running = running.catch((error) => {
      job.dirty = true;
      job.error = error;
      failed(path, error);
      throw error;
    }).finally(() => {
      if (writes.get(path) === running) writes.delete(path);
      job.running = undefined;
      changed();
    });
    job.error = undefined;
    changed();
    return job.running;
  }

  return {
    schedule(files, path, entry, serialize, label, delay = 0) {
      const job = jobs.get(entry) ?? { entry, files, path, serialize, label };
      jobs.set(entry, job);
      job.dirty = true;
      clearTimeout(job.timer);
      job.timer = setTimeout(() => commit(job).catch(() => {}), delay);
      changed();
    },
    async flush(predicate = () => true) {
      const results = await Promise.allSettled([...jobs.values()].filter(predicate).map(commit));
      const failure = results.find(({ status }) => status === 'rejected');
      if (failure) throw failure.reason;
    },
    async discard(entry) {
      const job = jobs.get(entry);
      if (!job) return;
      clearTimeout(job.timer);
      job.dirty = false;
      await job.running?.catch(() => {});
      jobs.delete(entry);
      changed();
    },
    get pending() { return jobs.size > 0; },
    get failures() { return [...jobs.values()].filter(({ error }) => error); },
    status(entry) {
      const job = jobs.get(entry);
      return job?.error ? job.error.message : job ? 'Saving…' : 'Saved';
    },
  };
}

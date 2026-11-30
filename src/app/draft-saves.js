import { saveDraft } from '../tools/project/project.js';

const signature = (value) => JSON.stringify(value);

export function createDraftSaves({ saved, changed }) {
  const drafts = new Map();
  const writes = new Map();

  function mark(files, entry, serialize, label) {
    let job = drafts.get(entry);
    if (!job) {
      const original = typeof entry.draft === 'string' ? entry.savedText : JSON.parse(entry.savedText.replace(/^\uFEFF/, ''));
      job = { files, entry, serialize, label, baseline: signature(original) };
    }
    job.error = undefined;
    if (!job.running && signature(entry.draft) === job.baseline) drafts.delete(entry);
    else drafts.set(entry, job);
    changed();
  }

  function save(entry) {
    const job = drafts.get(entry);
    if (!job) return Promise.resolve();
    if (job.running) return job.running;
    const snapshot = structuredClone(entry.draft);
    const path = entry.path;
    const previous = writes.get(path);
    job.error = undefined;
    const operation = (async () => {
      await previous?.catch(() => {});
      const text = job.serialize(snapshot);
      if (text !== entry.savedText) await saveDraft(job.files, path, entry.savedText, text);
      entry.savedText = text;
      job.baseline = signature(snapshot);
      await saved(job.label, job.files);
    })();
    writes.set(path, operation);
    job.running = operation.catch((error) => {
      job.error = error.message;
      throw error;
    }).finally(() => {
      job.running = undefined;
      if (!job.error && signature(entry.draft) === job.baseline) drafts.delete(entry);
      if (writes.get(path) === operation) writes.delete(path);
      changed();
    });
    changed();
    return job.running;
  }

  return {
    mark, save,
    entries: (predicate = () => true) => [...drafts.keys()].filter(predicate),
    has: (entry) => drafts.has(entry),
    canSave: (entry) => drafts.has(entry) && !drafts.get(entry).running,
    async discard(entry) {
      const job = drafts.get(entry);
      if (!job) return;
      await job.running?.catch(() => {});
      entry.draft = JSON.parse(job.baseline);
      drafts.delete(entry);
      changed();
    },
    status(entry) {
      const job = drafts.get(entry);
      return job?.error ?? (job?.running ? 'Saving…' : job ? 'Unsaved' : 'Saved');
    },
  };
}

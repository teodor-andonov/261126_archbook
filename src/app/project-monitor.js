import { listTree } from '../tools/project/files.js';

const ignored = /(^|\/)(\.archbook|\.git|node_modules)(\/|$)|^\.agents\/(requests|results|work)(\/|$)/;

export function monitorProject(files, refresh, processRequests, report) {
  let closed = false;
  let task;
  let timer;
  let previous;
  let warning;

  async function scan() {
    const tree = (await listTree(files)).filter(({ path }) => !ignored.test(path));
    return JSON.stringify(await Promise.all(tree.map(async ({ path, kind }) =>
      [path, kind === 'file' ? await files.stat(path) : null])));
  }

  function check() {
    if (closed || task) return;
    clearTimeout(timer);
    task = (async () => {
      // A transient authored-file error should still allow pending requests to report a failure.
      try {
        const current = await scan();
        if (!closed && previous !== current && await refresh()) previous = current;
        warning = undefined;
      } catch (error) {
        if (warning !== error.message) report('Project sync: ' + error.message);
        warning = error.message;
      }
      if (!closed) await processRequests(() => closed);
    })().catch((error) => {
      if (!closed) report('Agent requests: ' + error.message);
    }).finally(() => {
      task = undefined;
      if (!closed) timer = setTimeout(check, 2000);
    });
  }

  function wake() {
    if (!document.hidden) check();
  }

  window.addEventListener('focus', wake);
  document.addEventListener('visibilitychange', wake);
  timer = setTimeout(check, 0);
  return () => {
    closed = true;
    clearTimeout(timer);
    window.removeEventListener('focus', wake);
    document.removeEventListener('visibilitychange', wake);
    return task;
  };
}

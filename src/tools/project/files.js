export function projectPath(path) {
  if (path === '.') return [];
  const parts = path.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[\\:\u0000]/.test(part))) {
    throw new Error('Expected a project-relative path: ' + path);
  }
  return parts;
}

export const joinPath = (...parts) => parts.filter((part) => part && part !== '.').join('/');
export const parentPath = (path) => path.split('/').slice(0, -1).join('/') || '.';
export const readJSON = async (files, path) => JSON.parse((await files.readText(path)).replace(/^\uFEFF/, ''));
export const writeJSON = (files, path, data) => files.write(path, JSON.stringify(data, null, 2) + '\n');

export async function listTree(files, root = '.') {
  const result = [];
  const entries = await files.list(root);
  entries.sort((a, b) => Number(b.kind === 'directory') - Number(a.kind === 'directory') || a.name.localeCompare(b.name));
  for (const entry of entries) {
    const path = joinPath(root, entry.name);
    result.push({ ...entry, path });
    if (entry.kind === 'directory' && !['.git', '.archbook', 'node_modules'].includes(entry.name) &&
        !['.agents/requests', '.agents/results', '.agents/work'].includes(path)) {
      result.push(...await listTree(files, path));
    }
  }
  return result;
}

export async function copyTree(source, destination, sourcePath, targetPath) {
  await destination.mkdir(targetPath);
  for (const entry of await source.list(sourcePath)) {
    const from = joinPath(sourcePath, entry.name);
    const to = joinPath(targetPath, entry.name);
    if (entry.kind === 'directory') await copyTree(source, destination, from, to);
    else await destination.write(to, await source.readBytes(from));
  }
}

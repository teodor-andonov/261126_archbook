import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function nodeProjectFiles(root) {
  return {
    async list(relativePath) {
      const entries = await readdir(join(root, relativePath), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map((entry) => ({
          name: entry.name,
          kind: entry.isDirectory() ? 'directory' : 'file',
        }));
    },
    readText(relativePath) {
      return readFile(join(root, relativePath), 'utf8');
    },
  };
}

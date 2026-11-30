import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { projectPath } from '../../src/tools/project/files.js';

export function nodeProjectFiles(root) {
  const resolve = (relative) => join(root, ...projectPath(relative));
  return {
    async list(relativePath) {
      const entries = await readdir(resolve(relativePath), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map((entry) => ({
          name: entry.name,
          kind: entry.isDirectory() ? 'directory' : 'file',
        }));
    },
    readText(relativePath) {
      return readFile(resolve(relativePath), 'utf8');
    },
    readBytes(relativePath) {
      return readFile(resolve(relativePath));
    },
    async write(relativePath, content) {
      const parts = projectPath(relativePath);
      await mkdir(join(root, ...parts.slice(0, -1)), { recursive: true });
      const target = resolve(relativePath);
      const temporary = target + '.' + crypto.randomUUID() + '.tmp';
      try {
        await writeFile(temporary, content);
        await rename(temporary, target);
      } finally {
        await rm(temporary, { force: true });
      }
    },
    mkdir(relativePath) {
      return mkdir(resolve(relativePath), { recursive: true });
    },
    remove(relativePath) {
      return rm(resolve(relativePath), { recursive: true });
    },
  };
}

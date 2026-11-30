import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const browserPackages = [
  '@classcad/smlibwasm', '@codemirror/lang-javascript', '@codemirror/lang-json', 'codemirror',
  'esbuild-wasm', 'lucide', 'pdf-lib', 'replicad', 'replicad-opencascadejs', 'rhino3dm', 'three',
];

function dependencyPaths(roots, lock) {
  const paths = new Set();
  function visit(name, parent = '') {
    let from = parent;
    while (from && !lock[from + '/node_modules/' + name]) {
      from = from.slice(0, Math.max(0, from.lastIndexOf('/node_modules/')));
    }
    const path = (from ? from + '/' : '') + 'node_modules/' + name;
    if (paths.has(path)) return;
    const item = lock[path];
    if (!item) throw new Error('Missing locked dependency: ' + path);
    paths.add(path);
    for (const dependency of Object.keys(item.dependencies ?? {})) visit(dependency, path);
    for (const peer of Object.keys(item.peerDependencies ?? {})) {
      if (!item.peerDependenciesMeta?.[peer]?.optional) visit(peer, from);
    }
  }
  for (const name of roots) visit(name);
  return paths;
}

export async function writeNotices(dir, lock) {
  const notices = join(dir, 'notices');
  await mkdir(notices, { recursive: true });
  await cp('docs/archive/261130_dependencies.md', join(notices, 'dependencies.md'));
  for (const path of dependencyPaths(browserPackages, lock)) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (!entry.isFile() || !/^(licen[cs]e|notice|copying|ofl)/i.test(entry.name)) continue;
      const target = join(notices, path.slice('node_modules/'.length).replaceAll('/', '__'), entry.name);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(path, entry.name), target);
    }
  }
}

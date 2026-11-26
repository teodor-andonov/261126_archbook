import { createWriteStream } from 'node:fs';
import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';

const runtimePackages = [
  '@classcad/smlibwasm', 'esbuild-wasm', 'playwright', 'replicad', 'replicad-opencascadejs', 'rhino3dm',
];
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

async function addTree(zip, source, target) {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const path = join(source, entry.name);
    const archivePath = target + '/' + entry.name;
    if (entry.isDirectory()) await addTree(zip, path, archivePath);
    else if (entry.isFile()) zip.addFile(path, archivePath);
  }
}

export async function writeNotices(dir, lock) {
  const notices = join(dir, 'notices');
  await mkdir(notices, { recursive: true });
  await cp('docs/dependencies.md', join(notices, 'dependencies.md'));
  for (const path of dependencyPaths([...runtimePackages, ...browserPackages], lock)) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (!entry.isFile() || !/^(licen[cs]e|notice|copying|ofl)/i.test(entry.name)) continue;
      const target = join(notices, path.slice('node_modules/'.length).replaceAll('/', '__'), entry.name);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(path, entry.name), target);
    }
  }
}

export async function writeRuntimeArchive(dir, { version, commit, lock }) {
  const zip = new yazl.ZipFile();
  for (const path of ['src/cli', 'src/tools', ...dependencyPaths(runtimePackages, lock)]) {
    await addTree(zip, path, path);
  }
  zip.addFile(join(dir, 'renderer.html'), 'dist/renderer.html');
  await addTree(zip, join(dir, 'assets'), 'dist/assets');
  await addTree(zip, join(dir, 'notices'), 'notices');
  zip.addBuffer(Buffer.from(JSON.stringify({ type: 'module', version })), 'package.json');
  zip.addBuffer(Buffer.from(JSON.stringify({ version, commit, entry: 'src/cli/run.js' })), 'runtime.json');
  const downloads = join(dir, 'downloads');
  await mkdir(downloads, { recursive: true });
  const write = pipeline(zip.outputStream, createWriteStream(join(downloads, 'archbook-runtime-' + version + '.zip')));
  zip.on('error', (error) => zip.outputStream.destroy(error));
  zip.end();
  await write;
}

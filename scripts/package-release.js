import { cp, mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { skillFiles } from '../src/app/project-skill.js';

const version = '0.1.0';
const commit = execFileSync('git', ['describe', '--always', '--dirty'], { encoding: 'utf8' }).trim();
const packageRoot = resolve('output/release', 'Archbook-' + version + '-' + commit);
const runtimeStage = resolve('output/release-staging', 'runtime');
await mkdir(runtimeStage, { recursive: true });
await mkdir(packageRoot, { recursive: true });
await cp('dist', join(packageRoot, 'app'), { recursive: true });
await cp('dist', join(runtimeStage, 'dist'), { recursive: true });
await cp('src', join(runtimeStage, 'src'), { recursive: true });
await cp('node_modules', join(runtimeStage, 'node_modules'), {
  recursive: true, filter: (path) => !path.split(/[\\/]/).some((part) => ['.vite', '.vite-temp', '.cache', '.bin'].includes(part)),
});
await writeFile(join(runtimeStage, 'package.json'), JSON.stringify({ type: 'module', version }));
await writeFile(join(runtimeStage, 'runtime.json'), JSON.stringify({ version, commit, entry: 'src/cli/run.js' }, null, 2));
await cp('scripts/launch-archbook.ps1', join(packageRoot, 'Launch Archbook.ps1'));
await cp('scripts/launch-archbook.cmd', join(packageRoot, 'Launch Archbook.cmd'));
await cp('docs/review-guide.md', join(packageRoot, 'Review Guide.md'));
const fixture = join(packageRoot, 'Canopy Study');
await cp('examples/review', fixture, { recursive: true });
for (const [path, value] of Object.entries(skillFiles)) {
  const target = join(fixture, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, value);
}
const notices = join(packageRoot, 'notices');
await mkdir(notices, { recursive: true });
for (const name of ['@classcad/smlibwasm', 'replicad', 'replicad-opencascadejs', 'rhino3dm', 'three', 'pdf-lib', 'esbuild-wasm', 'lucide']) {
  for (const entry of await readdir(join('node_modules', name))) {
    if (/^(license|notice|copying|ofl)/i.test(entry)) await cp(join('node_modules', name, entry), join(notices, name.replace(/[^\w.-]/g, '_') + '-' + entry));
  }
}
await cp('docs/dependencies.md', join(notices, 'Dependencies.md'));
await cp(notices, join(runtimeStage, 'notices'), { recursive: true });
const archive = join(packageRoot, 'Archbook Runtime.zip');
if (process.platform === 'win32') {
  execFileSync('tar.exe', ['-a', '-c', '-f', archive, '-C', runtimeStage, '.'], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-q', '-r', archive, '.'], { cwd: runtimeStage, stdio: 'inherit' });
}
console.log(JSON.stringify({ version, commit, packageRoot, archive }));

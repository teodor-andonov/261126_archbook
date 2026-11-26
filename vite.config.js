import { execFileSync } from 'node:child_process';
import { cp, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

const version = '0.1.0';
const fixture = resolve('examples/review');
async function inventory(root, prefix = '') {
  const result = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    if (['.archbook', 'outputs', '.git'].includes(entry.name)) continue;
    const path = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await inventory(root, path));
    else result.push(path);
  }
  return result;
}

function staticRelease() {
  return {
    name: 'archbook-static-release',
    configureServer(server) {
      server.middlewares.use('/sample', async (request, response, next) => {
        const path = new URL(request.url, 'http://localhost').pathname.slice(1);
        try {
          const files = await inventory(fixture);
          if (path === 'manifest.json') {
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify(files));
          } else if (files.includes(path)) response.end(await readFile(join(fixture, path)));
          else next();
        } catch (error) { next(error); }
      });
    },
    async writeBundle({ dir }) {
      const sample = join(dir, 'sample');
      const files = await inventory(fixture);
      await cp(fixture, sample, { recursive: true, filter: (path) => !path.split(/[\\/]/).some((part) => ['outputs', '.archbook'].includes(part)) });
      await writeFile(join(sample, 'manifest.json'), JSON.stringify(files));
      const assets = await inventory(dir);
      const cache = 'archbook-' + version + '-' + commit;
      const script =
        'const cache = ' + JSON.stringify(cache) + ';\n' +
        'const files = ' + JSON.stringify(['./', ...assets.map((file) => './' + file)]) + ';\n' +
        `self.addEventListener('install', (event) => event.waitUntil(caches.open(cache).then(store => store.addAll(files)).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('archbook-') && key !== cache).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(cache).then(store => store.match(event.request, { ignoreVary: true })).then(cached => cached || fetch(event.request)));
});
`;
      await writeFile(join(dir, 'sw.js'), script);
    },
  };
}

let commit = 'local';
try { commit = execFileSync('git', ['describe', '--always', '--dirty'], { encoding: 'utf8' }).trim(); } catch {}
export default defineConfig({
  base: './',
  define: { __ARCHBOOK_VERSION__: JSON.stringify(version), __ARCHBOOK_COMMIT__: JSON.stringify(commit) },
  build: {
    target: 'esnext',
    rollupOptions: { input: { index: resolve('index.html'), renderer: resolve('renderer.html') } },
  },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@classcad/smlibwasm', 'replicad-opencascadejs', 'rhino3dm'] },
  plugins: [staticRelease()],
});

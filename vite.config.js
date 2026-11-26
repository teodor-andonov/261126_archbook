import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { defineConfig } from 'vite';
import { writeNotices, writeRuntimeArchive } from './scripts/build-runtime.js';

const { version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));
const lock = JSON.parse(await readFile(new URL('./package-lock.json', import.meta.url), 'utf8')).packages;
const demoPath = 'demos/canopy-study';
const demo = resolve(demoPath);
const demoManifest = 'manifest.json';
const demoIgnores = new Set(['.archbook', 'outputs', '.git', 'node_modules', demoManifest]);

async function inventory(root, ignored = new Set(), prefix = '') {
  const result = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const path = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await inventory(root, ignored, path));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}

function staticRelease() {
  return {
    name: 'archbook-static-release',
    configureServer(server) {
      server.middlewares.use('/' + demoPath, async (request, response, next) => {
        const path = new URL(request.url, 'http://localhost').pathname.slice(1);
        try {
          const files = await inventory(demo, demoIgnores);
          if (path === demoManifest) {
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify(files));
          } else if (files.includes(path)) response.end(await readFile(join(demo, path)));
          else next();
        } catch (error) { next(error); }
      });
    },
    async writeBundle({ dir }) {
      const destination = join(dir, demoPath);
      const files = await inventory(demo, demoIgnores);
      for (const path of files) {
        const target = join(destination, path);
        await mkdir(dirname(target), { recursive: true });
        await cp(join(demo, path), target);
      }
      await writeFile(join(destination, demoManifest), JSON.stringify(files));
      await writeNotices(dir, lock);
      // Runtime downloads are created after the offline inventory.
      const assets = await inventory(dir);
      const script =
        'const cachePrefix = "archbook-" + self.registration.scope + "-";\n' +
        'const cache = cachePrefix + ' + JSON.stringify(version + '-' + commit) + ';\n' +
        'const files = ' + JSON.stringify(['./', ...assets.map((file) => './' + file)]) + ';\n' +
        `self.addEventListener('install', (event) => event.waitUntil(caches.open(cache).then(store => store.addAll(files)).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cache).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(cache).then(store => store.match(event.request, { ignoreVary: true })).then(cached => cached || fetch(event.request)));
});
`;
      await writeFile(join(dir, 'sw.js'), script);
      await writeRuntimeArchive(dir, { version, commit, lock });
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

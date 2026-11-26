import { createServer } from 'node:http';
import { readFile, access } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { byId } from '../tools/project/project.js';

const dist = fileURLToPath(new URL('../../dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };

async function createRenderServer() {
  await access(resolve(dist, 'renderer.html'));
  const root = resolve(dist);
  const server = createServer(async (request, response) => {
    try {
      const path = resolve(root, '.' + new URL(request.url, 'http://localhost').pathname);
      if (!path.startsWith(root + sep)) { response.writeHead(404).end(); return; }
      const data = await readFile(path);
      response.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
      response.end(data);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', done);
  });
  return server;
}

export async function chromiumLaunchOptions() {
  let executablePath = process.env.ARCHBOOK_CHROMIUM;
  if (!executablePath && process.platform === 'win32') {
    for (const candidate of [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ]) {
      try { await access(candidate); executablePath = candidate; break; } catch {}
    }
  }
  return { executablePath, args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] };
}

export async function renderIndependent(project, runtime, type, descriptor, options) {
  const views = type === 'view' ? [descriptor] : descriptor.elements.filter(({ type }) => type === 'view')
    .map(({ viewId }) => byId(project, 'view', viewId).descriptor);
  const modelIds = new Set(views.flatMap(({ models }) => models));
  const states = [];
  for (const id of modelIds) {
    if (!await runtime.fresh(id)) throw new Error('Explicitly rebuild model ' + id + ' in this batch before export.');
    const records = runtime.states.get(id).records.map(({ parts, ...record }) => ({
      ...record, parts: parts.map((part) => Object.fromEntries(Object.entries(part).map(([key, value]) => [key, Array.from(value)]))),
    }));
    states.push([id, { records }]);
  }
  const assets = {};
  if (type === 'page') {
    for (const { type, path } of descriptor.elements) {
      if (type === 'image') assets[path] = Array.from(await project.files.readBytes(path));
    }
  }
  const server = await createRenderServer();
  let browser;
  try {
    browser = await chromium.launch(await chromiumLaunchOptions());
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port + '/renderer.html');
    await page.waitForFunction(() => Boolean(window.archbookRender));
    const bytes = await page.evaluate((input) => window.archbookRender(input), {
      type, descriptor, resources: project.resources, models: project.models, project: project.project, states, assets, ...options,
    });
    return Uint8Array.from(bytes);
  } finally {
    try { await browser?.close(); }
    finally { await new Promise((done) => server.close(done)); }
  }
}

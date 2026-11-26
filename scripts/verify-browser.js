import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { chromiumLaunchOptions } from '../src/cli/render.js';
import { rhinoModule } from '../src/tools/model/engines.js';

const artifact = 'output/playwright';
await mkdir(artifact, { recursive: true });
const browser = await chromium.launch(await chromiumLaunchOptions());
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.nativeFolderPickerAvailable = typeof window.showDirectoryPicker === 'function';
    window.showDirectoryPicker = async () => navigator.storage.getDirectory();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:4387/');
  assert.equal(await page.evaluate(() => window.nativeFolderPickerAvailable), true);
  const popup = page.locator('#popup');
  const status = page.locator('#status');
  async function command(name) {
    await page.locator('#show-commands').click();
    await popup.getByRole('button', { name, exact: true }).first().click();
  }
  async function waitStatus(pattern) {
    try {
      await page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#status').textContent ?? ''), pattern.source, { timeout: 18000 });
    } catch (error) {
      throw new Error('Expected status ' + pattern + ', received: ' + await status.textContent(), { cause: error });
    }
  }
  async function verifySkill(directory = null) {
    const files = await page.evaluate(async (directory) => {
      const root = await navigator.storage.getDirectory();
      const project = directory ? await root.getDirectoryHandle(directory) : root;
      const agents = await project.getDirectoryHandle('.agents');
      const skills = await agents.getDirectoryHandle('skills');
      const archbook = await skills.getDirectoryHandle('archbook');
      async function read(folder, name) {
        return (await (await folder.getFileHandle(name)).getFile()).text();
      }
      return { guidance: await read(project, 'AGENTS.md'), skill: await read(archbook, 'SKILL.md') };
    }, directory);
    assert.match(files.guidance, /\.agents\/skills\/archbook\/SKILL\.md/);
    const url = files.skill.match(/\]\((https?:\/\/[^)]+\/downloads\/archbook-runtime-[^/)]+\.zip)\)/)?.[1];
    assert(url, 'Expected a versioned runtime download URL');
    assert.equal(new URL(url).origin, new URL(page.url()).origin);
    assert((await page.request.head(url)).ok(), 'Runtime download is available');
    return url;
  }
  await command('Popup Inspector');
  assert.equal(await popup.getByRole('heading').textContent(), 'Inspector');
  await page.keyboard.press('Escape');
  await command('Copy sample project to an empty folder');
  await waitStatus(/Opened Canopy Study/);
  const runtimeUrl = await verifySkill();
  await page.locator('#show-editor').click();
  const editor = page.locator('[data-panel=editor]');
  await editor.getByRole('button', { name: 'Open file', exact: true }).waitFor();
  const file = page.locator('[data-panel=project] [title="models/canopy/main.js"]');
  await file.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move or rename' }).waitFor();
  assert.equal(await page.locator('[data-panel=project] .toolbar').count(), 1);
  await page.keyboard.press('Escape');
  await file.dblclick();
  await editor.locator('.cm-content').waitFor();
  assert.match(await editor.locator('.cm-content').textContent(), /export function build/);
  await command('Open Model Controls');
  const model = page.locator('[data-panel=model]');
  for (const [id, count] of [['canopy', 4], ['frame', 2]]) {
    await model.getByLabel('Active model').selectOption(id);
    await model.getByRole('button', { name: 'With dependencies' }).click();
    if (id === 'canopy') await page.getByRole('button', { name: 'Run trusted project code' }).click();
    await waitStatus(new RegExp(id + '.*' + count + ' objects'));
    for (const [label, extension] of [['STEP', 'step'], ['3DM', '3dm']]) {
      await model.getByRole('button', { name: 'Export model' }).click();
      await page.getByRole('menuitem', { name: 'Export ' + label }).click();
      await waitStatus(new RegExp('Wrote outputs/' + id + '\\.' + extension));
    }
  }
  await command('Open Object Explorer');
  await page.locator('[data-panel=objects]').getByRole('button', { name: 'Support 2', exact: true }).click();
  await command('Popup Inspector');
  const inspector = popup.locator('[data-panel=inspector]');
  await inspector.getByLabel('Finish').selectOption('anodised');
  await inspector.getByRole('button', { name: 'Assign', exact: true }).click();
  await waitStatus(/Saved assignments/);
  await page.keyboard.press('Escape');
  await command('Open Model Controls');
  await model.getByLabel('Active model').selectOption('canopy');
  await model.getByRole('button', { name: 'Rebuild', exact: true }).click();
  await waitStatus(/canopy.*4 objects/);
  await command('Activate a saved view');
  await page.locator('.form-dialog select').selectOption('overview');
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  await page.screenshot({ path: artifact + '/workspace.png' });
  await command('Open saved page');
  await page.locator('.form-dialog select').selectOption('study');
  await page.locator('.form-dialog').getByRole('button', { name: 'Open', exact: true }).click();
  const pagePanel = page.locator('[data-panel=page]');
  const sheet = pagePanel.locator('canvas');
  const pageInspector = page.locator('[data-panel=inspector]');
  await pageInspector.getByRole('heading', { name: 'Page', exact: true }).waitFor();
  assert.equal(await pageInspector.getByLabel('Name', { exact: true }).inputValue(), 'Canopy Study');
  assert.equal(await pagePanel.getByLabel('Name', { exact: true }).count(), 0);
  const bounds = await sheet.boundingBox();
  const titlePoint = { x: bounds.width * 20 / 297, y: bounds.height * 16 / 210 };
  await sheet.click({ position: titlePoint });
  assert.equal(await pageInspector.getByLabel('Text', { exact: true }).inputValue(), 'Canopy study');
  await sheet.click({ button: 'right', position: titlePoint });
  await page.getByRole('menuitem', { name: 'Bring forward' }).waitFor();
  await page.keyboard.press('Escape');
  const title = pageInspector.getByLabel('Text', { exact: true });
  await title.fill('Canopy study / review');
  await title.press('Tab');
  await pagePanel.getByRole('button', { name: 'Save page', exact: true }).click();
  await waitStatus(/Saved Canopy Study/);
  await page.locator('[data-panel=project] [title="media/pages/study.page.json"]').click();
  await pageInspector.getByRole('heading', { name: 'Page', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Object Explorer', exact: true }).click();
  await page.locator('[data-panel=objects]').getByRole('button', { name: 'Support 2', exact: true }).click();
  await pageInspector.getByRole('heading', { name: 'Support 2', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Page Editor', exact: true }).click();
  await pageInspector.getByRole('heading', { name: 'Page', exact: true }).waitFor();
  for (const format of ['png', 'pdf']) {
    await pagePanel.getByRole('button', { name: 'Export page', exact: true }).click();
    await page.getByRole('menuitem', { name: format.toUpperCase(), exact: true }).click();
    await waitStatus(new RegExp('Wrote outputs/study\\.' + format));
  }
  await page.screenshot({ path: artifact + '/page-editor.png' });
  await page.getByRole('tab', { name: 'Object Explorer', exact: true }).hover();
  await page.getByRole('button', { name: 'Close Object Explorer', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Object Explorer', exact: true }).count(), 0);
  for (const file of ['canopy.3dm', 'frame.3dm', 'canopy.objects.json', 'frame.objects.json', 'study.png', 'study.pdf']) {
    const bytes = new Uint8Array(await page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory();
      const outputs = await root.getDirectoryHandle('outputs');
      const file = await (await outputs.getFileHandle(name)).getFile();
      return Array.from(new Uint8Array(await file.arrayBuffer()));
    }, file));
    if (file.endsWith('.3dm')) {
      const rhino = await rhinoModule();
      const document = rhino.File3dm.fromByteArray(bytes);
      assert(document);
      for (const object of document.objects) {
        assert(object.geometry.isValid);
        assert(object.attributes.getUserString('archbook.objectId'));
      }
      if (file === 'canopy.3dm') {
        const object = [...document.objects].find((item) => item.attributes.getUserString('archbook.objectId') === 'canopy');
        assert.equal(object.geometry.loops.count, 2);
        assert.equal(object.geometry.faces.count, 1);
      }
      document.delete();
    }
    assert(bytes.length > 100);
    await writeFile(artifact + '/' + file, bytes);
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  assert.equal(await page.evaluate(async (url) => Boolean(await caches.match(url)), runtimeUrl), false);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#show-commands').waitFor();
  await context.setOffline(false);
  await page.evaluate(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle('empty-project', { create: true });
    };
  });
  await command('Create project folder');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await waitStatus(/Opened empty-project/);
  assert.equal(await verifySkill('empty-project'), runtimeUrl);
  console.log('Browser CAD, exports, offline shell and project skill verified using Chromium filesystem handles.');
} finally {
  await browser.close();
}

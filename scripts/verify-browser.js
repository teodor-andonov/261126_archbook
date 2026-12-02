import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';
import { chromiumLaunchOptions } from './support/browser-launch.js';
import { rhinoModule } from '../src/tools/model/engines.js';

const artifact = 'output/playwright';
await mkdir(artifact, { recursive: true });
const browser = await chromium.launch(await chromiumLaunchOptions());
const started = performance.now();
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.nativeFolderPickerAvailable = typeof window.showDirectoryPicker === 'function';
    window.showDirectoryPicker = async () => navigator.storage.getDirectory();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('THREE.')) errors.push(message.text());
  });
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
  async function verifyToolbar(panel, editable = false) {
    const toolbar = page.locator('[data-panel=' + panel + '] > .toolbar:first-child');
    await toolbar.waitFor();
    if (editable) assert.equal(await toolbar.locator('button').first().getAttribute('aria-label'), 'Save');
  }
  async function projectFile(path, overwrite) {
    return page.evaluate(async ({ path, overwrite }) => {
      let folder = await navigator.storage.getDirectory();
      const parts = path.split('/');
      const name = parts.pop();
      for (const part of parts) folder = await folder.getDirectoryHandle(part);
      const handle = await folder.getFileHandle(name);
      if (overwrite !== undefined) {
        const stream = await handle.createWritable();
        await stream.write(overwrite);
        await stream.close();
      }
      return (await handle.getFile()).text();
    }, { path, overwrite });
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
      return { guidance: await read(project, 'AGENTS.md'), skill: await read(archbook, 'SKILL.md'),
        requests: await read(await archbook.getDirectoryHandle('references'), 'requests.md') };
    }, directory);
    assert.match(files.guidance, /\.agents\/skills\/archbook\/SKILL\.md/);
    assert.match(files.skill, /model\.buildAll/);
    assert.match(files.requests, /\.agents\/requests\//);
    assert.match(files.requests, /\.agents\/results\//);
  }
  async function submit(operations, id = crypto.randomUUID()) {
    await page.evaluate(async ({ operations, id }) => {
      const root = await navigator.storage.getDirectory();
      const archbook = await root.getDirectoryHandle('.agents', { create: true });
      const requests = await archbook.getDirectoryHandle('requests', { create: true });
      const file = await requests.getFileHandle(id + '.json', { create: true });
      const stream = await file.createWritable();
      await stream.write(JSON.stringify({ schemaVersion: 1, operations }));
      await stream.close();
    }, { operations, id });
    return id;
  }
  async function requestResult(id) {
    const path = '.agents/results/' + id + '.json';
    const deadline = performance.now() + 30000;
    while (performance.now() < deadline) {
      const result = await projectFile(path).then(JSON.parse, () => null).catch((error) => {
        if (!(error instanceof SyntaxError)) throw error;
        return null;
      });
      if (result && result.status !== 'running') return result;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new Error('Timed out waiting for ' + path + '. Status: ' + await status.textContent());
  }
  await page.locator('#show-commands').click();
  assert.equal(await popup.getByRole('heading').textContent(), 'Commands');
  assert.equal(await popup.getByRole('button', { name: 'Popup Inspector', exact: true }).count(), 0);
  assert.equal(await popup.locator('.command-entry:not(:has(svg))').count(), 0);
  await page.screenshot({ path: artifact + '/commands-popup.png' });
  await page.mouse.click(12, 125);
  assert.equal(await popup.isVisible(), false);
  const group = page.getByRole('region', { name: 'Panel group' }).filter({ has: page.getByRole('tab', { name: 'Model Editor', exact: true }) });
  const groupMenu = group.getByRole('button', { name: 'Panel group actions' });
  await groupMenu.click();
  await page.getByRole('menuitem', { name: 'Maximise', exact: true }).click();
  await groupMenu.click();
  await page.getByRole('menuitem', { name: 'Restore', exact: true }).click();
  await groupMenu.click();
  await page.screenshot({ path: artifact + '/panel-group-menu.png' });
  await page.getByRole('menuitem', { name: 'Open Panel', exact: true }).click();
  assert.equal(await popup.getByRole('heading').textContent(), 'Open Panel');
  await popup.getByRole('button', { name: 'Open Parametric Models', exact: true }).click();
  const parametricTab = group.getByRole('tab', { name: 'Parametric Models', exact: true });
  const modelTab = group.getByRole('tab', { name: 'Model Editor', exact: true });
  await parametricTab.dragTo(modelTab, { targetPosition: { x: 3, y: 13 } });
  assert.deepEqual(await group.getByRole('tab').allTextContents(), ['Parametric Models', 'Model Editor']);
  await parametricTab.press('Alt+ArrowRight');
  assert.deepEqual(await group.getByRole('tab').allTextContents(), ['Model Editor', 'Parametric Models']);
  await parametricTab.press('Alt+ArrowLeft');
  await command('Open Inspector');
  assert.equal(await page.getByRole('tab', { name: 'Inspector', exact: true }).count(), 1);
  await command('Use dark theme');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.deepEqual(await page.evaluate(() => {
    const canvas = document.createElement('canvas').getContext('2d');
    canvas.fillStyle = getComputedStyle(document.body).backgroundColor;
    canvas.fillRect(0, 0, 1, 1);
    return [...canvas.getImageData(0, 0, 1, 1).data];
  }), [38, 38, 38, 255]);
  await page.screenshot({ path: artifact + '/workspace-dark.png' });
  await command('Use light theme');
  await command('Copy sample project to an empty folder');
  await waitStatus(/Opened Canopy Study/);
  await verifySkill();
  const { defaultViewId } = JSON.parse(await projectFile('project.json'));
  const workingPath = 'media/views/working/working.view.json';
  const working = JSON.parse(await projectFile(workingPath));
  assert.equal(defaultViewId, working.id);
  assert.equal(working.models, 'all');
  const editor = page.locator('[data-panel=editor]');
  const projectExplorer = page.locator('[data-panel=project]');
  await projectExplorer.locator('[title="models"][aria-expanded="false"]').click();
  await projectExplorer.getByRole('button', { name: 'Expand canopy', exact: true }).click();
  await projectExplorer.locator('[title="models/canopy/source"][aria-expanded="false"]').click();
  const file = projectExplorer.locator('[title="models/canopy/source/main.js"]');
  await file.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move or rename' }).waitFor();
  assert.equal(await page.locator('[data-panel=project] .toolbar').count(), 1);
  await page.keyboard.press('Escape');
  await file.dblclick();
  await editor.locator('.cm-content').waitFor();
  await verifyToolbar('editor', true);
  assert.match(await editor.locator('.cm-content').textContent(), /export function build/);
  const sourcePath = 'models/canopy/source/main.js';
  await editor.locator('.cm-content').press('Control+End');
  await page.keyboard.insertText('\n// explicit save review\n');
  await editor.getByText(/Unsaved/).waitFor();
  assert.doesNotMatch(await projectFile(sourcePath), /explicit save review/);
  await editor.locator('.cm-content').press('Control+s');
  await waitStatus(/Saved models\/canopy\/main.js/);
  assert.match(await projectFile(sourcePath), /explicit save review/);
  await page.screenshot({ path: artifact + '/text-editor-light.png' });
  await command('Use dark theme');
  await page.screenshot({ path: artifact + '/text-editor-dark.png' });
  await command('Use light theme');
  const baseline = await projectFile(sourcePath);
  await projectFile(sourcePath, baseline + '\n// automatic disk refresh\n');
  await editor.locator('.cm-content').getByText('// automatic disk refresh', { exact: true }).waitFor();
  // Change the disk version between editing and Save.
  await editor.locator('.cm-content').press('Control+End');
  await page.keyboard.insertText('\n// retained draft\n');
  await projectFile(sourcePath, baseline + '\n// external review\n');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await waitStatus(/changed on disk/);
  assert.match(await editor.locator('.cm-content').textContent(), /retained draft/);
  assert.match(await projectFile(sourcePath), /external review/);
  await editor.getByRole('button', { name: 'Reload source file' }).click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await editor.locator('.cm-content').getByText('// external review', { exact: true }).waitFor();
  const parameterPath = 'models/frame/parameters.json';
  const originalParameters = await projectFile(parameterPath);
  await editor.getByRole('button', { name: 'Open file', exact: true }).click();
  await page.locator('.form-dialog select').selectOption(parameterPath);
  await page.locator('.form-dialog').getByRole('button', { name: 'Open', exact: true }).click();
  await editor.locator('.panel-status').filter({ hasText: parameterPath }).waitFor();
  assert.equal(await editor.locator('.cm-editor').count(), 1);
  await editor.locator('.cm-content').press('Control+End');
  await page.keyboard.insertText('!');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await waitStatus(/Unexpected non-whitespace|Unexpected token/);
  assert.equal(await projectFile(parameterPath), originalParameters);
  await editor.getByRole('button', { name: 'Reload source file' }).click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await command('Open Parametric Models');
  const model = page.locator('[data-panel=model]');
  await verifyToolbar('model', true);
  for (const [id, count] of [['canopy', 4], ['frame', 2]]) {
    await model.getByLabel('Active model').selectOption(id);
    await model.getByRole('button', { name: 'Rebuild', exact: true }).click();
    await waitStatus(new RegExp(id + '.*' + count + ' objects'));
    for (const [label, extension] of [['STEP', 'step'], ['3DM', '3dm']]) {
      await model.getByRole('button', { name: 'Export model' }).click();
      await page.getByRole('menuitem', { name: 'Export ' + label }).click();
      await waitStatus(new RegExp('Wrote models/' + id + '/' + id + '\\.' + extension));
    }
  }
  await model.getByRole('button', { name: 'Build All' }).click();
  await waitStatus(/Built 4 model packages/);
  await model.getByLabel('Active model').selectOption('canopy');
  const depth = model.getByLabel('Support depth / mm');
  await depth.fill('34');
  await depth.press('Tab');
  const depthPath = 'models/canopy/parameters.json';
  assert.notEqual(JSON.parse(await projectFile(depthPath)).depth, 34);
  await model.getByRole('button', { name: 'Rebuild', exact: true }).click();
  await waitStatus(/canopy.*4 objects/);
  assert.notEqual(JSON.parse(await projectFile(depthPath)).depth, 34);
  await model.getByRole('button', { name: 'Save', exact: true }).click();
  await waitStatus(/Saved parameters for canopy/);
  assert.equal(JSON.parse(await projectFile('models/canopy/parameters.json')).depth, 34);
  await page.getByRole('tab', { name: 'Project Explorer', exact: true }).click();
  await command('Open Object Explorer');
  await verifyToolbar('objects');
  await page.locator('[data-panel=objects]').getByRole('button', { name: 'Support 2', exact: true }).click();
  await command('Open Inspector');
  const inspector = page.locator('[data-panel=inspector]');
  await verifyToolbar('inspector', true);
  await inspector.getByLabel('Finish').selectOption('anodised');
  await inspector.getByRole('button', { name: 'Save', exact: true }).click();
  await waitStatus(/Saved assignments/);
  await command('Open Parametric Models');
  await model.getByRole('button', { name: 'Build All' }).click();
  await waitStatus(/Built 4 model packages/);
  await command('Open Model Editor');
  const viewer = page.locator('[data-panel=viewer]');
  await verifyToolbar('viewer');
  await inspector.getByRole('heading', { name: 'Support 2', exact: true }).waitFor();
  const modelCanvas = viewer.locator('.model-canvas > canvas').first();
  const imageHash = async (canvas) => createHash('sha256').update(await canvas.evaluate((element) => element.toDataURL())).digest('hex');
  const modelImage = () => imageHash(modelCanvas);
  const objects = page.locator('[data-panel=objects]');
  const objectsTab = page.getByRole('tab', { name: 'Object Explorer', exact: true });
  const support = objects.getByRole('button', { name: 'Support 2', exact: true });
  const canopy = objects.getByRole('button', { name: 'Trimmed canopy', exact: true });
  const edgeRail = objects.getByRole('button', { name: 'Edge rail 1', exact: true });
  await command('Clear selection');
  await inspector.getByRole('heading', { name: 'View', exact: true }).waitFor();
  const unselected = await modelImage();
  await objectsTab.click();
  await canopy.click();
  await inspector.getByRole('heading', { name: 'Trimmed canopy', exact: true }).waitFor();
  const selectedCanopy = await modelImage();
  assert.notEqual(selectedCanopy, unselected);
  await edgeRail.click({ modifiers: ['Shift'] });
  assert.equal(await objects.locator('.tree-entry.selected').count(), 2);
  const selectedBoth = await modelImage();
  assert.notEqual(selectedBoth, selectedCanopy);
  await viewer.screenshot({ path: artifact + '/object-selection-light.png' });
  const lightModelImage = await modelCanvas.evaluate((canvas) => canvas.toDataURL());
  await page.emulateMedia({ colorScheme: 'light' });
  await command('Use system theme');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(({ canvas, snapshot }) => canvas.toDataURL() !== snapshot, {
    canvas: await modelCanvas.elementHandle(), snapshot: lightModelImage,
  });
  await viewer.screenshot({ path: artifact + '/object-selection-dark.png' });
  await command('Use light theme');
  assert.equal(await modelImage(), selectedBoth);
  await edgeRail.click({ modifiers: ['Shift'] });
  assert.equal(await modelImage(), selectedCanopy);
  await support.click();
  await modelTab.click();
  await command('Clear selection');
  assert.equal(await modelImage(), unselected);
  assert.equal(await viewer.getByLabel('Saved view').inputValue(), defaultViewId);
  const opacity = inspector.getByLabel('Background opacity');
  assert.equal(await opacity.inputValue(), String(working.style.backgroundOpacity ?? 1));
  const readBackground = (canvas) => {
    const gl = canvas.getContext('webgl2');
    const pixel = new Uint8Array(4);
    gl.readPixels(2, 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return [...pixel];
  };
  const background = () => modelCanvas.evaluate(readBackground);
  const backgroundAlpha = async () => (await background())[3];
  assert(Math.abs(await backgroundAlpha() - (working.style.backgroundOpacity ?? 1) * 255) <= 1);
  for (const value of [0, 0.5, 1]) {
    await command('Use light theme');
    const before = JSON.parse(await projectFile(workingPath)).style.backgroundOpacity ?? 1;
    if (value !== before) {
      await opacity.fill(String(value));
      await opacity.press('Tab');
      assert.equal(JSON.parse(await projectFile(workingPath)).style.backgroundOpacity ?? 1, before);
      assert(Math.abs(await backgroundAlpha() - before * 255) <= 1);
      await inspector.getByRole('button', { name: 'Save', exact: true }).click();
      await waitStatus(/Saved working/);
      await page.waitForFunction(({ canvas, value }) => {
        const gl = canvas.getContext('webgl2');
        const pixel = new Uint8Array(4);
        gl.readPixels(2, 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return Math.abs(pixel[3] - value * 255) <= 1;
      }, { canvas: await modelCanvas.elementHandle(), value });
      assert.equal(JSON.parse(await projectFile(workingPath)).style.backgroundOpacity, value);
    }
    const backgroundBeforeSelection = await background();
    await objectsTab.click();
    await support.click();
    assert.deepEqual(await background(), backgroundBeforeSelection);
    await modelTab.click();
    await command('Clear selection');
    await page.screenshot({ path: artifact + '/working-view-light-' + value + '.png' });
    await command('Use dark theme');
    await page.screenshot({ path: artifact + '/working-view-dark-' + value + '.png' });
  }
  await command('Use light theme');
  await opacity.fill('0.5');
  await opacity.press('Tab');
  await inspector.getByRole('button', { name: 'Save', exact: true }).click();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved working/);
  await opacity.fill('0.1');
  await opacity.press('Tab');
  await inspector.locator('.save-status').filter({ hasText: 'Unsaved' }).waitFor();
  await command('Activate a saved view');
  await page.locator('.form-dialog select').selectOption('overview');
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  await page.screenshot({ path: artifact + '/workspace.png' });
  await command('Open saved view');
  await page.locator('.form-dialog select').selectOption('overview');
  await page.locator('.form-dialog').getByRole('button', { name: 'Open', exact: true }).click();
  const viewPanel = page.locator('[data-panel=view]');
  await verifyToolbar('view', true);
  const viewCanvas = viewPanel.getByLabel('View canvas');
  await inspector.getByRole('heading', { name: 'View', exact: true }).waitFor();
  assert.equal(await viewPanel.getByLabel('Projection').count(), 0);
  const viewPath = 'media/views/overview/overview.view.json';
  const originalView = JSON.parse(await projectFile(viewPath));
  const viewBounds = await viewCanvas.boundingBox();
  await viewCanvas.hover({ position: { x: viewBounds.width / 2, y: viewBounds.height / 2 } });
  await page.mouse.wheel(0, -160);
  await viewPanel.getByRole('button', { name: 'Save', exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await projectFile(viewPath)).camera, originalView.camera);
  await viewPanel.getByRole('button', { name: 'Save', exact: true }).click();
  await waitStatus(/Saved overview/);
  assert.notDeepEqual(JSON.parse(await projectFile(viewPath)).camera, originalView.camera);
  const annotationCanvas = viewPanel.locator('.viewer-overlay');
  const annotationImage = () => imageHash(annotationCanvas);
  const annotationPixel = (x, y) => annotationCanvas.evaluate((canvas, { x, y }) =>
    [...canvas.getContext('2d').getImageData(x, y, 1, 1).data], { x, y });
  const anchor = await annotationCanvas.evaluate((canvas) => {
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    const green = (i) => data[i] === 36 && data[i + 1] === 55 && data[i + 2] === 46 && data[i + 3] === 255;
    for (let i = width * 4; i < data.length - width * 4; i += 4) {
      if (green(i) && green(i - 4) && green(i + 4) && green(i - width * 4) && green(i + width * 4)) {
        return { x: i / 4 % width, y: Math.floor(i / 4 / width) };
      }
    }
  });
  assert(anchor, 'Expected the existing object-linked annotation dot');
  const originalMarks = await annotationImage();
  await viewCanvas.click({ position: anchor });
  assert.equal(await inspector.getByLabel('Text', { exact: true }).inputValue(), 'Support 2');
  assert.notEqual(await annotationImage(), originalMarks);
  for (const [index, type] of ['Label', 'Point', 'Line', 'Arrow'].entries()) {
    await viewPanel.getByRole('button', { name: type, exact: true }).click();
    const point = { x: 42 + index * 42, y: 90 + index * 46 };
    await viewCanvas.click({ position: point });
    if (index > 1) await viewCanvas.click({ position: { x: point.x + 66, y: point.y + (type === 'Arrow' ? -40 : 0) } });
    await inspector.getByRole('heading', { name: type, exact: true }).waitFor();
    if (type === 'Label') {
      const label = inspector.getByLabel('Text', { exact: true });
      await label.fill('Review label');
      await label.press('Tab');
    }
    const selectedMark = await annotationImage();
    const corner = type === 'Arrow' && await annotationPixel(point.x - 5, point.y - 45);
    await viewCanvas.click({ position: { x: viewBounds.width - 24, y: 40 } });
    await inspector.getByRole('heading', { name: 'View', exact: true }).waitFor();
    const clearedMark = await annotationImage();
    assert.notEqual(clearedMark, selectedMark, type + ' should have a selection highlight');
    if (corner) assert.deepEqual(await annotationPixel(point.x - 5, point.y - 45), corner);
    await viewCanvas.click({ position: point });
    await inspector.getByRole('heading', { name: type, exact: true }).waitFor();
    assert.notEqual(await annotationImage(), clearedMark, type + ' should highlight again when selected');
  }
  await viewPanel.screenshot({ path: artifact + '/annotation-selection-light.png' });
  const lightArrow = await annotationImage();
  await command('Use dark theme');
  assert.notEqual(await annotationImage(), lightArrow);
  await viewPanel.screenshot({ path: artifact + '/annotation-selection-dark.png' });
  await command('Use light theme');
  assert.equal(await annotationImage(), lightArrow);
  await viewPanel.getByRole('button', { name: 'Line', exact: true }).click();
  await viewCanvas.click({ position: { x: 250, y: 50 } });
  await page.keyboard.press('Escape');
  assert.equal(await viewPanel.getByRole('button', { name: 'Select annotation' }).getAttribute('aria-pressed'), 'true');
  await command('Refresh project from disk');
  await inspector.getByRole('heading', { name: 'Arrow', exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await projectFile(viewPath)).annotations, originalView.annotations);
  await inspector.getByRole('button', { name: 'Save', exact: true }).click();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved overview/);
  const annotations = JSON.parse(await projectFile(viewPath)).annotations;
  assert.equal(annotations.length, originalView.annotations.length + 4);
  assert.deepEqual(annotations.slice(0, 2), originalView.annotations);
  assert.equal(annotations.find(({ id, type }) => id && type === 'label').text, 'Review label');
  await page.screenshot({ path: artifact + '/view-editor.png' });
  await viewPanel.getByRole('button', { name: 'Export PNG' }).click();
  await page.locator('.form-dialog').getByLabel('Width in pixels').fill('1000');
  await page.locator('.form-dialog').getByLabel('Height in pixels').fill('800');
  await page.locator('.form-dialog').getByRole('button', { name: 'Export', exact: true }).click();
  await waitStatus(/Wrote media\/views\/overview\/overview\.png/);
  const exportedView = () => page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const views = await (await root.getDirectoryHandle('media')).getDirectoryHandle('views');
    const folder = await views.getDirectoryHandle('overview');
    const file = await (await folder.getFileHandle('overview.png')).getFile();
    return new Uint8Array(await file.arrayBuffer()).toBase64();
  });
  const selectedExport = await exportedView();
  await viewCanvas.click({ position: { x: viewBounds.width - 24, y: 40 } });
  await inspector.getByRole('heading', { name: 'View', exact: true }).waitFor();
  const clearedExport = await requestResult(await submit([
    { command: 'view.export', viewId: 'overview', width: 1000, height: 800 },
  ]));
  assert.equal(clearedExport.status, 'succeeded');
  assert.equal(await exportedView() === selectedExport, true, 'Selection must not affect exported PNGs');
  const alphaResult = await requestResult(await submit([
    { command: 'view.export', viewId: defaultViewId, width: 640, height: 480 },
  ]));
  assert.equal(alphaResult.status, 'succeeded', JSON.stringify(alphaResult));
  const alpha = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const views = await (await root.getDirectoryHandle('media')).getDirectoryHandle('views');
    const folder = await views.getDirectoryHandle('working');
    const file = await (await folder.getFileHandle('working.png')).getFile();
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, 1, 1).data[3];
  });
  assert(Math.abs(alpha - 128) <= 1);
  await command('Open saved page');
  await page.locator('.form-dialog select').selectOption('study');
  await page.locator('.form-dialog').getByRole('button', { name: 'Open', exact: true }).click();
  const pagePanel = page.locator('[data-panel=page]');
  await verifyToolbar('page', true);
  const sheet = pagePanel.locator('canvas');
  const pageInspector = page.locator('[data-panel=inspector]');
  await pageInspector.getByRole('heading', { name: 'Page', exact: true }).waitFor();
  assert.equal(await pageInspector.getByLabel('Name', { exact: true }).inputValue(), 'study');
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
  assert.equal(JSON.parse(await projectFile('media/pages/study/study.page.json')).elements[0].text, 'Canopy study');
  await pagePanel.getByRole('button', { name: 'Save', exact: true }).click();
  await waitStatus(/Saved study/);
  assert.equal(JSON.parse(await projectFile('media/pages/study/study.page.json')).elements[0].text, 'Canopy study / review');
  await page.mouse.move(bounds.x + titlePoint.x, bounds.y + titlePoint.y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + titlePoint.x + 12, bounds.y + titlePoint.y + 10, { steps: 4 });
  await page.mouse.up();
  await command('Refresh project from disk');
  assert.equal(JSON.parse(await projectFile('media/pages/study/study.page.json')).elements[0].x, 12);
  await pagePanel.getByRole('button', { name: 'Save', exact: true }).click();
  await pagePanel.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved study/);
  assert(JSON.parse(await projectFile('media/pages/study/study.page.json')).elements[0].x > 12);
  await page.getByRole('tab', { name: 'Project Explorer', exact: true }).click();
  await verifyToolbar('project');
  await page.locator('[data-panel=project] [title="media/pages/study/study.page.json"]').click();
  await pageInspector.getByRole('heading', { name: 'Page', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Object Explorer', exact: true }).click();
  await page.locator('[data-panel=objects]').getByRole('button', { name: 'Support 2', exact: true }).click();
  await pageInspector.getByRole('heading', { name: 'Support 2', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Page Editor', exact: true }).click();
  await pageInspector.getByRole('heading', { name: 'Page', exact: true }).waitFor();
  for (const format of ['png', 'pdf']) {
    await pagePanel.getByRole('button', { name: 'Export page', exact: true }).click();
    await page.getByRole('menuitem', { name: format.toUpperCase(), exact: true }).click();
    await waitStatus(new RegExp('Wrote media/pages/study/study\\.' + format));
  }
  await page.screenshot({ path: artifact + '/page-editor.png' });
  await page.getByRole('tab', { name: 'Object Explorer', exact: true }).hover();
  await page.getByRole('button', { name: 'Close Object Explorer', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Object Explorer', exact: true }).count(), 0);
  for (const file of ['canopy.3dm', 'frame.3dm', 'canopy.objects.json', 'frame.objects.json', 'overview.png', 'study.png', 'study.pdf']) {
    const bytes = new Uint8Array(await page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory();
      const stem = name.split('.')[0];
      const path = stem === 'overview' ? ['media', 'views', stem] : stem === 'study' ? ['media', 'pages', stem] : ['models', stem, 'output'];
      let folder = root;
      for (const directory of path) folder = await folder.getDirectoryHandle(directory);
      const file = await (await folder.getFileHandle(name)).getFile();
      return Array.from(new Uint8Array(await file.arrayBuffer()));
    }, file));
    if (file.endsWith('.3dm')) {
      const rhino = await rhinoModule();
      const document = rhino.File3dm.fromByteArray(bytes);
      assert(document);
      for (const object of document.objects) {
        assert(object.geometry.isValid);
        assert(object.attributes.getUserString('id'));
      }
      if (file === 'canopy.3dm') {
        const object = [...document.objects].find((item) => item.attributes.getUserString('id') === 'canopy');
        assert.equal(object.geometry.loops.count, 2);
        assert.equal(object.geometry.faces.count, 1);
      }
      document.delete();
    }
    assert(bytes.length > 100);
    await writeFile(artifact + '/' + file, bytes);
  }
  await command('Open Console');
  await verifyToolbar('console');
  await command('Close project');
  await page.getByRole('heading', { name: /Unsaved changes before closing.*working\.view\.json/ }).waitFor();
  await page.locator('.form-dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(JSON.parse(await projectFile(workingPath)).style.backgroundOpacity, 0.5);
  await command('Close project');
  await page.locator('.form-dialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#show-commands').waitFor();
  assert.deepEqual((await group.getByRole('tab').allTextContents()).slice(0, 2), ['Parametric Models', 'Model Editor']);
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  await command('Open project folder');
  await waitStatus(/Opened Canopy Study/);
  assert.match(await projectFile(sourcePath), /external review/);
  assert.equal(JSON.parse(await projectFile('media/pages/study/study.page.json')).elements[0].text, 'Canopy study / review');
  const stale = await requestResult(await submit([{ command: 'model.export', modelId: 'canopy', format: 'step' }]));
  assert.equal(stale.status, 'failed');
  assert.match(stale.error.message, /Rebuild/);
  const agent = await requestResult(await submit([
    { command: 'project.inspect' },
    { command: 'model.rebuild', modelId: 'canopy' },
    { command: 'model.inspect', modelId: 'canopy' },
    { command: 'model.export', modelId: 'canopy', format: 'step' },
    { command: 'model.export', modelId: 'canopy', format: '3dm' },
    { command: 'model.buildAll' },
    { command: 'view.export', viewId: 'overview', width: 640, height: 480 },
    { command: 'page.export', pageId: 'study', format: 'png' },
    { command: 'page.export', pageId: 'study', format: 'pdf' },
  ]));
  assert.equal(agent.status, 'succeeded', JSON.stringify(agent));
  assert.equal(agent.results[1].count, 4);
  assert.equal(agent.results[2].matching, 4);
  assert.deepEqual(agent.results[3].artifacts, ['models/canopy/output/canopy.step', 'models/canopy/output/canopy.objects.json']);
  const stepSidecar = JSON.parse(await projectFile('models/canopy/output/canopy.objects.json'));
  assert.equal(stepSidecar.schemaVersion, 2);
  assert.equal(stepSidecar.geometrySha256, createHash('sha256').update(await projectFile('models/canopy/output/canopy.step')).digest('hex'));
  assert(stepSidecar.objects.every(({ key, record }) => key && record.id));
  await page.screenshot({ path: artifact + '/agent-request-offline.png' });
  await context.setOffline(false);
  await command('Open Commands');
  await verifyToolbar('commands');
  await page.getByRole('tab', { name: 'Commands', exact: true }).waitFor();
  await page.locator('#show-commands').click();
  await popup.getByRole('heading', { name: 'Commands' }).waitFor();
  await page.keyboard.press('Escape');
  const leftGroup = page.getByRole('region', { name: 'Panel group' }).filter({ has: page.getByRole('tab', { name: 'Text Editor', exact: true }) });
  await leftGroup.getByRole('button', { name: 'Panel group actions' }).click();
  await page.getByRole('menuitem', { name: 'Close Group', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Text Editor', exact: true }).count(), 0);
  assert.equal(await page.getByRole('tab', { name: 'Project Explorer', exact: true }).count(), 0);
  await page.evaluate(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle('empty-project', { create: true });
    };
  });
  await command('Create project folder');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await waitStatus(/Opened empty-project/);
  await verifySkill('empty-project');
  assert.deepEqual(errors, []);
  console.log('Chromium ' + browser.version() + ' verified layout, disk sync, explicit Save, editors, CAD exports, offline agent requests and project skill in ' +
    Math.round(performance.now() - started) + ' ms.');
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { testInspection } from './inspection.mjs';
import { testGrab } from './grab.mjs';
import { testAirRotation } from './air-rotation.mjs';
import { testAirDepth } from './air-depth.mjs';
import { testHandUI } from './hand-ui.mjs';
import { testLibrary } from './library.mjs';

testAirDepth();

let serverProcess;
let baseURL = process.env.TEST_URL;
if (!baseURL) {
  serverProcess = spawn(process.env.PYTHON || 'python', ['-u', '-c',
    "import http.server,server; s=http.server.ThreadingHTTPServer(('127.0.0.1',0),server.ARDigitalTwinServer); print('TEST_PORT='+str(s.server_address[1]),flush=True); s.serve_forever()"],
    { stdio: ['ignore', 'pipe', 'ignore'] });
  baseURL = await new Promise((resolve, reject) => {
    serverProcess.on('error', reject);
    serverProcess.on('exit', code => reject(new Error(`Test server exited: ${code}`)));
    serverProcess.stdout.on('data', data => {
      const match = data.toString().match(/TEST_PORT=(\d+)/);
      if (match) resolve(`http://127.0.0.1:${match[1]}`);
    });
  });
}
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
// Fonts are decorative and must not make the interaction tests network-dependent.
await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') errors.push(message.text());
});
try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#model-status').dataset.state === 'ready');
  await page.evaluate(async () => {
    const src = document.querySelector('script[type="module"][src*="app.js"]')?.getAttribute('src') || 'app.js';
    window.app = await import(src.startsWith('/') ? src : `/${src}`);
  });
  const info = await page.evaluate(() => {
    const { modelParts, camera } = app;
    return {
      count: modelParts.length,
      dimensions: modelParts.map(mesh => mesh.geometry.boundingBox.max.length()),
      points: modelParts.map(mesh => {
        const center = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
        mesh.localToWorld(center).project(camera);
        return { x: (center.x + 1) * innerWidth / 2, y: (1 - center.y) * innerHeight / 2 };
      }),
    };
  });
  assert.equal(info.count, 5);
  assert(info.dimensions.every(value => value < 2), 'STL must be converted to metres');
  let hits = 0;
  for (const point of info.points) {
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(80);
    const lit = await page.evaluate(() => app.modelParts.filter(m => m.material.emissive.getHex() !== 0).length);
    assert(lit <= 1, 'Only one mesh may glow');
    hits += lit;
  }
  assert(hits > 0, 'Mouse must hit at least one visible mesh');
  await page.mouse.move(10, 500);
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => app.modelParts.filter(m => m.material.emissive.getHex() !== 0).length), 0);
  assert.deepEqual(errors, [], 'Browser runtime errors');
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/pipeline-1.png' });
  console.log('PASS Pipeline 1: 5 parts, metre units, single hover, restoration, no browser errors.');

  const original = await page.evaluate(() => app.modelParts.map(m => m.position.toArray()));
  await page.click('#btn-toggle-explode');
  await page.waitForTimeout(1150);
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), true);
  assert.equal(await page.textContent('#meter-percent'), '100%');
  const opened = await page.evaluate(() => app.modelParts.map(m => m.position.toArray()));
  assert(opened.every((p, i) => p.some((v, axis) => v !== original[i][axis])), 'Each part must move');
  await page.screenshot({ path: 'test-results/pipeline-2.png' });
  // Interrupt in-flight tweens repeatedly; return exactly to the original pose.
  for (let i = 0; i < 5; i++) {
    await page.click('#btn-toggle-explode');
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(1150);
  assert.deepEqual(await page.evaluate(() => app.modelParts.map(m => m.position.toArray())), original);
  assert.equal(await page.textContent('#meter-percent'), '0%');
  await page.mouse.move(220, 360);
  await page.mouse.down();
  await page.mouse.move(310, 400, { steps: 8 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), false, 'Dragging must not toggle');
  await page.mouse.click(220, 360);
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), false, 'Canvas click must not explode the device');
  await page.waitForTimeout(1150);
  assert.deepEqual(await page.evaluate(() => app.modelParts.map(m => m.position.toArray())), original);
  assert.deepEqual(errors, []);
  console.log('PASS Pipeline 2: GSAP button, repeated reversal, exact restoration, no explosion on canvas click.');

  await page.click('#btn-reset-view');
  await page.waitForTimeout(900);
  if (!(await page.isVisible('#btn-replay-scan'))) await page.click('details.hud-tools > summary');
  await page.click('#btn-replay-scan');
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  assert.equal(await page.isDisabled('#btn-toggle-explode'), true);
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/pipeline-3-scan.png' });
  await page.waitForFunction(() => !app.scan.running);
  assert.equal(await page.evaluate(() => app.scan.uniforms.u_ScanEnabled.value), 0);
  assert.equal(await page.isDisabled('#btn-toggle-explode'), false);
  // Check actual GPU output, not just strings injected into a shader.
  const pixels = await page.evaluate(async () => {
    const THREE = await import('three');
    const { renderer, robotGroup, scan, camera } = app;
    const scene = robotGroup.parent;
    const decorations = scene.children.filter(child => child.isMesh);
    decorations.forEach(child => { child.visible = false; });
    const target = new THREE.WebGLRenderTarget(256, 256);
    const bounds = new THREE.Box3().setFromObject(robotGroup);
    const tween = scan.start(robotGroup).pause();
    const counts = [];
    for (const height of [bounds.min.y - 0.1, (bounds.min.y + bounds.max.y) / 2, bounds.max.y + 0.1]) {
      scan.uniforms.u_ScanHeight.value = height;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const buffer = new Uint8Array(256 * 256 * 4);
      renderer.readRenderTargetPixels(target, 0, 0, 256, 256, buffer);
      let count = 0;
      for (let i = 3; i < buffer.length; i += 4) if (buffer[i]) count++;
      counts.push(count);
    }
    renderer.setRenderTarget(null);
    target.dispose();
    decorations.forEach(child => { child.visible = true; });
    tween.progress(1);
    return counts;
  });
  assert.equal(pixels[0], 0, 'Nothing visible below the model');
  assert(pixels[1] > 0 && pixels[1] < pixels[2], `Scan must reveal bottom before top: ${pixels}`);
  assert.deepEqual(errors, []);
  console.log(`PASS Pipeline 3: compiled shader, GPU pixels ${pixels.join(' < ')}, 3-second scan, controls unlocked.`);

  const xray = await page.evaluate(() => {
    const before = app.modelParts.map(mesh => ({
      color: mesh.material.color.getHex(), opacity: mesh.material.opacity,
      transparent: mesh.material.transparent, depthWrite: mesh.material.depthWrite,
      children: mesh.children.length,
    }));
    document.querySelector('#btn-toggle-xray').click();
    const enabled = app.modelParts.map(mesh => ({
      color: mesh.material.color.getHex(), opacity: mesh.material.opacity,
      transparent: mesh.material.transparent, depthWrite: mesh.material.depthWrite,
      edgeVisible: mesh.userData.xrayEdges?.visible,
    }));
    // Hover still highlights exactly one part while X-ray is active.
    const point = app.modelParts[0].geometry.boundingBox.getCenter(app.modelParts[0].position.clone());
    app.modelParts[0].localToWorld(point).project(app.camera);
    const rect = app.renderer.domElement.getBoundingClientRect();
    app.picker.move(rect.left + (point.x + 1) * rect.width / 2, rect.top + (1 - point.y) * rect.height / 2);
    app.picker.update();
    const glowing = app.modelParts.filter(mesh => mesh.material.emissive.getHex() === 0xffd700).length;
    document.querySelector('#btn-toggle-xray').click();
    const restored = app.modelParts.map(mesh => ({
      color: mesh.material.color.getHex(), opacity: mesh.material.opacity,
      transparent: mesh.material.transparent, depthWrite: mesh.material.depthWrite,
      edgeVisible: mesh.userData.xrayEdges?.visible,
    }));
    return { before, enabled, glowing, restored, state: app.xrayEffect.enabled };
  });
  assert(xray.enabled.every(part => part.transparent && part.opacity === 0.28 && !part.depthWrite && part.edgeVisible));
  assert.equal(xray.glowing, 1, 'Hover stays available during X-ray');
  assert.equal(xray.state, false);
  assert(xray.restored.every((part, index) => part.color === xray.before[index].color &&
    part.opacity === xray.before[index].opacity && part.transparent === xray.before[index].transparent &&
    part.depthWrite === xray.before[index].depthWrite && !part.edgeVisible));
  await page.click('#btn-toggle-xray');
  await page.screenshot({ path: 'test-results/xray-hologram.png' });
  await page.click('#btn-toggle-xray');
  console.log('PASS X-RAY: transparent hologram shells, glowing edges, hover compatibility and exact material restoration.');

  await page.click('.pill-btn[data-part="Base"]');
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), false, 'HUD must not toggle explosion');
  assert.equal(await page.evaluate(() => app.modelParts.filter(m => m.visible).length), 1);
  await page.click('#btn-close-spec');
  assert.equal(await page.evaluate(() => app.modelParts.filter(m => m.visible).length), 5);
  assert.deepEqual(errors, []);
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/final-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert(await page.evaluate(() => app.modelParts.every(mesh => {
    const point = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
    mesh.localToWorld(point).project(app.camera);
    return Math.abs(point.x) < 1 && Math.abs(point.y) < 1;
  })), 'All part centres must fit in a narrow viewport');
  await page.screenshot({ path: 'test-results/final-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(200);
  await testLibrary(page);
  await testInspection(page);
  await testGrab(page);
  await testAirRotation(page);
  await testHandUI(page);
  assert.deepEqual(errors, [], 'Inspection and hand interactions must not cause runtime errors');

  // A denied camera request must leave the viewer and toggle usable.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Test denial', 'NotAllowedError'); };
  });
  await page.evaluate(() => clickByHand('#btn-toggle-cam'));
  await page.waitForFunction(() => document.querySelector('#label-camera').textContent === 'CAMERA: LỖI');
  assert.equal(await page.isDisabled('#btn-toggle-cam'), false);
  assert.equal(await page.evaluate(() => document.querySelector('video').srcObject), null);
  await page.click('#btn-toggle-explode');
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), true);

  const failurePage = await browser.newPage();
  await failurePage.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await failurePage.route('**/Base2.stl', route => route.fulfill({ status: 404, body: 'Missing test fixture' }));
  await failurePage.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await failurePage.waitForFunction(() => document.querySelector('#model-status').dataset.state === 'warning');
  assert.equal(await failurePage.evaluate(async () => {
    const src = document.querySelector('script[type="module"][src*="app.js"]')?.getAttribute('src') || 'app.js';
    return (await import(src.startsWith('/') ? src : `/${src}`)).modelParts.length;
  }), 4);
  await failurePage.route('**/library/index.json', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await failurePage.reload({ waitUntil: 'domcontentloaded' });
  await failurePage.waitForFunction(() => document.querySelector('#model-status').dataset.state === 'error');
  assert.equal(await failurePage.isDisabled('#btn-toggle-explode'), true);
  await failurePage.close();
  console.log('PASS Recovery: HUD/isolate cleanup, camera denial, missing STL, failed API.');
} finally {
  await browser.close();
  serverProcess?.kill();
}

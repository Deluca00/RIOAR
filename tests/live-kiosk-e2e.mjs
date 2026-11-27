import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const cdpURL = process.env.CDP_URL || 'http://127.0.0.1:9223';
const browser = await chromium.connectOverCDP(cdpURL);
const pages = browser.contexts().flatMap(context => context.pages());
const page = pages.find(candidate => /localhost:8000|127\.0\.0\.1:8000/.test(candidate.url()));
if (!page) throw new Error(`AR kiosk not found: ${pages.map(item => item.url()).join(', ')}`);

await mkdir('test-results/live-kiosk', { recursive: true });
const runtimeErrors = [];
page.on('pageerror', error => runtimeErrors.push(`pageerror: ${error.message}`));
page.on('console', message => {
  const text = message.text();
  const benignRuntimeInfo = /^INFO: Created TensorFlow Lite XNNPACK delegate for CPU\.?$/.test(text);
  if (message.type() === 'error' && !benignRuntimeInfo) runtimeErrors.push(`console: ${text}`);
});

const report = { startedAt: new Date().toISOString(), steps: [], runtimeErrors };
const record = (name, details = {}) => {
  report.steps.push({ name, ok: true, ...details });
  console.log(`PASS ${name}`);
};
const shot = name => page.screenshot({ path: `test-results/live-kiosk/${name}.png` });
const rect = selector => page.locator(selector).evaluate(element => {
  const value = element.getBoundingClientRect();
  return { top: value.top, right: value.right, bottom: value.bottom, left: value.left, width: value.width, height: value.height };
});
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const assertInside = (item, bounds, label, tolerance = 2) => {
  assert(item.left >= bounds.left - tolerance, `${label} escapes left: ${item.left} < ${bounds.left}`);
  assert(item.right <= bounds.right + tolerance, `${label} escapes right: ${item.right} > ${bounds.right}`);
  assert(item.top >= bounds.top - tolerance, `${label} escapes top: ${item.top} < ${bounds.top}`);
  assert(item.bottom <= bounds.bottom + tolerance, `${label} escapes bottom: ${item.bottom} > ${bounds.bottom}`);
};

try {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForFunction(() => document.querySelector('#model-status')?.dataset.state === 'ready', null, { timeout: 30_000 });
  await page.waitForTimeout(900);
  await page.evaluate(async () => {
    const src = document.querySelector('script[type="module"][src*="app.js"]')?.getAttribute('src') || 'app.js';
    window.__liveApp = await import(src.startsWith('/') ? src : `/${src}`);
  });
  const startup = await page.evaluate(() => ({
    url: location.href,
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
    classes: [...document.body.classList],
    parts: __liveApp.modelParts.length,
    scroll: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
  }));
  assert(startup.parts >= 5, `Expected a populated industrial model, received ${startup.parts} meshes`);
  assert(startup.scroll.width <= startup.viewport.width + 1, 'Page has horizontal overflow');
  assert(startup.scroll.height <= startup.viewport.height + 1, 'Page has vertical overflow');
  await shot('01-startup');
  record('startup + populated industrial model', startup);

  const active = await rect('#webgl-container');
  assert(active.top > 0, 'Optical top offset was not applied');
  assertInside(await rect('.ar-top-bar'), active, 'top bar');
  assertInside(await rect('.telemetry-rail'), active, 'telemetry rail');
  assertInside(await rect('.action-buttons'), active, 'action dock');
  assertInside(await rect('.ar-bottom-bar'), active, 'part index');
  record('optical safe-area baseline', { active });

  const initialCameraOn = (await page.textContent('#label-camera')).includes('PASSTHROUGH');
  if (initialCameraOn) {
    await page.click('#btn-toggle-cam');
    await page.waitForFunction(() => document.querySelector('#label-camera')?.textContent.includes('TẮT'));
  }
  await page.click('#btn-toggle-cam');
  await page.waitForFunction(() => document.querySelector('#label-camera')?.textContent.includes('PASSTHROUGH'), null, { timeout: 15_000 });
  record('AR camera off/on');
  // Keep spatial hand input from racing deterministic button checks. It is
  // restored after the button/layout suite and audited separately.
  await page.click('#btn-toggle-cam');
  await page.waitForFunction(() => document.querySelector('#label-camera')?.textContent.includes('TẮT'));

  await page.click('#btn-open-library');
  assert(await page.isVisible('#device-library'));
  assert((await page.locator('.device-card').count()) >= 2);
  assertInside(await rect('.library-panel'), active, 'library panel');
  await shot('02-library');
  await page.click('#btn-close-library');
  assert(!(await page.isVisible('#device-library')));
  record('device library open/close');

  await page.click('#btn-toggle-explode');
  await page.waitForFunction(() => document.querySelector('#meter-percent')?.textContent === '100%', null, { timeout: 3_000 });
  assert.equal(await page.getAttribute('#btn-toggle-explode', 'aria-pressed'), 'true');
  await shot('03-exploded');
  await page.click('#btn-toggle-explode');
  await page.waitForFunction(() => document.querySelector('#meter-percent')?.textContent === '0%', null, { timeout: 3_000 });
  record('explode + assemble');

  await page.click('#btn-toggle-xray');
  assert.equal(await page.getAttribute('#btn-toggle-xray', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => __liveApp.xrayEffect.enabled), true);
  await shot('04-xray');
  await page.click('#btn-toggle-xray');
  assert.equal(await page.evaluate(() => __liveApp.xrayEffect.enabled), false);
  await page.click('#btn-reset-view');
  record('X-ray + reset view');

  await page.click('details.hud-tools > summary');
  assert(await page.isVisible('.hud-tools-menu'));
  const menuRect = await rect('.hud-tools-menu');
  assertInside(menuRect, active, 'tools menu');
  await shot('05-tools-menu');

  await page.click('#btn-toggle-cal-grid');
  await page.click('#btn-toggle-cal-grid');
  assert.equal(await page.getAttribute('#btn-toggle-cal-grid', 'aria-pressed'), 'true');
  await page.click('#btn-toggle-stereo');
  await page.click('#btn-toggle-stereo');
  assert.equal(await page.getAttribute('#btn-toggle-stereo', 'aria-pressed'), 'true');
  await page.click('#btn-toggle-ar-glasses');
  await page.click('#btn-toggle-ar-glasses');
  assert.equal(await page.getAttribute('#btn-toggle-ar-glasses', 'aria-pressed'), 'true');
  record('grid + stereo + AR glasses toggles restore state');

  await page.click('#btn-toggle-optics');
  assert(await page.isVisible('#ar-optics-panel'));
  const opticsRect = await rect('#ar-optics-panel');
  assertInside(opticsRect, active, 'optics panel');
  await shot('06-optics');
  await page.click('#btn-close-optics');
  record('optics panel open/close', { opticsRect });

  if (!(await page.isVisible('.hud-tools-menu'))) await page.click('details.hud-tools > summary');

  const voiceSupported = await page.evaluate(() => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
  if (voiceSupported) {
    await page.click('#btn-toggle-voice');
    await page.waitForTimeout(300);
    if (await page.getAttribute('#btn-toggle-voice', 'aria-pressed') === 'true') await page.click('#btn-toggle-voice');
  }
  record('voice control toggle', { supported: voiceSupported });

  await page.click('#btn-replay-scan');
  await page.waitForFunction(() => document.body.classList.contains('is-scanning'));
  await shot('07-ai-scan');
  await page.waitForFunction(() => !document.body.classList.contains('is-scanning'), null, { timeout: 6_000 });
  await page.click('#btn-reset-parts');
  record('AI scan + reset parts');

  await page.click('#btn-open-guide');
  assert(await page.isVisible('#guide-modal'));
  assertInside(await rect('.guide-card'), active, 'guide card');
  await shot('08-guide');
  for (let step = 1; step < 5; step += 1) await page.click('#btn-guide-next');
  await page.click('#btn-guide-next');
  assert(!(await page.isVisible('#guide-modal')));
  record('five-step interaction guide');

  const handle = page.locator('#dock-drag-handle');
  const handleBox = await handle.boundingBox();
  assert(handleBox, 'Dock drag handle has no bounds');
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(active.left + 42, active.top + 48, { steps: 8 });
  await page.mouse.up();
  assert(await page.locator('.action-buttons').evaluate(element => element.classList.contains('is-user-positioned')));
  assertInside(await rect('.action-buttons'), active, 'dragged action dock');
  await page.click('#btn-reset-dock');
  assert(!(await page.locator('.action-buttons').evaluate(element => element.classList.contains('is-user-positioned'))));
  assertInside(await rect('.action-buttons'), active, 'reset action dock');
  record('draggable action dock + reset');

  if (await page.isVisible('.hud-tools-menu')) await page.click('details.hud-tools > summary');
  assert(!(await page.isVisible('.hud-tools-menu')));

  const pillCount = await page.locator('.pill-btn').count();
  assert.equal(pillCount, Math.min(6, startup.parts));
  for (let index = 0; index < pillCount; index += 1) {
    await page.locator('.pill-btn').nth(index).click();
    await page.waitForTimeout(750);
    assert(await page.isVisible('#cad-spec-panel'));
    assert.equal(await page.evaluate(() => __liveApp.modelParts.filter(mesh => mesh.visible).length), 1);
    const panel = await rect('#cad-spec-panel');
    const detailTools = await rect('#detail-tools');
    const dock = await rect('.action-buttons');
    const footer = await rect('.ar-bottom-bar');
    assertInside(panel, active, `part ${index + 1} panel`);
    assertInside(detailTools, active, `part ${index + 1} detail tools`);
    assert(!overlaps(panel, detailTools), `part ${index + 1}: panel overlaps detail toolbar`);
    assert(!overlaps(panel, dock), `part ${index + 1}: panel overlaps action dock`);
    assert(!overlaps(panel, footer), `part ${index + 1}: panel overlaps part index`);
    const leader = await page.evaluate(() => ({
      path: document.querySelector('.inspection-leader')?.getAttribute('d') || '',
      cx: Number(document.querySelector('.inspection-anchor')?.getAttribute('cx')),
      cy: Number(document.querySelector('.inspection-anchor')?.getAttribute('cy')),
    }));
    assert(leader.path.startsWith('M '), `part ${index + 1}: leader path missing`);
    assert(leader.cy >= active.top && leader.cy <= active.bottom, `part ${index + 1}: leader anchor outside active viewport`);

    if (index === 0) {
      await page.click('#btn-zoom-in');
      await page.click('#btn-zoom-out');
      await page.click('#btn-detail-fit');
      await page.click('#btn-drag-mode');
      assert.equal(await page.getAttribute('#btn-drag-mode', 'aria-pressed'), 'true');
      await page.click('#btn-drag-mode');
      await page.click('.cad-meta-details summary');
      assert(await page.locator('.cad-meta-details').evaluate(element => element.open));
      await page.click('.cad-meta-details summary');
    }
    if (index === pillCount - 1) await shot('09-part-inspection');
    await page.click('#btn-close-spec');
    await page.waitForTimeout(100);
    assert(await page.locator('#cad-spec-panel').evaluate(element => element.classList.contains('hidden')));
    assert.equal(await page.evaluate(() => __liveApp.selectedPartMesh), null);
    assert.equal(await page.evaluate(() => __liveApp.modelParts.filter(mesh => mesh.visible).length), startup.parts);
    record(`part ${index + 1} inspection layout`, { panel, leader });
  }

  const visibleHotspots = await page.locator('.ar-tag-item:visible').count();
  if (visibleHotspots > 0) {
    await page.locator('.ar-tag-item:visible').first().click();
    assert(await page.isVisible('#cad-spec-panel'));
    await page.click('#btn-close-spec');
  }
  record('spatial hotspot selection', { visibleHotspots });

  await page.click('#btn-toggle-cam');
  await page.waitForFunction(() => document.querySelector('#label-camera')?.textContent.includes('PASSTHROUGH'), null, { timeout: 15_000 });
  await shot('10-final');
  assert.deepEqual(runtimeErrors, [], `Runtime errors: ${runtimeErrors.join('\n')}`);
  report.finishedAt = new Date().toISOString();
  report.ok = true;
} catch (error) {
  report.finishedAt = new Date().toISOString();
  report.ok = false;
  report.failure = error.stack || String(error);
  await shot('99-failure').catch(() => {});
  throw error;
} finally {
  await writeFile('test-results/live-kiosk/report.json', JSON.stringify(report, null, 2));
  await browser.close();
}

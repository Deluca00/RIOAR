import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP(process.env.CDP_URL || 'http://127.0.0.1:9223');
const page = browser.contexts().flatMap(context => context.pages())
  .find(candidate => /localhost:8000|127\.0\.0\.1:8000/.test(candidate.url()));
if (!page) throw new Error('AR kiosk page not found');

const click = selector => page.evaluate(s => document.querySelector(s)?.click(), selector);
const value = expression => page.evaluate(expression);
try {
  await page.evaluate(async () => {
    const src = document.querySelector('script[type="module"][src*="app.js"]')?.src;
    window.__smokeApp = await import(src);
  });
  const baseline = await value(() => ({
    parts: __smokeApp.modelParts.length,
    camera: document.querySelector('#ar-camera-feed')?.readyState,
    cameraLabel: document.querySelector('#label-camera')?.textContent,
    stereo: document.body.classList.contains('ar-stereo-mode'),
    grid: !document.querySelector('#ar-cal-grid')?.hidden,
    imu: __smokeApp.markerHeading?.imuState?.connected,
  }));
  assert(baseline.parts >= 5); assert.equal(baseline.camera, 4); assert(baseline.stereo); assert(baseline.grid); assert(baseline.imu);
  console.log('PASS live baseline: camera, stereo, grid, MPU and model');

  await click('#btn-toggle-cam');
  await page.waitForFunction(() => document.querySelector('#label-camera')?.textContent.includes('TẮT'), null, { timeout: 3000 });
  await click('#btn-toggle-cam');
  await page.waitForFunction(() => document.querySelector('#label-camera')?.textContent.includes('PASSTHROUGH') && document.querySelector('#ar-camera-feed')?.readyState === 4, null, { timeout: 12000 });
  console.log('PASS live AR camera off / on');

  await click('#btn-toggle-explode'); await page.waitForTimeout(700);
  assert(await value(() => __smokeApp.explodedView.isExploded));
  await click('#btn-toggle-explode'); await page.waitForTimeout(700);
  assert(!(await value(() => __smokeApp.explodedView.isExploded)));
  console.log('PASS live explode / assemble');

  await click('#btn-toggle-xray'); assert(await value(() => __smokeApp.xrayEffect.enabled));
  await click('#btn-toggle-xray'); assert(!(await value(() => __smokeApp.xrayEffect.enabled)));
  console.log('PASS live X-ray / restore');

  await click('#btn-open-library'); assert(await value(() => !document.querySelector('#device-library').hidden));
  await click('#btn-close-library'); assert(await value(() => document.querySelector('#device-library').hidden));
  console.log('PASS live device library');

  await click('#btn-toggle-optics'); assert(await value(() => !document.querySelector('#ar-optics-panel').hidden));
  await click('#btn-close-optics'); assert(await value(() => document.querySelector('#ar-optics-panel').hidden));
  console.log('PASS live optics panel');

  await click('.pill-btn'); await page.waitForTimeout(250);
  assert(await value(() => Boolean(__smokeApp.selectedPartMesh)));
  await click('#btn-close-spec'); assert.equal(await value(() => __smokeApp.selectedPartMesh), null);
  console.log('PASS live part selection / close');

  await click('#btn-replay-scan'); await page.waitForFunction(() => document.body.classList.contains('is-scanning'), null, { timeout: 1500 });
  await page.waitForFunction(() => !document.body.classList.contains('is-scanning'), null, { timeout: 6000 });
  console.log('PASS live AI scan');
} finally { await browser.close(); }

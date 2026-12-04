import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const cdpURL = process.env.CDP_URL || 'http://127.0.0.1:9223';
const output = 'test-results/feature-audit';
await mkdir(output, { recursive: true });

const browser = await chromium.connectOverCDP(cdpURL);
const page = browser.contexts().flatMap(context => context.pages())
  .find(candidate => /localhost:8000|127\.0\.0\.1:8000/.test(candidate.url()));
if (!page) throw new Error('AR kiosk page not found through CDP');

const errors = [];
page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
page.on('console', message => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});
const click = selector => page.evaluate(s => document.querySelector(s)?.click(), selector);
const shot = async (name, caption) => {
  await page.screenshot({ path: `${output}/${name}.png`, fullPage: false });
  report.shots.push({ name, caption, path: `${output}/${name}.png` });
};
const report = { createdAt: new Date().toISOString(), shots: [], checks: [], errors };

try {
  await page.evaluate(async () => {
    const src = document.querySelector('script[type="module"][src*="app.js"]')?.src;
    window.__auditApp = await import(src);
  });
  await page.waitForFunction(() => window.__auditApp?.modelParts?.length >= 5);
  await page.waitForFunction(() => document.querySelector('#ar-camera-feed')?.readyState === 4);

  const baseline = await page.evaluate(() => ({
    parts: window.__auditApp.modelParts.length,
    camera: document.querySelector('#ar-camera-feed')?.readyState,
    hand: window.__datkHandTracker?.getStats?.(),
    fastButton: document.querySelector('#btn-toggle-fast-hand')?.textContent,
    stereo: document.body.classList.contains('ar-stereo-mode'),
  }));
  assert(baseline.parts >= 5);
  assert.equal(baseline.camera, 4);
  assert.equal(baseline.hand?.profile, 'FAST');
  assert.equal(baseline.hand?.hands, 2);
  report.checks.push({ name: 'baseline', ok: true, ...baseline });
  await shot('01-fast-camera-baseline', 'FAST HAND TRACKING + camera + stereo baseline');

  await page.evaluate(() => window.__auditApp.showActionFeedback('EXPLODE VIEW', 'ĐANG XỬ LÝ', 1600));
  const feedback = await page.evaluate(() => [...document.querySelectorAll('.ar-action-feedback')]
    .map(item => ({ eye: item.parentElement.id, active: item.classList.contains('active') })));
  assert.deepEqual(feedback.map(item => item.active), [true, true]);
  report.checks.push({ name: 'twin-eye command loading', ok: true, feedback });
  await shot('02-twin-eye-loading', 'Loading acknowledgement in both optical eyes');
  await page.waitForTimeout(1700);

  await click('#btn-open-library');
  await page.waitForFunction(() => !document.querySelector('#device-library')?.hidden);
  assert((await page.locator('.device-card').count()) >= 2);
  await shot('03-device-library', 'Device library');
  await click('#btn-close-library');

  await click('#btn-toggle-explode');
  await page.waitForFunction(() => document.querySelector('#meter-percent')?.textContent === '100%');
  assert.equal(await page.locator('#btn-toggle-explode').getAttribute('aria-pressed'), 'true');
  await shot('04-explode-view', 'Exploded robot-arm assembly');
  await click('#btn-toggle-explode');
  await page.waitForFunction(() => document.querySelector('#meter-percent')?.textContent === '0%');

  await click('#btn-toggle-xray');
  assert.equal(await page.evaluate(() => window.__auditApp.xrayEffect.enabled), true);
  await shot('05-xray-mode', 'X-Ray hologram mode');
  await click('#btn-toggle-xray');

  await click('#btn-toggle-optics');
  await page.waitForFunction(() => !document.querySelector('#ar-optics-panel')?.hidden);
  await shot('06-optics-panel', 'Optical calibration panel');
  await click('#btn-close-optics');

  await click('#btn-open-guide');
  await page.waitForFunction(() => !document.querySelector('#guide-modal')?.hidden);
  await shot('07-gesture-guide', 'Gesture guide');
  await click('#btn-close-guide');

  // A component tap must cancel the decorative scan and immediately surface detail telemetry.
  await page.evaluate(() => window.__auditApp.scan.start(window.__auditApp.robotGroup));
  await click('.pill-btn');
  await page.waitForFunction(() => Boolean(window.__auditApp.selectedPartMesh));
  assert.equal(await page.evaluate(() => window.__auditApp.scan.running), false);
  await shot('08-part-telemetry', 'Part selection, telemetry and scan-cancel behavior');
  await click('#btn-close-spec');

  await click('#btn-replay-scan');
  await page.waitForFunction(() => document.body.classList.contains('is-scanning'));
  await shot('09-ai-scan', 'AI scan');
  await page.waitForFunction(() => !document.body.classList.contains('is-scanning'), null, { timeout: 7000 });

  await page.evaluate(() => window.__auditApp.palmMenu.openForPreview({ pin: true, submenu: false }));
  await page.waitForFunction(() => document.querySelector('#palm-radial-layer')?.hidden === false);
  await shot('10-palm-menu-level-1', 'Palm launcher, primary commands');
  await page.evaluate(() => window.__auditApp.palmMenu.setSubmenuOpen(true));
  await shot('11-palm-menu-tools', 'Palm launcher, tool commands');
  await page.evaluate(() => window.__auditApp.palmMenu.close());

  assert.deepEqual(errors, [], `Runtime errors: ${errors.join('\n')}`);
  report.ok = true;
} catch (error) {
  report.ok = false;
  report.failure = error.stack || String(error);
  await page.screenshot({ path: `${output}/99-failure.png`, fullPage: false }).catch(() => {});
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
}

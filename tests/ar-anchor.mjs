import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { chromium } from 'playwright';
import {
  wrapAngle,
  extractHorizontalYaw,
  computeAnchoredCameraQuaternion,
  fuseImuAndMarkerYaw,
} from '../public/ar-anchor.js';

// 1. Unit math checks
{
  assert(Math.abs(wrapAngle(3 * Math.PI / 2) + Math.PI / 2) < 1e-6);
  const q0 = new THREE.Quaternion();
  assert(Math.abs(extractHorizontalYaw(q0)) < 1e-6);

  const qLeft90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  assert(Math.abs(extractHorizontalYaw(qLeft90) - Math.PI / 2) < 1e-5, 'Left turn +90 deg yaw');

  const qRight90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  assert(Math.abs(extractHorizontalYaw(qRight90) + Math.PI / 2) < 1e-5, 'Right turn -90 deg yaw');

  const anchored = computeAnchoredCameraQuaternion([qLeft90.x, qLeft90.y, qLeft90.z, qLeft90.w], -Math.PI / 2);
  assert(Math.abs(extractHorizontalYaw(anchored)) < 1e-5, 'Yaw offset aligns arbitrary IMU yaw to 0');

  const mAnchor = new THREE.Quaternion();
  const mRef = new THREE.Quaternion();
  const mCur = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.25);
  const imuCam = new THREE.Quaternion(); // drifted by 0.25 rad behind marker
  const fused = fuseImuAndMarkerYaw({
    yawOffset: 0,
    imuCamQuat: imuCam,
    markerAnchorCamQuat: mAnchor,
    markerRefQuat: mRef,
    markerCurrentQuat: mCur,
    gain: 0.5,
  });
  assert(!fused.rejected && Math.abs(fused.yawOffset - 0.125) < 1e-5, 'Fusion pulls yaw toward Marker 0');

  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const rejected = fuseImuAndMarkerYaw({
    yawOffset: 0.2,
    imuCamQuat: imuCam,
    markerAnchorCamQuat: mAnchor,
    markerRefQuat: mRef,
    markerCurrentQuat: flip,
  });
  assert(rejected.rejected && rejected.yawOffset === 0.2, 'Rejects POSIT planar 180 flip');
  console.log('PASS unit: quaternion yaw, level alignment, visual-inertial fusion & flip guard');
}

// 2. Playwright E2E with real-time simulated SSE /api/imu/stream
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.stl': 'application/octet-stream',
  '.png': 'image/png',
};

let rawQuat = [0, 0, 0, 1];
let originQuat = [0, 0, 0, 1];
let currentImu = {
  available: true,
  connected: true,
  chip: 'MPU6050(0x68)',
  bus: 1,
  addr: '0x68',
  hz: 100.0,
  sample_seq: 1,
  epoch: 1,
  quat: [0, 0, 0, 1],
  raw_quat: [0, 0, 0, 1],
  euler_deg: [0, 0, 0],
  gyro_dps: [0, 0, 0],
  stationary: true,
  mount_preset: 'flat_z_up',
  cal_state: 'ready',
};
const sseClients = new Set();
let calCalls = [];

function computeRelQuat() {
  const oq = new THREE.Quaternion(...originQuat).invert();
  const rq = new THREE.Quaternion(...rawQuat);
  const q = oq.multiply(rq).normalize();
  return [q.x, q.y, q.z, q.w];
}

function pushImuState(next = {}) {
  if (next.quat) rawQuat = [...next.quat];
  if (next.raw_quat) rawQuat = [...next.raw_quat];
  const rel = computeRelQuat();
  currentImu = {
    ...currentImu,
    ...next,
    raw_quat: [...rawQuat],
    quat: rel,
    sample_seq: currentImu.sample_seq + 1,
  };
  const payload = `event: imu\ndata: ${JSON.stringify(currentImu)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch {}
  }
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/imu/state') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(currentImu));
    return;
  }
  if (urlPath === '/api/imu/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });
    res.write(`event: imu\ndata: ${JSON.stringify(currentImu)}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }
  if (urlPath === '/api/imu/calibrate' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const parsed = JSON.parse(body || '{}');
      calCalls.push(parsed.action);
      if (parsed.action === 'reset_origin') {
        originQuat = [...rawQuat];
        currentImu.epoch += 1;
        currentImu.euler_deg = [0, 0, 0];
        pushImuState({});
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'success', message: `Cal ${parsed.action} OK`, state: currentImu }));
    });
    return;
  }
  if (urlPath === '/api/network/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"online":true,"wifi_connected":true,"internet":false,"ssid":"SIM","ip":"127.0.0.1"}');
    return;
  }
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.resolve('public', rel);
  if (!full.startsWith(path.resolve('public')) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${port}/?stereo=1&glasses=1&top=48&imu=1`);
  await page.waitForFunction(() => document.querySelector('#model-status')?.dataset.state === 'ready', { timeout: 20000 });
  await page.waitForFunction(() => document.getElementById('btn-marker-heading')?.getAttribute('aria-pressed') === 'true', { timeout: 10000 });

  // Wait for scan sweep completion before measuring robotGroup rotation
  await page.evaluate(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    app.scan?.stop?.();
  });

  // Verify Spatial UI transforms with head look-away (+22° partial shift, +90° away hides ALL panels — ZERO HUD!)
  const qLeft22 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 22 * Math.PI / 180);
  pushImuState({ quat: [qLeft22.x, qLeft22.y, qLeft22.z, qLeft22.w], euler_deg: [0, 22, 0] });
  await page.waitForTimeout(300);
  const spatialPartial = await page.evaluate(() => ({
    anchored: document.body.classList.contains('ar-spatial-anchored'),
    away: document.body.classList.contains('ar-spatial-away'),
    shiftLX: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar-eye-shift-l-x')),
    shiftRX: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar-eye-shift-r-x')),
    opacity: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar-space-opacity')),
  }));
  assert.equal(spatialPartial.anchored, true);
  assert.equal(spatialPartial.away, false);
  assert(spatialPartial.shiftLX > 40 && spatialPartial.shiftRX > 40, `Expected spatial UI shift right when turning left 22°, got ${JSON.stringify(spatialPartial)}`);

  // Now turn 90 deg left: ENTIRE UI must hide away cleanly (ZERO HUD left!)
  const qTurnLeft90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  pushImuState({ quat: [qTurnLeft90.x, qTurnLeft90.y, qTurnLeft90.z, qTurnLeft90.w], euler_deg: [0, 90, 0] });
  await page.waitForTimeout(350);
  const spatialAway = await page.evaluate(() => ({
    away: document.body.classList.contains('ar-spatial-away'),
    opacity: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar-space-opacity')),
    topBarVisibility: getComputedStyle(document.querySelector('.ar-top-bar')).visibility,
  }));
  assert.equal(spatialAway.away, true, 'Turning 90° away hides ALL spatial workspace panels');
  assert.equal(spatialAway.opacity, 0);
  assert.equal(spatialAway.topBarVisibility, 'hidden');

  // Twist/Recenter right AT tilted/turned spot -> resets MPU origin to 0,0,0 AND brings entire workstation straight ahead!
  const beforeResetCount = calCalls.filter(c => c === 'reset_origin').length;
  const resetAt90 = await page.evaluate(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    const ok = app.recenterFront();
    return { ok };
  });
  await page.waitForTimeout(250);
  const afterReset = await page.evaluate(() => ({
    away: document.body.classList.contains('ar-spatial-away'),
    shiftLX: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar-eye-shift-l-x')),
    opacity: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ar-space-opacity')),
  }));
  assert.equal(resetAt90.ok, true);
  assert(calCalls.filter(c => c === 'reset_origin').length > beforeResetCount, 'Recenter invokes backend MPU reset_origin');
  assert.equal(afterReset.away, false, 'Entire system snaps back cleanly in front of user after reset');
  assert(Math.abs(afterReset.shiftLX) < 12, `Expected spatial UI centered after recenter, got shiftLX=${afterReset.shiftLX}`);
  assert.deepEqual(currentImu.euler_deg, [0, 0, 0]);

  // Turn +45 deg from NEW origin (total 135 deg) -> camera yaw follows smoothly from new 0!
  const q135 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 135 * Math.PI / 180);
  pushImuState({ quat: [q135.x, q135.y, q135.z, q135.w], euler_deg: [0, 45, 0] });
  await page.waitForTimeout(250);
  const relQuatCheck = await page.evaluate(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    return app.markerHeading.imuState.quat;
  });
  assert(Math.abs(relQuatCheck[1] - Math.sin(Math.PI / 8)) < 0.05, 'Relative quaternion continues cleanly from reset origin');

  // Turn back to new origin (90 deg world) and swipe object
  pushImuState({ quat: [qTurnLeft90.x, qTurnLeft90.y, qTurnLeft90.z, qTurnLeft90.w], euler_deg: [0, 0, 0] });
  await page.waitForTimeout(250);

  const objSwipe = await page.evaluate(async () => {
    const app = await import(document.querySelector('script[src*="app.js"]').src);
    const before = app.robotGroup.quaternion.toArray();
    app.objectRotation.swipe(120, -25);
    const after = app.robotGroup.quaternion.toArray();
    return { before, after };
  });
  assert.notDeepEqual(objSwipe.before, objSwipe.after, 'Hand SWIPE spins anchored robot in AR mode');

  // Verify optics/IMU panel calibration controls & stereo mirror
  await page.evaluate(() => document.getElementById('btn-toggle-optics')?.click());
  await page.waitForTimeout(100);
  await page.evaluate(() => document.getElementById('btn-imu-level')?.click());
  await page.waitForTimeout(100);
  await page.evaluate(() => document.getElementById('btn-imu-bias')?.click());
  await page.waitForTimeout(100);

  const uiCheck = await page.evaluate(() => ({
    imuText: document.getElementById('val-imu-status')?.textContent || '',
    calButtons: document.querySelectorAll('.imu-cal-actions button').length,
  }));
  assert(uiCheck.imuText.includes('Hz'), `IMU telemetry string missing Hz: ${uiCheck.imuText}`);
  const mirrorCount = await page.evaluate(() => document.querySelectorAll('.stereo-hud-mirror--optics .imu-cal-box').length);
  assert.equal(mirrorCount, 1, 'Stereo eye mirror displays MPU calibration panel');
  assert(calCalls.includes('level') && calCalls.includes('bias') && calCalls.includes('reset_origin'), `Cal calls: ${calCalls}`);
  assert.deepEqual(errors, [], `Runtime errors: ${errors}`);

  console.log('PASS browser: world-locked spatial UI (0 HUD), 90 deg look-away vanish, MPU reset_origin at current pose, object swipe, stereo cal');
} finally {
  for (const res of sseClients) res.end();
  await browser.close();
  server.close();
}

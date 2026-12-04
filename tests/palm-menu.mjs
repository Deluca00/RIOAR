import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import {
  getLeftPalmFacingScore,
  resolvePhysicalSide,
  selectPalmAnchorAndPointer,
} from '../public/palm-menu.js';

function makePalmLandmarks({
  cx = 400,
  cy = 700,
  palmUp = true,
  angleRad = 0,
  open = true,
  pinching = false,
  width = 1707,
  height = 960,
  topOffsetPx = 0,
  isGlassesPov = true,
} = {}) {
  // Anatomical Left Palm facing camera has Index/Thumb on left (-X) and Pinky on right (+X).
  const mirror = palmUp ? -1 : 1;
  const f = open ? 1 : 0.28;
  // Offsets whose [0, 5, 9, 13, 17] mean is (0, 0) in screen pixel space.
  const pts = Array.from({ length: 21 }, () => [0, 0]);
  pts[0] = [0, 62];
  pts[5] = [32 * mirror, -16];
  pts[9] = [0, -20];
  pts[13] = [-10 * mirror, -14];
  pts[17] = [-22 * mirror, -12];

  // Thumb
  pts[1] = [28 * mirror, 30];
  pts[2] = [44 * mirror, 10];
  pts[3] = [58 * mirror, -12];
  pts[4] = [74 * mirror, -32];

  // Index
  pts[6] = [34 * mirror, -16 - 32 * f];
  pts[7] = [36 * mirror, -16 - 64 * f];
  pts[8] = [38 * mirror, -16 - 94 * f];

  // Middle
  pts[10] = [0, -20 - 36 * f];
  pts[11] = [0, -20 - 68 * f];
  pts[12] = [0, -20 - 98 * f];

  // Ring
  pts[14] = [-12 * mirror, -14 - 36 * f];
  pts[15] = [-14 * mirror, -14 - 66 * f];
  pts[16] = [-16 * mirror, -14 - 94 * f];

  // Pinky
  pts[18] = [-24 * mirror, -12 - 30 * f];
  pts[19] = [-28 * mirror, -12 - 58 * f];
  pts[20] = [-32 * mirror, -12 - 84 * f];

  if (pinching) {
    pts[4] = [pts[8][0] + 2, pts[8][1] + 2];
  }

  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return pts.map(([ox, oy]) => {
    const sx = cx + ox * cos - oy * sin;
    const sy = cy + ox * sin + oy * cos;
    return {
      x: isGlassesPov ? sx / width : 1 - sx / width,
      y: (sy - topOffsetPx) / height,
      z: 0,
    };
  });
}

function runUnitChecks() {
  const project = p => ({ x: p.x * 1707, y: p.y * 960 });

  const leftUp = makePalmLandmarks({ cx: 400, cy: 700, palmUp: true, angleRad: 0, open: true });
  const scoreUp = getLeftPalmFacingScore(leftUp, project);
  assert(scoreUp > 0.5, `Expected left palm-up score > 0.5, got ${scoreUp}`);

  const leftDown = makePalmLandmarks({ cx: 400, cy: 700, palmUp: false, angleRad: 0, open: true });
  const scoreDown = getLeftPalmFacingScore(leftDown, project);
  assert(scoreDown < -0.5, `Expected palm-down score < -0.5, got ${scoreDown}`);

  const leftRot = makePalmLandmarks({ cx: 400, cy: 700, palmUp: true, angleRad: Math.PI / 4, open: true });
  const scoreRot = getLeftPalmFacingScore(leftRot, project);
  assert(scoreRot > 0.5, `Expected 45deg rotated left palm-up score > 0.5, got ${scoreRot}`);

  assert.equal(resolvePhysicalSide('Left', true), 'Left');
  assert.equal(resolvePhysicalSide('Right', true), 'Right');
  assert.equal(resolvePhysicalSide('Left', false), 'Right');
  assert.equal(resolvePhysicalSide('Right', false), 'Left');
  assert.equal(resolvePhysicalSide(null, true), null);

  const rightPointer = makePalmLandmarks({ cx: 580, cy: 700, palmUp: false, open: false, pinching: true });
  const picked = selectPalmAnchorAndPointer([leftUp, rightPointer], project, {
    isOpen: false,
    isGlassesPov: true,
    handedness: [[{ categoryName: 'Left', score: 0.96 }], [{ categoryName: 'Right', score: 0.96 }]],
  });
  assert.equal(picked.anchor?.index, 0, 'Anchor should be the left open palm-up hand');
  assert.equal(picked.pointer?.index, 1, 'Pointer should be the right hand');
  assert.equal(picked.pointer?.pinching, true, 'Pointer should carry pinch state');

  // Right back-of-hand has identical 2D winding (+0.627) as left palm, so handedness must reject it.
  const rightBackRejected = selectPalmAnchorAndPointer([leftUp], project, {
    isOpen: false,
    isGlassesPov: true,
    handedness: [[{ categoryName: 'Right', score: 0.96 }]],
  });
  assert.equal(rightBackRejected.anchor, null, 'Right back-of-hand must never anchor the menu');

  // Raising both hands with backs facing camera (Left back + Right back) must not open menu.
  const bothBacksRejected = selectPalmAnchorAndPointer([leftDown, leftUp], project, {
    isOpen: false,
    isGlassesPov: true,
    handedness: [[{ categoryName: 'Left', score: 0.96 }], [{ categoryName: 'Right', score: 0.96 }]],
  });
  assert.equal(bothBacksRejected.anchor, null, 'Both hands backs-facing-camera must not anchor the menu');

  // Swapped detector order ([Right, Left]) must still lock anchor=Left and pointer=Right.
  const swapped = selectPalmAnchorAndPointer([rightPointer, leftUp], project, {
    isOpen: false,
    isGlassesPov: true,
    handedness: [[{ categoryName: 'Right', score: 0.95 }], [{ categoryName: 'Left', score: 0.95 }]],
  });
  assert.equal(swapped.anchor?.index, 1, 'Swapped order must still pick Left hand as anchor');
  assert.equal(swapped.pointer?.index, 0, 'Swapped order must still pick Right hand as pointer');

  console.log(
    `PASS Unit checks: scoreUp=${scoreUp.toFixed(3)}, scoreDown=${scoreDown.toFixed(3)}, scoreRot45=${scoreRot.toFixed(3)}`,
  );
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
  });
}

function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, res => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) resolve();
        else retry();
      });
      req.on('error', retry);
      req.setTimeout(1500, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Server did not respond at ${url} within ${timeoutMs}ms`));
        return;
      }
      setTimeout(attempt, 200);
    };
    attempt();
  });
}

async function startTempServer() {
  const port = await getFreePort();
  const rootDir = path.resolve(process.cwd());
  const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
  const child = spawn(
    pyCmd,
    ['-c', `import server; server.PORT = ${port}; server.run_server()`],
    { cwd: rootDir, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  try {
    await waitForHttp(`http://127.0.0.1:${port}/`);
  } catch (err) {
    child.kill();
    throw new Error(`${err.message}\n${stderr}`);
  }
  return {
    port,
    close() {
      child.kill();
    },
  };
}

export async function testPalmMenu(page) {
  await page.evaluate(async () => {
    const scriptEl = document.querySelector('script[type="module"][src*="app.js"]');
    const src = scriptEl ? scriptEl.getAttribute('src') : 'app.js';
    const resolved = src.startsWith('/') ? src : `/${src}`;
    window.app = await import(resolved);
  });

  await page.waitForFunction(
    () => document.querySelector('#model-status')?.dataset.state === 'ready' && Boolean(window.app?.palmMenu),
    null,
    { timeout: 30000 },
  );

  // 1. Verify launcher mode active and classic dock hidden cleanly in stereo glasses mode.
  const initialState = await page.evaluate(() => {
    const dock = document.querySelector('.action-buttons');
    const body = document.body;
    return {
      stereo: body.classList.contains('ar-stereo-mode'),
      glasses: body.classList.contains('ar-glasses-mode'),
      palmMode: body.classList.contains('palm-launcher-mode'),
      dockVisibleClass: body.classList.contains('palm-dock-visible'),
      dockDisplay: dock ? getComputedStyle(dock).display : null,
      enabled: window.app.palmMenu.isEnabled(),
      open: window.app.palmMenu.isOpen(),
    };
  });
  assert.equal(initialState.stereo, true, 'Stereo mode should be active from ?stereo=1');
  assert.equal(initialState.glasses, true, 'Glasses mode should be active from ?glasses=1');
  assert.equal(initialState.palmMode, true, 'Palm launcher mode should auto-enable in stereo mode');
  assert.equal(initialState.enabled, true, 'palmMenu must be enabled');
  assert.equal(initialState.open, false, 'palmMenu starts closed before left palm opens it');
  assert.equal(initialState.dockDisplay, 'none', 'Classic .action-buttons dock must be hidden by default');

  // Install synthetic hand helpers in page context.
  await page.evaluate(() => {
    window.__palmTest = {
      screenToNorm(sx, sy) {
        const handCanvas = document.getElementById('hand-skeleton-canvas');
        const topOffsetPx = handCanvas ? handCanvas.getBoundingClientRect().top : 0;
        const isGlassesPov = document.body.classList.contains('ar-glasses-mode');
        return {
          x: isGlassesPov ? sx / window.innerWidth : 1 - sx / window.innerWidth,
          y: (sy - topOffsetPx) / window.innerHeight,
          z: 0,
        };
      },
      makeHand({ cx, cy, palmUp = true, angleRad = 0, open = true, pinching = false, tipTarget = null }) {
        const mirror = palmUp ? -1 : 1;
        const f = open ? 1 : 0.25;
        const pts = Array.from({ length: 21 }, () => [0, 0]);
        pts[0] = [0, 62];
        pts[5] = [32 * mirror, -16];
        pts[9] = [0, -20];
        pts[13] = [-10 * mirror, -14];
        pts[17] = [-22 * mirror, -12];

        pts[1] = [28 * mirror, 30];
        pts[2] = [44 * mirror, 10];
        pts[3] = [58 * mirror, -12];
        pts[4] = [74 * mirror, -32];

        pts[6] = [34 * mirror, -16 - 32 * f];
        pts[7] = [36 * mirror, -16 - 64 * f];
        pts[8] = [38 * mirror, -16 - 94 * f];

        pts[10] = [0, -20 - 36 * f];
        pts[11] = [0, -20 - 68 * f];
        pts[12] = [0, -20 - 98 * f];

        pts[14] = [-12 * mirror, -14 - 36 * f];
        pts[15] = [-14 * mirror, -14 - 66 * f];
        pts[16] = [-16 * mirror, -14 - 94 * f];

        pts[18] = [-24 * mirror, -12 - 30 * f];
        pts[19] = [-28 * mirror, -12 - 58 * f];
        pts[20] = [-32 * mirror, -12 - 84 * f];

        const cos = Math.cos(angleRad);
        const sin = Math.sin(angleRad);
        const absPts = pts.map(([ox, oy]) => [
          cx + ox * cos - oy * sin,
          cy + ox * sin + oy * cos,
        ]);

        if (tipTarget) {
          absPts[8] = [tipTarget.x, tipTarget.y];
          absPts[4] = pinching
            ? [tipTarget.x + 2, tipTarget.y + 2]
            : [tipTarget.x + 56, tipTarget.y + 42];
        } else if (pinching) {
          absPts[4] = [absPts[8][0] + 2, absPts[8][1] + 2];
        }

        return absPts.map(([sx, sy]) => this.screenToNorm(sx, sy));
      },
      sendHands(hands, nowMs, handedness = null) {
        const payload = { landmarks: hands };
        if (handedness) {
          payload.handedness = handedness.map(cat => [{ categoryName: cat, score: 0.96 }]);
        }
        window.app.onHandTrackingResults(payload, nowMs);
      },
    };
  });

  // 1b. Negative checks: back-of-hands & Right hand alone must NEVER open the menu.
  const falseOpenChecks = await page.evaluate(() => {
    const t = window.__palmTest;
    const rightBackSame2D = t.makeHand({ cx: 950, cy: 700, palmUp: true, open: true });
    t.sendHands([rightBackSame2D], 1000, ['Right']);
    t.sendHands([rightBackSame2D], 1180, ['Right']);
    t.sendHands([rightBackSame2D], 1360, ['Right']);
    const afterRightBack = window.app.palmMenu.isOpen();

    const leftBack = t.makeHand({ cx: 400, cy: 700, palmUp: false, open: true });
    t.sendHands([leftBack, rightBackSame2D], 1500, ['Left', 'Right']);
    t.sendHands([leftBack, rightBackSame2D], 1680, ['Left', 'Right']);
    t.sendHands([leftBack, rightBackSame2D], 1860, ['Left', 'Right']);
    const afterBothBacks = window.app.palmMenu.isOpen();

    const rightPalmUp = t.makeHand({ cx: 950, cy: 700, palmUp: false, open: true });
    t.sendHands([rightPalmUp], 2000, ['Right']);
    t.sendHands([rightPalmUp], 2180, ['Right']);
    t.sendHands([rightPalmUp], 2360, ['Right']);
    const afterRightPalm = window.app.palmMenu.isOpen();

    t.sendHands([], 2400, []);
    return { afterRightBack, afterBothBacks, afterRightPalm };
  });
  assert.equal(falseOpenChecks.afterRightBack, false, 'Right back-of-hand must NOT open menu');
  assert.equal(falseOpenChecks.afterBothBacks, false, 'Both hands backs-facing-camera must NOT open menu');
  assert.equal(falseOpenChecks.afterRightPalm, false, 'Right palm-up alone must NOT open menu');

  // 2. Hold left palm-up >= 320ms (> 280ms) to open launcher and validate dual-eye stereo bounds.
  const openSnap = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const rightPointerIdle = t.makeHand({
      cx: 650, cy: 760, palmUp: false, open: false, pinching: false, tipTarget: { x: 640, y: 740 },
    });
    t.sendHands([leftHand, rightPointerIdle], 2500, ['Left', 'Right']);
    t.sendHands([leftHand, rightPointerIdle], 2670, ['Left', 'Right']);
    t.sendHands([leftHand, rightPointerIdle], 2840, ['Left', 'Right']);
    return {
      isOpen: window.app.palmMenu.isOpen(),
      snap: window.app.palmMenu.getStateSnapshot(),
      vw: window.innerWidth,
      topPx: document.getElementById('hand-skeleton-canvas').getBoundingClientRect().top,
    };
  });

  assert.equal(openSnap.isOpen, true, 'palmMenu must open after holding left palm-up > 280ms');
  assert(openSnap.snap.leftRect, 'Left eye SVG bounds must exist');
  assert(openSnap.snap.rightRect, 'Right eye SVG bounds must exist');
  assert(
    openSnap.snap.leftRect.right < openSnap.vw / 2,
    `Left eye SVG (${openSnap.snap.leftRect.right}) must stay left of nose split (${openSnap.vw / 2})`,
  );
  assert(
    openSnap.snap.rightRect.left > openSnap.vw / 2,
    `Right eye SVG (${openSnap.snap.rightRect.left}) must stay right of nose split (${openSnap.vw / 2})`,
  );
  assert(
    openSnap.snap.leftRect.top >= openSnap.topPx - 2 && openSnap.snap.rightRect.top >= openSnap.topPx - 2,
    `Eyes must stay below top offset (${openSnap.topPx}): got L=${openSnap.snap.leftRect.top}, R=${openSnap.snap.rightRect.top}`,
  );

  // 3. Aim at Ring 1 `tools` (+60 deg, r=83) relative to layout.centerLeft -> swaps to Level 2 without dwelling new sector.
  const toolsSnap = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const snap0 = window.app.palmMenu.getStateSnapshot();
    const scale = snap0.layout.scale;
    const c = snap0.layout.centerLeft;
    const rad = (60 * Math.PI) / 180;
    const tipTarget = {
      x: c.x + 83 * scale * Math.cos(rad),
      y: c.y + 83 * scale * Math.sin(rad),
    };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const ptrHover = t.makeHand({ cx: 600, cy: 780, palmUp: false, open: false, pinching: false, tipTarget });
    t.sendHands([leftHand, ptrHover], 3550, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 3850, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 4080, ['Left', 'Right']);
    const afterDwellTools = window.app.palmMenu.getStateSnapshot().submenuOpen;
    // Keep finger motionless at the exact same spot for 900ms -> must NOT auto-dwell/bounce Level 2 sector!
    t.sendHands([leftHand, ptrHover], 4550, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 5000, ['Left', 'Right']);
    return {
      afterDwellTools,
      snap: window.app.palmMenu.getStateSnapshot(),
      guideHidden: Boolean(document.getElementById('guide-modal')?.hidden),
      hasDockToggle: Boolean(document.querySelector('.palm-sector[data-action="dock-toggle"]')),
      hasBack: Boolean(document.querySelector('.palm-sector[data-action="back"]')),
    };
  });
  assert.equal(toolsSnap.afterDwellTools, true, 'Dwelling tools must swap into Level 2');
  assert.equal(toolsSnap.snap.submenuOpen, true, 'Keeping finger stationary must NOT bounce back or trigger Level 2 item');
  assert.equal(toolsSnap.guideHidden, true, 'Stationary finger after tools dwell must NOT dwell-click Level 2 guide');
  assert.equal(toolsSnap.hasDockToggle, false, 'dock-toggle must not exist in stereo paged menu');
  assert.equal(toolsSnap.hasBack, true, 'Level 2 must expose back wedge');
  assert(
    Math.abs(toolsSnap.snap.leftRect.width - openSnap.snap.leftRect.width) < 16,
    `Level 2 must keep the same compact Ring-1 radius (L1=${openSnap.snap.leftRect.width}, L2=${toolsSnap.snap.leftRect.width})`,
  );
  assert(
    toolsSnap.snap.leftRect.right < 1707 / 2 && toolsSnap.snap.rightRect.left > 1707 / 2,
    'Paged Level 2 must stay within stereo eye bounds',
  );

  // 4. Left Fist at Level 2 steps back to Level 1 (staying open until opened again); `back` wedge (-68.3 deg) also steps back.
  const fistBackRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const leftFist = t.makeHand({ ...anchor, palmUp: true, open: false, pinching: false });
    t.sendHands([leftFist], 5150, ['Left']);
    t.sendHands([leftFist], 5380, ['Left']);
    const afterFist = {
      open: window.app.palmMenu.isOpen(),
      submenu: window.app.palmMenu.getStateSnapshot().submenuOpen,
    };
    // Holding fist slightly longer must not immediately close Level 1 while latched
    t.sendHands([leftFist], 5640, ['Left']);
    const stillOpenWhileHeld = window.app.palmMenu.isOpen();
    // Opening hand back releases latch and stays on Level 1
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    t.sendHands([leftHand], 5800, ['Left']);
    const afterReopenHand = {
      open: window.app.palmMenu.isOpen(),
      submenu: window.app.palmMenu.getStateSnapshot().submenuOpen,
    };

    // Re-open Level 2 (`tools`), then pinch `back` (-68.3 deg, r=83) -> returns to Level 1
    const snap1 = window.app.palmMenu.getStateSnapshot();
    const scale = snap1.layout.scale;
    const c = snap1.layout.centerLeft;
    const radTools = (60 * Math.PI) / 180;
    const toolsPt = { x: c.x + 83 * scale * Math.cos(radTools), y: c.y + 83 * scale * Math.sin(radTools) };
    const hoverT = t.makeHand({ cx: 600, cy: 780, palmUp: false, open: false, pinching: false, tipTarget: toolsPt });
    const pinchT = t.makeHand({ cx: 600, cy: 780, palmUp: false, open: false, pinching: true, tipTarget: toolsPt });
    t.sendHands([leftHand, hoverT], 6500, ['Left', 'Right']);
    t.sendHands([leftHand, pinchT], 6550, ['Left', 'Right']);
    const reopenedL2 = window.app.palmMenu.getStateSnapshot().submenuOpen;

    const radBack = (-68.3 * Math.PI) / 180;
    const backPt = { x: c.x + 83 * scale * Math.cos(radBack), y: c.y + 83 * scale * Math.sin(radBack) };
    const hoverB = t.makeHand({ cx: 600, cy: 640, palmUp: false, open: false, pinching: false, tipTarget: backPt });
    const pinchB = t.makeHand({ cx: 600, cy: 640, palmUp: false, open: false, pinching: true, tipTarget: backPt });
    t.sendHands([leftHand, hoverB], 7250, ['Left', 'Right']);
    t.sendHands([leftHand, pinchB], 7300, ['Left', 'Right']);
    const afterBackWedge = window.app.palmMenu.getStateSnapshot().submenuOpen;

    return { afterFist, stillOpenWhileHeld, afterReopenHand, reopenedL2, afterBackWedge };
  });
  assert.equal(fistBackRes.afterFist.open, true, 'Left fist at Level 2 must keep menu open');
  assert.equal(fistBackRes.afterFist.submenu, false, 'Left fist at Level 2 must step back to Level 1');
  assert.equal(fistBackRes.stillOpenWhileHeld, true, 'Held fist must stay latched on Level 1 until opened');
  assert.equal(fistBackRes.afterReopenHand.open, true, 'Re-opening Left palm must stay open on Level 1');
  assert.equal(fistBackRes.reopenedL2, true, 'tools must open Level 2 again');
  assert.equal(fistBackRes.afterBackWedge, false, 'Pinching back wedge must return to Level 1');

  // 5. Dwell Level 1 `explode` (-60 deg, r=83) -> toggles once and stays steady (no continuous re-toggle!).
  const explodeRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const snap = window.app.palmMenu.getStateSnapshot();
    const scale = snap.layout.scale;
    const c = snap.layout.centerLeft;
    const rad = (-60 * Math.PI) / 180;
    const tipTarget = {
      x: c.x + 83 * scale * Math.cos(rad),
      y: c.y + 83 * scale * Math.sin(rad),
    };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const ptrNeutral = t.makeHand({ cx: 640, cy: 740, palmUp: false, open: false, pinching: false, tipTarget: { x: c.x + 150, y: c.y } });
    const ptrHover = t.makeHand({ cx: 600, cy: 700, palmUp: false, open: false, pinching: false, tipTarget });
    t.sendHands([leftHand, ptrNeutral], 7900, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 8000, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 8300, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 8550, ['Left', 'Right']);
    const explodedFirst = window.app.explodedView.isExploded;
    // Hold stationary another 1.1s -> must NOT re-toggle!
    t.sendHands([leftHand, ptrHover], 9100, ['Left', 'Right']);
    t.sendHands([leftHand, ptrHover], 9650, ['Left', 'Right']);
    const explodedAfterHold = window.app.explodedView.isExploded;
    const dock = document.querySelector('.action-buttons');
    return {
      explodedFirst,
      explodedAfterHold,
      dockDisplay: dock ? getComputedStyle(dock).display : null,
    };
  });
  assert.equal(explodeRes.explodedFirst, true, 'Dwelling explode sector must toggle explodedView.isExploded');
  assert.equal(explodeRes.explodedAfterHold, true, 'Holding finger after dwell-click must NOT bounce-toggle explodedView');
  assert.equal(explodeRes.dockDisplay, 'none', 'Classic .action-buttons dock must stay permanently hidden in stereo mode');

  // 6. Rotate/turn left palm down (score < 0) >= 320ms -> closes menu cleanly.
  const closeRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const palmDown = t.makeHand({ cx: 400, cy: 700, palmUp: false, open: true });
    t.sendHands([palmDown], 9800, ['Left']);
    t.sendHands([palmDown], 10160, ['Left']);
    return {
      isOpen: window.app.palmMenu.isOpen(),
      layerHidden: document.getElementById('palm-radial-layer')?.hidden,
    };
  });
  assert.equal(closeRes.isOpen, false, 'Turning palm down >= 320ms must close palmMenu');
  assert.equal(closeRes.layerHidden, true, '#palm-radial-layer must be hidden after close');

  // 7. Pin & Drag Menu Hub + Flip-Left-Hand to Close even while pinned.
  const tritonUxRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const rightIdle = t.makeHand({ cx: 650, cy: 760, palmUp: false, open: false, tipTarget: { x: 640, y: 740 } });

    t.sendHands([], 10300, []);
    t.sendHands([leftHand, rightIdle], 10400, ['Left', 'Right']);
    t.sendHands([leftHand, rightIdle], 10570, ['Left', 'Right']);
    t.sendHands([leftHand, rightIdle], 10740, ['Left', 'Right']);
    const reopened = window.app.palmMenu.isOpen();

    // Pinch-tap hub at layout.centerLeft to pin menu
    const cHub = window.app.palmMenu.getStateSnapshot().layout.centerLeft;
    const hubHover = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: false, tipTarget: cHub });
    const hubPinch = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: true, tipTarget: cHub });
    t.sendHands([leftHand, hubHover], 11450, ['Left', 'Right']);
    t.sendHands([leftHand, hubPinch], 11500, ['Left', 'Right']);
    t.sendHands([leftHand, hubHover], 11590, ['Left', 'Right']);
    const pinnedOk = window.app.palmMenu.isPinned();

    // Now pinned: aim at layout.centerLeft, pinch-start, drag (+70, -35), release -> stays pinned at shifted position
    const snapBefore = window.app.palmMenu.getStateSnapshot();
    const cBefore = snapBefore.layout.centerLeft;
    const dragHover = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: false, tipTarget: { x: cBefore.x, y: cBefore.y } });
    const dragStart = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: true, tipTarget: { x: cBefore.x, y: cBefore.y } });
    const dragMid = t.makeHand({ cx: 650, cy: 690, palmUp: false, open: false, pinching: true, tipTarget: { x: cBefore.x + 70, y: cBefore.y - 35 } });
    const dragEnd = t.makeHand({ cx: 650, cy: 690, palmUp: false, open: false, pinching: false, tipTarget: { x: cBefore.x + 70, y: cBefore.y - 35 } });
    t.sendHands([leftHand, dragHover], 12250, ['Left', 'Right']);
    t.sendHands([leftHand, dragStart], 12300, ['Left', 'Right']);
    t.sendHands([leftHand, dragMid], 12380, ['Left', 'Right']);
    t.sendHands([leftHand, dragEnd], 12450, ['Left', 'Right']);
    const snapAfter = window.app.palmMenu.getStateSnapshot();
    const pinnedAfterDrag = window.app.palmMenu.isPinned();

    // Rotate/flip Left hand palm-down while pinned -> closes cleanly
    const leftFlip = t.makeHand({ ...anchor, palmUp: false, open: true, pinching: false });
    t.sendHands([leftFlip], 12550, ['Left']);
    t.sendHands([leftFlip], 12920, ['Left']);
    const openAfterFlip = window.app.palmMenu.isOpen();

    return {
      reopened,
      pinnedOk,
      pinnedAfterDrag,
      dxMoved: snapAfter.leftRect.left - snapBefore.leftRect.left,
      dyMoved: snapAfter.leftRect.top - snapBefore.leftRect.top,
      rightBoundLeftEye: snapAfter.leftRect.right,
      leftBoundRightEye: snapAfter.rightRect.left,
      openAfterFlip,
    };
  });
  assert.equal(tritonUxRes.reopened, true, 'Menu must reopen cleanly for Triton UX test');
  assert.equal(tritonUxRes.pinnedOk, true, 'Pinch-tapping hub must pin menu');
  assert.equal(tritonUxRes.pinnedAfterDrag, true, 'Dragging pinned hub must keep menu pinned');
  assert(tritonUxRes.dxMoved > 20, `Dragged hub must shift right (>20px), got ${tritonUxRes.dxMoved}`);
  assert(tritonUxRes.dyMoved < -10, `Dragged hub must shift up (<-10px), got ${tritonUxRes.dyMoved}`);
  assert(tritonUxRes.rightBoundLeftEye < 1707 / 2 && tritonUxRes.leftBoundRightEye > 1707 / 2, 'Dragged menu must stay inside stereo eye bounds');
  assert.equal(tritonUxRes.openAfterFlip, false, 'Turning Left palm down >= 320ms must close even pinned menu');

  console.log('PASS Browser E2E: stereo paged palm launcher swaps Level 1 <-> Level 2 in place, fist steps back, palm-flip closes, drags hub, and permanently hides classic dock.');

  // 8. Real-camera stereo FOV reachability, Left-Eye/Right-Eye 3D picking, temporal smoothing, and root-fist stability
  const fovReport = await page.evaluate(async () => {
    const { ARHandTracker } = await import('/hands.js?v=8');
    const canvas = document.getElementById('hand-skeleton-canvas');
    const video = document.getElementById('ar-camera-feed');
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width || window.innerWidth);
    canvas.height = Math.round(rect.height || (window.innerHeight - 48));
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 });
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 });

    const tracker = new ARHandTracker(video, canvas, { embeddedGpu: true });
    const makeNorm = (px, py) => Array.from({ length: 21 }, (_, idx) => ({
      x: px + ((idx % 5) - 2) * 0.012,
      y: py - Math.floor(idx / 5) * 0.02,
      z: 0,
    }));
    const rawXs = [];
    const smoothXs = [];
    for (let i = 0; i < 14; i += 1) {
      const jitter = (i % 2 === 0 ? 1 : -1) * 0.012;
      const lx = 0.34 + jitter;
      rawXs.push(lx);
      const l = makeNorm(lx, 0.56);
      const r = makeNorm(0.68 - jitter, 0.52);
      const res = i % 2 === 0
        ? { landmarks: [l, r], handedness: [[{ categoryName: 'Left', score: 0.94 }], [{ categoryName: 'Right', score: 0.95 }]] }
        : { landmarks: [r, l], handedness: [[{ categoryName: 'Right', score: 0.95 }], [{ categoryName: 'Left', score: 0.94 }]] };
      const out = tracker._smoothDetections(res, 2000 + i * 33);
      const li = out.handedness.findIndex(h => h[0]?.categoryName === 'Left');
      smoothXs.push(out.landmarks[li][9].x);
      if (i === 13) tracker.drawOverlay(out);
    }
    const rawSpan = Math.max(...rawXs.slice(3)) - Math.min(...rawXs.slice(3));
    const smoothSpan = Math.max(...smoothXs.slice(3)) - Math.min(...smoothXs.slice(3));

    const ctx = canvas.getContext('2d');
    const halfW = Math.floor(canvas.width / 2);
    const lDat = ctx.getImageData(0, 0, halfW - 10, canvas.height).data;
    const rDat = ctx.getImageData(halfW + 10, 0, canvas.width - (halfW + 10), canvas.height).data;
    let leftInk = 0;
    let rightInk = 0;
    for (let i = 3; i < lDat.length; i += 4) if (lDat[i] > 20) leftInk += 1;
    for (let i = 3; i < rDat.length; i += 4) if (rDat[i] > 20) rightInk += 1;

    // Stereo 3D eye picking check via stereoWarp.screenToEyeRayInput
    const cRect = window.app.renderer.domElement.getBoundingClientRect();
    let leftHit = null;
    let rightHit = null;
    for (let x = Math.round(cRect.left + cRect.width * 0.20); x <= cRect.left + cRect.width * 0.36; x += 20) {
      for (let y = Math.round(cRect.top + cRect.height * 0.32); y <= cRect.top + cRect.height * 0.68; y += 20) {
        window.app.picker.move(x, y);
        const h = window.app.picker.update();
        if (h) { leftHit = h.name; break; }
      }
      if (leftHit) break;
    }
    for (let x = Math.round(cRect.left + cRect.width * 0.62); x <= cRect.left + cRect.width * 0.80; x += 20) {
      for (let y = Math.round(cRect.top + cRect.height * 0.32); y <= cRect.top + cRect.height * 0.68; y += 20) {
        window.app.picker.move(x, y);
        const h = window.app.picker.update();
        if (h) { rightHit = h.name; break; }
      }
      if (rightHit) break;
    }
    window.app.picker.move(-9999, -9999);
    window.app.picker.update();

    // Open menu at comfortable camera norm (0.34, 0.56), verify L1 sectors lie inside FOV & root fist stays open
    const t = window.__palmTest;
    const palmProj = tracker.projectLandmark({ x: 0.34, y: 0.56 });
    const anchor = { cx: palmProj.x, cy: palmProj.y + rect.top };
    const leftOpen = t.makeHand({ ...anchor, palmUp: true, open: true });
    t.sendHands([leftOpen], 13200, ['Left']);
    t.sendHands([leftOpen], 13600, ['Left']);
    const l1Sectors = [...document.querySelectorAll('.palm-sector[data-action]')]
      .filter(el => ['explode', 'xray', 'library', 'reset', 'tools'].includes(el.dataset.action))
      .filter(el => el.getBoundingClientRect().left < window.innerWidth / 2)
      .map(el => {
        const r = el.getBoundingClientRect();
        return tracker.unprojectScreenPoint(r.left + r.width / 2, r.top + r.height / 2, rect.top);
      });
    const leftFist = t.makeHand({ ...anchor, palmUp: true, open: false, pinching: false });
    t.sendHands([leftFist], 13800, ['Left']);
    t.sendHands([leftFist], 14100, ['Left']);
    const stayedOpenOnRootFist = window.app.palmMenu.isOpen();
    const palmDown = t.makeHand({ ...anchor, palmUp: false, open: true });
    t.sendHands([palmDown], 14300, ['Left']);
    t.sendHands([palmDown], 14650, ['Left']);
    const closedOnFlip = !window.app.palmMenu.isOpen();

    return { rawSpan, smoothSpan, leftInk, rightInk, leftHit, rightHit, l1Sectors, stayedOpenOnRootFist, closedOnFlip };
  });
  assert.ok(fovReport.smoothSpan < fovReport.rawSpan * 0.65, `Expected smoothing <0.65 raw (${fovReport.smoothSpan} vs ${fovReport.rawSpan})`);
  assert.ok(fovReport.leftInk > 80 && fovReport.rightInk > 80, `Expected dual-eye hand skeleton ink (${fovReport.leftInk}, ${fovReport.rightInk})`);
  assert.ok(fovReport.leftHit && fovReport.rightHit, `Expected stereo eye raycast hits in both eyes (${fovReport.leftHit}, ${fovReport.rightHit})`);
  assert.equal(fovReport.l1Sectors.length, 5, 'Expected 5 Left-Eye L1 sectors for FOV reachability');
  for (const p of fovReport.l1Sectors) {
    assert.ok(p.x >= 0.05 && p.x <= 0.95 && p.y >= 0.05 && p.y <= 0.95, `Sector unreachable in camera FOV: (${p.x}, ${p.y})`);
  }
  assert.equal(fovReport.stayedOpenOnRootFist, true, 'Fist while already on Level 1 must stay stably open');
  assert.equal(fovReport.closedOnFlip, true, 'Rotating Left palm down must close menu cleanly');
  console.log(`PASS Stereo FOV + Smoothing + Stereo Raycast (${fovReport.leftHit}/${fovReport.rightHit}) + Root-Fist stability.`);
}

async function main() {
  runUnitChecks();
  const server = await startTempServer();
  let browser;
  const pageErrors = [];
  const consoleErrors = [];
  try {
    try {
      browser = await chromium.launch({ channel: 'msedge', headless: true });
    } catch {
      browser = await chromium.launch({ headless: true });
    }
    const page = await browser.newPage({ viewport: { width: 1707, height: 960 } });
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    await page.route('https://fonts.gstatic.com/**', route => route.fulfill({ contentType: 'font/woff2', body: '' }));
    page.on('pageerror', err => pageErrors.push(err.message));
    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    await page.goto(`http://127.0.0.1:${server.port}/?stereo=1&glasses=1&top=48`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await testPalmMenu(page);
    await page.close();

    // Desktop non-regression check on / (1440x900)
    const desktopPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktopPage.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    await desktopPage.route('https://fonts.gstatic.com/**', route => route.fulfill({ contentType: 'font/woff2', body: '' }));
    desktopPage.on('pageerror', err => pageErrors.push(`desktop: ${err.message}`));
    desktopPage.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(`desktop: ${msg.text()}`);
    });
    await desktopPage.goto(`http://127.0.0.1:${server.port}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await desktopPage.waitForFunction(
      () => document.querySelector('#model-status')?.dataset.state === 'ready',
      null,
      { timeout: 30000 },
    );
    await desktopPage.evaluate(async () => {
      const src = document.querySelector('script[type="module"][src*="app.js"]')?.getAttribute('src') || 'app.js';
      window.app = await import(src.startsWith('/') ? src : `/${src}`);
    });
    const desktopState = await desktopPage.evaluate(() => {
      const dock = document.querySelector('.action-buttons');
      return {
        palmLauncherClass: document.body.classList.contains('palm-launcher-mode'),
        palmEnabled: window.app.palmMenu.isEnabled(),
        dockDisplay: dock ? getComputedStyle(dock).display : null,
        partsCount: window.app.modelParts.length,
      };
    });
    assert.equal(desktopState.palmLauncherClass, false, 'Desktop / must not force palm-launcher-mode');
    assert.equal(desktopState.palmEnabled, false, 'Desktop / must keep palmMenu disabled by default');
    assert.notEqual(desktopState.dockDisplay, 'none', 'Desktop / must keep .action-buttons dock visible');
    assert.equal(desktopState.partsCount, 5, 'Desktop / must load all 5 robot parts');
    console.log('PASS Desktop non-regression: palmMenu disabled and classic dock + 5 parts intact on /.');

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join(' | ')}`);
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

const isEntry = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isEntry) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

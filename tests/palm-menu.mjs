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
  const mirror = palmUp ? 1 : -1;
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
        const mirror = palmUp ? 1 : -1;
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

  // 3. Aim at Ring 1 `tools` (+60 deg, r=83) and pinch -> opens Ring 2.
  const toolsSnap = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const scale = window.app.palmMenu.getStateSnapshot().layout.scale;
    const rad = (60 * Math.PI) / 180;
    const tipTarget = {
      x: anchor.cx + 83 * scale * Math.cos(rad),
      y: anchor.cy + 83 * scale * Math.sin(rad),
    };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const ptrHover = t.makeHand({ cx: 600, cy: 780, palmUp: false, open: false, pinching: false, tipTarget });
    const ptrPinch = t.makeHand({ cx: 600, cy: 780, palmUp: false, open: false, pinching: true, tipTarget });
    t.sendHands([leftHand, ptrHover], 3550, ['Left', 'Right']);
    t.sendHands([leftHand, ptrPinch], 3600, ['Left', 'Right']);
    return window.app.palmMenu.getStateSnapshot();
  });
  assert.equal(toolsSnap.submenuOpen, true, 'Pinching tools must open concentric Ring 2');
  assert(
    toolsSnap.leftRect.right < 1707 / 2 && toolsSnap.rightRect.left > 1707 / 2,
    'Concentric Ring 2 must still stay within stereo eye bounds',
  );

  // 4. Aim at Ring 1 `explode` (-60 deg, r=83) and pinch -> toggles explodedView.isExploded.
  const explodeRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const scale = window.app.palmMenu.getStateSnapshot().layout.scale;
    const rad = (-60 * Math.PI) / 180;
    const tipTarget = {
      x: anchor.cx + 83 * scale * Math.cos(rad),
      y: anchor.cy + 83 * scale * Math.sin(rad),
    };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const ptrHover = t.makeHand({ cx: 600, cy: 700, palmUp: false, open: false, pinching: false, tipTarget });
    const ptrPinch = t.makeHand({ cx: 600, cy: 700, palmUp: false, open: false, pinching: true, tipTarget });
    t.sendHands([leftHand, ptrHover], 4300, ['Left', 'Right']);
    t.sendHands([leftHand, ptrPinch], 4350, ['Left', 'Right']);
    return {
      isExploded: window.app.explodedView.isExploded,
      snap: window.app.palmMenu.getStateSnapshot(),
    };
  });
  assert.equal(explodeRes.isExploded, true, 'Pinching explode sector must toggle explodedView.isExploded');

  // 5. Aim at Ring 2 `dock-toggle` (+70 deg, r=155) and pinch -> unhides classic .action-buttons dock.
  const dockRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const scale = window.app.palmMenu.getStateSnapshot().layout.scale;
    const rad = (70 * Math.PI) / 180;
    const tipTarget = {
      x: anchor.cx + 155 * scale * Math.cos(rad),
      y: anchor.cy + 155 * scale * Math.sin(rad),
    };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const ptrHover = t.makeHand({ cx: 620, cy: 820, palmUp: false, open: false, pinching: false, tipTarget });
    const ptrPinch = t.makeHand({ cx: 620, cy: 820, palmUp: false, open: false, pinching: true, tipTarget });
    t.sendHands([leftHand, ptrHover], 5050, ['Left', 'Right']);
    t.sendHands([leftHand, ptrPinch], 5100, ['Left', 'Right']);
    const dock = document.querySelector('.action-buttons');
    return {
      dockVisibleClass: document.body.classList.contains('palm-dock-visible'),
      dockDisplay: dock ? getComputedStyle(dock).display : null,
    };
  });
  assert.equal(dockRes.dockVisibleClass, true, 'Pinching dock-toggle must add palm-dock-visible');
  assert.notEqual(dockRes.dockDisplay, 'none', 'Classic .action-buttons dock must be visible after dock-toggle');

  // 6. Turn left palm down (score < 0) for >500ms -> closes menu cleanly.
  const closeRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const palmDown = t.makeHand({ cx: 400, cy: 700, palmUp: false, open: true });
    t.sendHands([palmDown], 5500, ['Left']);
    t.sendHands([palmDown], 5800, ['Left']);
    t.sendHands([palmDown], 6100, ['Left']);
    return {
      isOpen: window.app.palmMenu.isOpen(),
      layerHidden: document.getElementById('palm-radial-layer')?.hidden,
    };
  });
  assert.equal(closeRes.isOpen, false, 'Turning palm down > 450ms must close palmMenu');
  assert.equal(closeRes.layerHidden, true, '#palm-radial-layer must be hidden after close');

  // 7. Pin & Drag Menu Hub + Visual Haptics + Left Fist-to-Close while pinned.
  const tritonUxRes = await page.evaluate(() => {
    const t = window.__palmTest;
    const anchor = { cx: 400, cy: 700 };
    const leftHand = t.makeHand({ ...anchor, palmUp: true, open: true });
    const rightIdle = t.makeHand({ cx: 650, cy: 760, palmUp: false, open: false, tipTarget: { x: 640, y: 740 } });

    t.sendHands([], 6200, []);
    t.sendHands([leftHand, rightIdle], 6300, ['Left', 'Right']);
    t.sendHands([leftHand, rightIdle], 6470, ['Left', 'Right']);
    t.sendHands([leftHand, rightIdle], 6640, ['Left', 'Right']);
    const reopened = window.app.palmMenu.isOpen();

    // Pinch-tap hub to pin menu
    const hubHover = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: false, tipTarget: { x: anchor.cx, y: anchor.cy } });
    const hubPinch = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: true, tipTarget: { x: anchor.cx, y: anchor.cy } });
    t.sendHands([leftHand, hubHover], 7360, ['Left', 'Right']);
    t.sendHands([leftHand, hubPinch], 7410, ['Left', 'Right']);
    t.sendHands([leftHand, hubHover], 7500, ['Left', 'Right']);
    const pinnedOk = window.app.palmMenu.isPinned();

    // Now pinned: aim at layout.centerLeft, pinch-start, drag (+70, -35), release -> stays pinned at shifted position
    const snapBefore = window.app.palmMenu.getStateSnapshot();
    const cBefore = snapBefore.layout.centerLeft;
    const dragHover = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: false, tipTarget: { x: cBefore.x, y: cBefore.y } });
    const dragStart = t.makeHand({ cx: 600, cy: 720, palmUp: false, open: false, pinching: true, tipTarget: { x: cBefore.x, y: cBefore.y } });
    const dragMid = t.makeHand({ cx: 650, cy: 690, palmUp: false, open: false, pinching: true, tipTarget: { x: cBefore.x + 70, y: cBefore.y - 35 } });
    const dragEnd = t.makeHand({ cx: 650, cy: 690, palmUp: false, open: false, pinching: false, tipTarget: { x: cBefore.x + 70, y: cBefore.y - 35 } });
    t.sendHands([leftHand, dragHover], 8150, ['Left', 'Right']);
    t.sendHands([leftHand, dragStart], 8200, ['Left', 'Right']);
    t.sendHands([leftHand, dragMid], 8280, ['Left', 'Right']);
    t.sendHands([leftHand, dragEnd], 8350, ['Left', 'Right']);
    const snapAfter = window.app.palmMenu.getStateSnapshot();
    const pinnedAfterDrag = window.app.palmMenu.isPinned();

    // Left Fist-to-Close while still pinned
    const leftFist = t.makeHand({ ...anchor, palmUp: true, open: false, pinching: false });
    t.sendHands([leftFist], 8500, ['Left']);
    t.sendHands([leftFist], 8720, ['Left']);
    const openAfterFist = window.app.palmMenu.isOpen();

    return {
      reopened,
      pinnedOk,
      pinnedAfterDrag,
      dxMoved: snapAfter.leftRect.left - snapBefore.leftRect.left,
      dyMoved: snapAfter.leftRect.top - snapBefore.leftRect.top,
      rightBoundLeftEye: snapAfter.leftRect.right,
      leftBoundRightEye: snapAfter.rightRect.left,
      openAfterFist,
    };
  });
  assert.equal(tritonUxRes.reopened, true, 'Menu must reopen cleanly for Triton UX test');
  assert.equal(tritonUxRes.pinnedOk, true, 'Pinch-tapping hub must pin menu');
  assert.equal(tritonUxRes.pinnedAfterDrag, true, 'Dragging pinned hub must keep menu pinned');
  assert(tritonUxRes.dxMoved > 20, `Dragged hub must shift right (>20px), got ${tritonUxRes.dxMoved}`);
  assert(tritonUxRes.dyMoved < -10, `Dragged hub must shift up (<-10px), got ${tritonUxRes.dyMoved}`);
  assert(tritonUxRes.rightBoundLeftEye < 1707 / 2 && tritonUxRes.leftBoundRightEye > 1707 / 2, 'Dragged menu must stay inside stereo eye bounds');
  assert.equal(tritonUxRes.openAfterFist, false, 'Holding tight Left fist >= 180ms must close pinned menu');

  console.log('PASS Browser E2E: stereo concentric 2-ring palm launcher opens, aims Ring 1 & Ring 2, drags hub, fist-closes, toggles dock, and closes cleanly.');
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

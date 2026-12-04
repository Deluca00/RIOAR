import * as THREE from 'three';
import { getOpenness, isPinching, isPointing } from './gestures.js';

const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// MediaPipe's camera-space roll is mirrored between anatomical hands in the
// glasses passthrough view.  Keep the left-hand convention intact, but invert
// the right wrist so a physical clockwise/counter-clockwise twist has the
// same object-rotation direction from either hand.
export function supportRollForSide(roll, side) {
  return side === 'Right' ? -roll : roll;
}

// Air interaction never raycasts. Selection/pinch-grab remains in hand-controls.
export function createAirGestures({ project, rotation, zoom, status }) {
  let previous = null;
  let poses = null;
  let rawPoses = null;
  let velocity = { x: 0, y: 0 };
  let coast = 0;
  let quiet = 0;
  let active = false;
  let signature = '';
  const palm = hand => {
    const points = [0, 5, 9, 13, 17].map(i => project(hand[i]));
    return { x: points.reduce((s, p) => s + p.x, 0) / 5,
      y: points.reduce((s, p) => s + p.y, 0) / 5 };
  };
  function classify(hands) {
    if (hands.every(h => getOpenness(h) < 0.13 && !isPointing(h))) return 'BRAKE';
    const cupped = hands.every(h => !isPinching(h) && !isPointing(h) &&
      getOpenness(h) >= 0.13 && getOpenness(h) < 0.72);
    const bound = rotation.bounds();
    const points = hands.map(palm);
    const centre = { x: points.reduce((s, p) => s + p.x, 0) / points.length,
      y: points.reduce((s, p) => s + p.y, 0) / points.length };
    if (cupped && (poses || (bound && centre.y > bound.y + 15 &&
      Math.abs(centre.x - bound.x) < Math.max(140, bound.width * 0.3)))) return 'SUPPORT';
    if (hands.length >= 2) return 'DUAL';
    return !isPinching(hands[0]) && getOpenness(hands[0]) > 0.72 ? 'SWIPE' : null;
  }
  function stop() {
    previous = poses = rawPoses = null;
    velocity = { x: 0, y: 0 };
    coast = quiet = 0;
    active = false;
    signature = '';
    rotation.end();
  }
  function release() {
    const fling = active && !poses && Math.hypot(velocity.x, velocity.y) > 240;
    previous = poses = rawPoses = null;
    active = false;
    coast = fling ? 1.2 : 0;
    if (!fling) stop();
  }
  function orientation(hand, world, side = '') {
    const wrist = project(hand[0]);
    const middle = project(hand[9]);
    const points = world?.length >= 21 && world.every(p => [p.x, p.y, p.z].every(Number.isFinite)) ? world : hand;
    const w = points[0], m = points[9], a = points[5], b = points[17];
    // Roll uses the mirrored viewport; depth angles prefer metric world landmarks.
    return { roll: supportRollForSide(Math.atan2(middle.x - wrist.x, wrist.y - middle.y), side),
      pitch: Math.atan2((m.z || 0) - (w.z || 0), Math.hypot(m.x - w.x, m.y - w.y)),
      yaw: Math.atan2(((b.z || 0) - (a.z || 0)) * Math.sign(b.x - a.x || 1),
        Math.hypot(b.x - a.x, b.y - a.y)) };
  }
  function update(hands, results, dt, mode) {
    coast = quiet = 0;
    active = true;
    if (mode === 'BRAKE') {
      stop();
      status('ĐÃ DỪNG XOAY · XÒE TAY ĐỂ XOAY TIẾP');
      return;
    }
    // Match by handedness when available. Sorting also handles detector index swaps.
    const entries = hands.map(hand => {
      const index = results.landmarks.indexOf(hand);
      return { hand, point: palm(hand), world: results.worldLandmarks?.[index],
        id: results.handedness?.[index]?.[0]?.categoryName || '' };
    }).sort((a, b) => a.id && b.id ? a.id.localeCompare(b.id) : a.point.x - b.point.x);
    const nextSignature = entries.map(e => e.id).join('|') + ':' + mode + ':' + entries.length;
    if (nextSignature !== signature) { previous = poses = rawPoses = null; velocity = { x: 0, y: 0 }; }
    signature = nextSignature;
    if (mode === 'SUPPORT') {
      const current = entries.map(e => orientation(e.hand, e.world, e.id));
      const stationary = rawPoses && current.every((pose, i) =>
        Math.hypot(...Object.keys(pose).map(axis => angleDelta(pose[axis], rawPoses[i][axis]))) < 0.002);
      if (stationary) poses = current;
      if (poses) {
        const delta = { pitch: 0, yaw: 0, roll: 0 };
        for (let i = 0; i < current.length; i++) {
          for (const axis of Object.keys(delta)) delta[axis] += angleDelta(current[i][axis], poses[i][axis]) / current.length;
        }
        const magnitude = Math.hypot(delta.pitch, delta.yaw, delta.roll);
        if (magnitude > 0.008 && magnitude < 0.5) {
          const alpha = 1 - Math.exp(-20 * dt);
          rotation.apply(new THREE.Quaternion().setFromEuler(new THREE.Euler(
            -delta.pitch * alpha, delta.yaw * alpha, -delta.roll * alpha, 'YXZ')));
          for (let i = 0; i < current.length; i++) for (const axis of Object.keys(delta)) {
            poses[i][axis] += angleDelta(current[i][axis], poses[i][axis]) * alpha;
          }
        } else if (magnitude >= 0.5) poses = current; // Reject tracking flips.
      } else poses = current;
      rawPoses = current;
      velocity = { x: 0, y: 0 };
      status('ĐANG ĐỠ: XOAY CỔ TAY ĐỂ XOAY VẬT · GIỮ YÊN ĐỂ DỪNG');
      return;
    }
    poses = null;
    const current = { x: entries.reduce((s, e) => s + e.point.x, 0) / entries.length,
      y: entries.reduce((s, e) => s + e.point.y, 0) / entries.length,
      gap: entries.length === 2 ? Math.hypot(entries[0].point.x - entries[1].point.x,
        entries[0].point.y - entries[1].point.y) : 0 };
    if (previous) {
      const dx = current.x - previous.x, dy = current.y - previous.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 0.9 || distance > 120) velocity = { x: 0, y: 0 };
      else {
        const alpha = 1 - Math.exp(-22 * dt);
        velocity.x += (THREE.MathUtils.clamp(dx / dt, -900, 900) - velocity.x) * alpha;
        velocity.y += (THREE.MathUtils.clamp(dy / dt, -900, 900) - velocity.y) * alpha;
        rotation.swipe(velocity.x * dt, velocity.y * dt);
      }
      if (mode === 'DUAL' && current.gap > 60 && previous.gap > 60 && Math.abs(current.gap - previous.gap) > 1) {
        zoom(Math.exp(THREE.MathUtils.clamp(Math.log(previous.gap / current.gap), -0.08, 0.08)));
      }
    }
    previous = current;
    status(mode === 'DUAL' ? 'HAI TAY: RÊ ĐỂ XOAY · TÁCH/CHỤM ĐỂ ZOOM · GIỮ YÊN ĐỂ DỪNG'
      : 'VẪY TAY ĐỂ XOAY · GIỮ YÊN/NẮM TAY ĐỂ DỪNG · VÚT RỒI RÚT TAY ĐỂ THẢ TRÔI');
  }
  function tick(dt) {
    dt = Math.max(0, Math.min(dt, 0.05));
    quiet += dt;
    if (active && quiet > 0.55) stop(); // A stalled tracker is not a deliberate fling.
    if (coast <= 0) return;
    const decay = Math.exp(-3.8 * dt);
    rotation.swipe(velocity.x * (1 - decay) / 3.8, velocity.y * (1 - decay) / 3.8);
    velocity.x *= decay; velocity.y *= decay;
    coast -= dt;
    status('ĐANG QUAY CHẬM DẦN · ĐƯA TAY VÀO GIỮ YÊN HOẶC NẮM TAY ĐỂ DỪNG');
    if (coast <= 0 || Math.hypot(velocity.x, velocity.y) < 12) {
      stop(); status('ĐÃ DỪNG · ĐƯA TAY VÀO ĐỂ TƯƠNG TÁC');
    }
  }
  return { classify, update, stop, release, tick, get coasting() { return coast > 0; } };
}

import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAirGestures } from '../public/air-gestures.js';

export function testAirDepth() {
  const hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6, z: 0 }));
  hand[0] = { x: 0.5, y: 0.8, z: 0 };
  hand[5] = { x: 0.4, y: 0.6, z: 0 };
  hand[9] = { x: 0.5, y: 0.6, z: 0 };
  hand[17] = { x: 0.6, y: 0.6, z: 0 };
  for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)]) {
    const output = new THREE.Quaternion();
    const rotation = { apply: q => output.premultiply(q), end() {}, bounds: () => null };
    const air = createAirGestures({ project: p => ({ x: (1 - p.x) * 1000, y: p.y * 1000 }),
      rotation, zoom() {}, status() {} });
    const hands = [structuredClone(hand), structuredClone(hand)];
    for (let i = 0; i <= 15; i++) {
      const world = [1, -1].map(sign => hand.map(p => {
        const v = new THREE.Vector3((p.x - 0.5) * sign, p.y - 0.7, p.z).applyAxisAngle(axis, i * 0.02);
        return { x: v.x, y: v.y, z: v.z };
      }));
      air.update(hands, { landmarks: hands, worldLandmarks: world,
        handedness: [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]] }, 1 / 30, 'SUPPORT');
    }
    assert(output.angleTo(new THREE.Quaternion()) > 0.2, 'Mirrored hands must reinforce wrist tilt, not cancel');
  }
  function travel(fps) {
    let distance = 0;
    const air = createAirGestures({ project: p => ({ x: p.x * 1000, y: p.y * 1000 }),
      rotation: { swipe: x => { distance += x; }, end() {}, bounds: () => null }, zoom() {}, status() {} });
    for (let i = 0; i <= fps; i++) {
      const hands = [hand.map(p => ({ ...p, x: p.x + i * 0.3 / fps }))];
      air.update(hands, { landmarks: hands }, 1 / fps, 'SWIPE');
    }
    air.release();
    for (let i = 0; i < fps * 2; i++) air.tick(1 / fps);
    return distance;
  }
  assert(Math.abs(travel(30) - travel(60)) < 6, 'Swipe plus fling should not depend on frame rate');
  console.log('PASS Air depth: both mirrored wrists pitch/yaw together; 30/60 fps motion stays consistent.');
}

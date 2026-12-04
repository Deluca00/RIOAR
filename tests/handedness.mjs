import assert from 'node:assert/strict';
import { createHandednessStabilizer } from '../public/handedness-stabilizer.js';
import { isRightWristTwisted } from '../public/hand-recenter.js';

function makeHand({ cx = 0.68, cy = 0.55, backOfRightOrLeftPalm = false, tiltRad = 0, scale = 0.14 } = {}) {
  // In normalized [0..1] glasses POV:
  // If backOfRightOrLeftPalm=true: index MCP on left (-x), pinky on right (+x) -> getLeftPalmFacingScore > 0
  // If backOfRightOrLeftPalm=false (Right Palm facing eyes): index MCP on right (+x), pinky on left (-x) -> score < 0
  const mirror = backOfRightOrLeftPalm ? -1 : 1;
  const pts = Array.from({ length: 21 }, () => [0, 0]);
  pts[0] = [0, 0.55];
  pts[5] = [0.28 * mirror, -0.15];
  pts[9] = [0, -0.2];
  pts[13] = [-0.1 * mirror, -0.15];
  pts[17] = [-0.22 * mirror, -0.12];
  pts[1] = [0.22 * mirror, 0.25];
  pts[2] = [0.36 * mirror, 0.08];
  pts[3] = [0.46 * mirror, -0.08];
  pts[4] = [0.56 * mirror, -0.24];
  for (const [b, dx] of [[5, 0.28 * mirror], [9, 0], [13, -0.1 * mirror], [17, -0.22 * mirror]]) {
    pts[b + 1] = [dx * 1.02, -0.45];
    pts[b + 2] = [dx * 1.04, -0.72];
    pts[b + 3] = [dx * 1.06, -0.95];
  }
  const cos = Math.cos(tiltRad);
  const sin = Math.sin(tiltRad);
  return pts.map(([ox, oy]) => ({
    x: cx + (ox * cos - oy * sin) * scale,
    y: cy + (ox * sin + oy * cos) * scale,
    z: 0,
  }));
}

// 1. Handedness stabilizer prevents transient Left <-> Right swap during head turns / oblique lighting
{
  const stab = createHandednessStabilizer({ isGlassesPov: true });
  const lm = makeHand({ cx: 0.72, cy: 0.55, backOfRightOrLeftPalm: false });

  // First 3 stable frames establish locked Right hand track
  for (let i = 0; i < 3; i++) {
    const out = stab.update({
      landmarks: [lm],
      handedness: [[{ categoryName: 'Right', score: 0.92 }]],
    }, 100 + i * 33);
    assert.equal(out.handedness[0][0].categoryName, 'Right');
  }

  // User turns head / twists Right wrist over -> 2D looks like dorsal (+facing), MediaPipe glitches 'Left'
  // for 6 frames (~200ms) while screen position drifts slightly: MUST stay 'Right'!
  for (let i = 0; i < 6; i++) {
    const twisted = makeHand({ cx: 0.71 - i * 0.008, cy: 0.54, backOfRightOrLeftPalm: true });
    const out = stab.update({
      landmarks: [twisted],
      handedness: [[{ categoryName: 'Left', score: 0.84 }]],
    }, 220 + i * 35);
    assert.equal(out.handedness[0][0].categoryName, 'Right', `Frame ${i} should stay locked as Right`);
  }
}

// 2. Two-hand complementary assignment prevents both hands collapsing to same side
{
  const stab = createHandednessStabilizer({ isGlassesPov: true });
  const leftLm = makeHand({ cx: 0.28, cy: 0.60, backOfRightOrLeftPalm: true });
  const rightLm = makeHand({ cx: 0.74, cy: 0.58, backOfRightOrLeftPalm: false });

  stab.update({
    landmarks: [leftLm, rightLm],
    handedness: [[{ categoryName: 'Left', score: 0.95 }], [{ categoryName: 'Right', score: 0.94 }]],
  }, 1000);

  // MediaPipe momentarily reports both as 'Left' during head pan
  const out = stab.update({
    landmarks: [leftLm, rightLm],
    handedness: [[{ categoryName: 'Left', score: 0.88 }], [{ categoryName: 'Left', score: 0.62 }]],
  }, 1040);
  assert.equal(out.handedness[0][0].categoryName, 'Left');
  assert.equal(out.handedness[1][0].categoryName, 'Right');
}

// 3. Clean hand switch after >450ms off-screen adopts the new hand immediately
{
  const stab = createHandednessStabilizer({ isGlassesPov: true });
  const rightLm = makeHand({ cx: 0.72, cy: 0.55, backOfRightOrLeftPalm: false });
  stab.update({ landmarks: [rightLm], handedness: [[{ categoryName: 'Right', score: 0.95 }]] }, 2000);
  stab.update({ landmarks: [], handedness: [] }, 2100);
  const leftLm = makeHand({ cx: 0.30, cy: 0.55, backOfRightOrLeftPalm: true });
  const out = stab.update({ landmarks: [leftLm], handedness: [[{ categoryName: 'Left', score: 0.90 }]] }, 2600);
  assert.equal(out.handedness[0][0].categoryName, 'Left');
}

// 4. Palm-face score is normalized per side: the actual Right palm, not its
// back, must be recognized even with an ordinary in-plane wrist tilt.
{
  const project = p => ({ x: p.x * 1707, y: p.y * 960 });
  const palmFacingRight = makeHand({ cx: 0.7, cy: 0.55, backOfRightOrLeftPalm: false, tiltRad: 35 * Math.PI / 180 });
  assert.equal(
    isRightWristTwisted(palmFacingRight, project, { isGlassesPov: true }),
    true,
    'Actual Right palm facing glasses MUST be recognized, including a 35deg tilt'
  );

  const backOfRightHand = makeHand({ cx: 0.7, cy: 0.55, backOfRightOrLeftPalm: true, tiltRad: 0 });
  assert.equal(
    isRightWristTwisted(backOfRightHand, project, { isGlassesPov: true }),
    false,
    'Back of Right hand must never be mistaken for its palm'
  );
}

console.log('handedness.mjs: 4/4 checks PASS');

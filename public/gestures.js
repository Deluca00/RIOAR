/**
 * Spatial Hand Gesture Classifier for AR Glasses Digital Twin
 * Ported & enhanced from WonderSnap gesture engine
 */

export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_MCP = 5, INDEX_PIP = 6, INDEX_DIP = 7, INDEX_TIP = 8;
export const MIDDLE_MCP = 9, MIDDLE_PIP = 10, MIDDLE_DIP = 11, MIDDLE_TIP = 12;
export const RING_MCP = 13, RING_PIP = 14, RING_DIP = 15, RING_TIP = 16;
export const PINKY_MCP = 17, PINKY_PIP = 18, PINKY_DIP = 19, PINKY_TIP = 20;

export const TIPS = [8, 12, 16, 20];
export const PIPS = [6, 10, 14, 18];
export const MCPS = [5, 9, 13, 17];

export const GESTURE_OPEN = 'OPEN';
export const GESTURE_FIST = 'FIST';
export const GESTURE_POINT = 'POINT';
export const GESTURE_PINCH = 'PINCH';
export const GESTURE_NONE = 'NONE';

// 2D/3D Euclidean distance
export const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist3D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

export const handScale = (lm) => Math.max(dist2D(lm[WRIST], lm[MIDDLE_MCP]), 1e-4);

/**
 * Calculates continuous openness of the hand from 0.0 (tight fist) to 1.0 (wide open)
 */
export function getOpenness(lm) {
  if (!lm || lm.length < 21) return 0;
  const scale = handScale(lm);
  
  // Measure tip distance from wrist relative to hand scale
  let totalRatio = 0;
  for (let i = 0; i < TIPS.length; i++) {
    const tipDist = dist2D(lm[TIPS[i]], lm[WRIST]);
    const ratio = tipDist / scale;
    totalRatio += ratio;
  }
  const avgRatio = totalRatio / TIPS.length;
  
  // Normal closed ratio ~ 0.9 - 1.1, open ratio ~ 1.8 - 2.2
  const minR = 1.05;
  const maxR = 2.0;
  const clamped = Math.max(0, Math.min(1, (avgRatio - minR) / (maxR - minR)));
  return clamped;
}

/**
 * Check if user is pinching (Thumb Tip close to Index Tip)
 */
export function isPinching(lm) {
  if (!lm || lm.length < 21) return false;
  const scale = handScale(lm);
  const pinchDist = dist2D(lm[THUMB_TIP], lm[INDEX_TIP]);
  return (pinchDist / scale) < 0.34;
}

/**
 * Check if user is pointing with index finger (other fingers curled)
 */
export function isPointing(lm) {
  if (!lm || lm.length < 21) return false;
  const scale = handScale(lm);
  
  // Index must be clearly extended
  const indexDist = dist2D(lm[INDEX_TIP], lm[WRIST]);
  const indexPipDist = dist2D(lm[INDEX_PIP], lm[WRIST]);
  const indexExtended = indexDist > indexPipDist * 1.15;
  
  // Middle, ring, pinky must be curled
  const middleCurled = dist2D(lm[MIDDLE_TIP], lm[WRIST]) < dist2D(lm[MIDDLE_MCP], lm[WRIST]) * 1.35;
  const ringCurled = dist2D(lm[RING_TIP], lm[WRIST]) < dist2D(lm[RING_MCP], lm[WRIST]) * 1.35;
  const pinkyCurled = dist2D(lm[PINKY_TIP], lm[WRIST]) < dist2D(lm[PINKY_MCP], lm[WRIST]) * 1.35;
  
  return indexExtended && middleCurled && ringCurled && pinkyCurled && !isPinching(lm);
}

/**
 * Check if hand is a closed fist
 */
export function isFist(lm) {
  if (!lm || lm.length < 21) return false;
  const openness = getOpenness(lm);
  return openness < 0.18;
}

/**
 * Get hand orientation (Roll: angle in camera plane, Pitch: tilt forward/back)
 */
export function getHandOrientation(lm) {
  if (!lm || lm.length < 21) return { roll: 0, pitch: 0, yaw: 0 };
  
  const wrist = lm[WRIST];
  const middle = lm[MIDDLE_MCP];
  
  // Roll: angle between vertical and (wrist -> middle) vector in 2D
  const dx = middle.x - wrist.x;
  const dy = middle.y - wrist.y;
  // dy is downwards in image coordinates (0 at top, 1 at bottom)
  const roll = Math.atan2(dx, -dy); // 0 when fingers point up
  
  // Pitch: approximate based on landmark z
  const dz = (middle.z || 0) - (wrist.z || 0);
  const pitch = Math.atan2(dz, Math.hypot(dx, dy));
  
  return { roll, pitch };
}

/**
 * Classify main static/continuous gesture
 */
export function classifyGesture(lm) {
  if (!lm || lm.length < 21) return GESTURE_NONE;
  
  if (isPinching(lm)) return GESTURE_PINCH;
  if (isPointing(lm)) return GESTURE_POINT;
  if (isFist(lm)) return GESTURE_FIST;
  
  const openness = getOpenness(lm);
  if (openness > 0.65) return GESTURE_OPEN;
  
  return 'NEUTRAL';
}

/**
 * Pose Debouncer to eliminate single-frame glitches
 */
export class GestureDebouncer {
  constructor(holdFrames = 3) {
    this.holdFrames = holdFrames;
    this.reset();
  }

  reset() {
    this.currentGesture = GESTURE_NONE;
    this.candidateGesture = GESTURE_NONE;
    this.candidateCount = 0;
  }
  
  update(rawGesture) {
    if (rawGesture === this.candidateGesture) {
      this.candidateCount++;
      if (this.candidateCount >= this.holdFrames) {
        this.currentGesture = rawGesture;
      }
    } else {
      this.candidateGesture = rawGesture;
      this.candidateCount = 1;
    }
    return this.currentGesture;
  }
}

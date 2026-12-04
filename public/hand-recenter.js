import { getOpenness, isPinching } from './gestures.js';
import { resolvePhysicalSide, getPalmFacingScore } from './palm-menu.js?v=10';

const ENTER_HOLD_MS = 160;
const CHARGE_MS = 700;
const FIRED_FLASH_MS = 900;
const COOLDOWN_MS = 1100;
const MAX_ENTER_SPEED = 260;
const FLIP_ENTER_SCORE = 0.36;
const FLIP_KEEP_SCORE = 0.18;
const MIN_ENTER_OPENNESS = 0.38;
const MIN_KEEP_OPENNESS = 0.28;
const MIN_ENTER_HANDEDNESS = 0.50;
const MIN_KEEP_HANDEDNESS = 0.35;
const ANCHOR_DEADZONE_PX = 14;

function getPalmAnchor(lm, project) {
  const wrist = project(lm[0]);
  const indexMcp = project(lm[5]);
  const midMcp = project(lm[9]);
  const ringMcp = project(lm[13]);
  const pinkyMcp = project(lm[17]);
  return {
    x: (wrist.x + indexMcp.x + midMcp.x + ringMcp.x + pinkyMcp.x) / 5,
    y: (wrist.y + indexMcp.y + midMcp.y + ringMcp.y + pinkyMcp.y) / 5,
  };
}

/**
 * Pure predicate matching palm-menu.js facing-score stability:
 * - Ignores pinched/fisted poses.
 * - Reset is intentionally strict: only an open right palm deliberately flipped
 *   inward toward the glasses may start the dwell. A normal wrist twist rotates
 *   the model and must never accidentally reset the AR origin.
 */
export function isRightWristTwisted(lm, project, { isGlassesPov = true, keep = false } = {}) {
  if (!lm || lm.length < 21) return false;
  if (isPinching(lm)) return false;
  const openness = getOpenness(lm);
  if (openness < (keep ? MIN_KEEP_OPENNESS : MIN_ENTER_OPENNESS)) return false;

  // Normalize the right hand before testing its face.  Positive now means the
  // actual RIGHT PALM (not its back) is deliberately turned toward the glasses.
  const facing = getPalmFacingScore(lm, project, 'Right', isGlassesPov);
  const flipThreshold = keep ? FLIP_KEEP_SCORE : FLIP_ENTER_SCORE;
  return facing >= flipThreshold;
}

function selectRightHand(results, glassesPov, activeHold) {
  const hands = results?.landmarks;
  if (!hands?.length) return null;
  const minScore = activeHold ? MIN_KEEP_HANDEDNESS : MIN_ENTER_HANDEDNESS;

  let best = null;
  for (let i = 0; i < hands.length; i++) {
    const lm = hands[i];
    if (!lm || lm.length < 21) continue;
    const rawCat = results?.handedness?.[i]?.[0]?.categoryName ?? null;
    const score = Number(results?.handedness?.[i]?.[0]?.score ?? 0);
    const side = resolvePhysicalSide(rawCat, glassesPov);
    if (side !== null && side !== 'Right') continue;
    if (side === null && (!activeHold || hands.length > 1)) continue;
    if (side === 'Right' && score > 0 && score < minScore) continue;
    if (!best || score > best.score) {
      best = { lm, score: side === 'Right' ? score : 0.45, index: i };
    }
  }
  return best;
}

// Normal open right hand and ordinary wrist turns stay untouched. Only flipping the
// right palm inward and holding fills a dwell ring that resets both the MPU-6050
// origin and the AR forward view.
export function createHandRecenter({ project, onReset, render = () => {}, isGlasses = () => true }) {
  let phase = 'idle';
  let enterCandidateSince = null;
  let holdStartAt = null;
  let lastTickAt = null;
  let latched = false;
  let cooldownUntil = -1;
  let prevAnchor = null;
  let smoothedAnchor = null;
  let flashUntil = -1;
  let flashState = null;
  let missingSince = null;

  function clearHolding() {
    enterCandidateSince = null;
    holdStartAt = null;
    prevAnchor = null;
    smoothedAnchor = null;
  }

  function smoothAnchor(pt, dtSec) {
    if (!smoothedAnchor) {
      smoothedAnchor = { ...pt };
    } else {
      const dist = Math.hypot(pt.x - smoothedAnchor.x, pt.y - smoothedAnchor.y);
      if (dist > ANCHOR_DEADZONE_PX) {
        const alpha = 1 - Math.exp(-6.5 * dtSec);
        smoothedAnchor.x += (pt.x - smoothedAnchor.x) * alpha;
        smoothedAnchor.y += (pt.y - smoothedAnchor.y) * alpha;
      }
    }
    return { ...smoothedAnchor };
  }

  return {
    get phase() {
      return phase;
    },

    update(results, now = performance.now(), blocked = false) {
      const dtSec = lastTickAt !== null ? Math.max(0.008, Math.min((now - lastTickAt) / 1000, 0.15)) : 1 / 30;
      lastTickAt = now;

      if (flashState && now >= flashUntil) {
        flashState = null;
        if (!latched) phase = 'idle';
      }

      if (blocked) {
        clearHolding();
        latched = false;
        flashState = null;
        phase = 'idle';
        render(null);
        return false;
      }

      const glassesPov = Boolean(isGlasses());
      const activeHold = holdStartAt !== null;
      const picked = selectRightHand(results, glassesPov, activeHold);

      if (!picked) {
        latched = false;
        clearHolding();
        if (flashState && now < flashUntil) {
          if (missingSince === null) missingSince = now;
          if (now - missingSince < 280) {
            render(flashState);
            return false;
          }
          flashState = null;
        }
        missingSince = null;
        phase = 'idle';
        render(null);
        return false;
      }

      missingSince = null;
      const { lm } = picked;
      const twisted = isRightWristTwisted(lm, project, {
        isGlassesPov: glassesPov,
        keep: activeHold || enterCandidateSince !== null,
      });

      if (!twisted) {
        latched = false;
        clearHolding();
        if (flashState && now < flashUntil) {
          render(flashState);
        } else {
          flashState = null;
          phase = 'idle';
          render(null);
        }
        return false;
      }

      if (latched || now < cooldownUntil) {
        if (flashState && now < flashUntil) {
          render(flashState);
        }
        return false;
      }

      const rawAnchor = getPalmAnchor(lm, project);

      if (!activeHold) {
        const speed = prevAnchor
          ? Math.hypot(rawAnchor.x - prevAnchor.x, rawAnchor.y - prevAnchor.y) / dtSec
          : 0;
        prevAnchor = { ...rawAnchor };
        if (speed > MAX_ENTER_SPEED) {
          enterCandidateSince = null;
          phase = 'idle';
          return false;
        }
        if (enterCandidateSince === null) enterCandidateSince = now;
        if (now - enterCandidateSince < ENTER_HOLD_MS) {
          return false;
        }
        holdStartAt = enterCandidateSince;
        smoothedAnchor = { ...rawAnchor };
      }

      const pos = smoothAnchor(rawAnchor, dtSec);
      const elapsedHold = now - (holdStartAt + ENTER_HOLD_MS);
      const progress = Math.max(0.01, Math.min(1, elapsedHold / CHARGE_MS));

      if (elapsedHold >= CHARGE_MS) {
        const ok = onReset?.() !== false;
        latched = true;
        cooldownUntil = now + COOLDOWN_MS;
        clearHolding();
        phase = ok ? 'fired' : 'unavailable';
        flashUntil = now + FIRED_FLASH_MS;
        flashState = {
          visible: true,
          x: pos.x,
          y: pos.y,
          progress: 1,
          phase,
          label: ok ? 'ĐÃ ĐẶT GỐC MPU & GÓC NHÌN' : 'CHƯA THẤY GỐC · KIỂM TRA IMU',
        };
        render(flashState);
        return true;
      }

      phase = 'holding';
      render({
        visible: true,
        x: pos.x,
        y: pos.y,
        progress,
        phase: 'holding',
        label: `LẬT LÒNG TAY PHẢI VÀO · ${Math.round(progress * 100)}%`,
      });
      return true;
    },

    cancel() {
      clearHolding();
      latched = false;
      flashState = null;
      missingSince = null;
      phase = 'idle';
      render(null);
    },
  };
}

export function createRecenterBadge(getLayout = () => ({ stereo: false, delta: 0, top: 0, bottom: 960, width: 1707 })) {
  const makeEl = () => {
    const el = document.createElement('div');
    el.className = 'hand-recenter-badge';
    el.hidden = true;
    const ring = document.createElement('strong');
    const txt = document.createElement('span');
    el.append(ring, txt);
    document.body?.appendChild(el);
    return { el, ring, txt };
  };

  const primary = makeEl();
  const secondary = makeEl();

  const applyOne = (node, state, x, y) => {
    if (!state?.visible) {
      node.el.hidden = true;
      return;
    }
    node.el.hidden = false;
    node.el.dataset.phase = state.phase || 'holding';
    const p = Math.max(0, Math.min(1, Number(state.progress) || 0));
    node.el.dataset.charge = p >= 0.72 ? 'high' : 'normal';
    node.el.style.left = `${Math.round(x)}px`;
    node.el.style.top = `${Math.round(y)}px`;
    node.ring.style.setProperty('--progress', p.toFixed(3));
    node.ring.textContent = state.phase === 'fired' ? '✓' : state.phase === 'unavailable' ? '!' : `${Math.round(p * 100)}%`;
    node.txt.textContent = state.label || '';
  };

  return (state) => {
    if (!state?.visible) {
      primary.el.hidden = true;
      secondary.el.hidden = true;
      return;
    }
    const layout = getLayout() || {};
    const top = Number.isFinite(layout.top) ? layout.top : 0;
    const bottom = Number.isFinite(layout.bottom) ? layout.bottom : (typeof window !== 'undefined' ? window.innerHeight : 960);
    const width = Number.isFinite(layout.width) ? layout.width : (typeof window !== 'undefined' ? window.innerWidth : 1707);
    const clampedY = Math.max(top + 78, Math.min(bottom - 24, state.y));
    const delta = Number(layout.delta) || 0;

    if (layout.stereo && Math.abs(delta) > 40) {
      const half = width / 2;
      const baseLeftX = state.x > half ? state.x - delta : state.x;
      const clampedLeftX = Math.max(48, Math.min(half - 48, baseLeftX));
      applyOne(primary, state, clampedLeftX, clampedY);
      applyOne(secondary, state, clampedLeftX + delta, clampedY);
    } else {
      const clampedX = Math.max(48, Math.min(width - 48, state.x));
      applyOne(primary, state, clampedX, clampedY);
      secondary.el.hidden = true;
    }
  };
}

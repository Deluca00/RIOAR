/**
 * Temporal + spatial handedness stabilization for MediaPipe HandLandmarker.
 * Prevents transient Left <-> Right swaps during head turns, lighting changes,
 * oblique palm/back angles, or wrist-twist gestures while staying responsive when
 * switching hands cleanly.
 */

const PALM_ANCHOR_INDICES = [0, 5, 9, 13, 17];
const DEFAULT_TRACK_TTL_MS = 380;
const FLIP_HOLD_MS = 600;
const FLIP_HOLD_FRAMES = 10;
const FLIP_MIN_RAW_SCORE = 0.88;

function getPalmCenter(lm) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < PALM_ANCHOR_INDICES.length; i++) {
    const pt = lm[PALM_ANCHOR_INDICES[i]];
    x += pt.x;
    y += pt.y;
  }
  const n = PALM_ANCHOR_INDICES.length;
  return { x: x / n, y: y / n };
}

function getPalmScale(lm) {
  const wrist = lm[0];
  const mid = lm[9];
  return Math.max(0.06, Math.hypot(mid.x - wrist.x, mid.y - wrist.y));
}

function normalizeCategory(cat) {
  if (cat === 'Left' || cat === 'Right') return cat;
  return null;
}

function resolvePairOrder(dets, tracks, isGlassesPov) {
  if (dets.length !== 2) return null;
  const [d0, d1] = dets;
  const scoreFor = (d, t, side) => {
    let s = 0;
    if (t && t.locked) {
      s += t.label === side ? 1.2 + Math.min(0.4, t.confidence * 0.4) : -0.9;
    } else if (t) {
      s += t.label === side ? 0.45 : -0.25;
    }
    if (d.rawCat === side) s += d.rawScore;
    else if (d.rawCat) s += (1 - d.rawScore) * 0.5;
    return s;
  };
  let lr = scoreFor(d0, tracks[0], 'Left') + scoreFor(d1, tracks[1], 'Right');
  let rl = scoreFor(d0, tracks[0], 'Right') + scoreFor(d1, tracks[1], 'Left');
  // Weak spatial prior on ties only (physical Left hand typically sits left in unmirrored glasses POV)
  const leftIsD0 = isGlassesPov ? d0.cx < d1.cx : d0.cx > d1.cx;
  if (leftIsD0) lr += 0.08;
  else rl += 0.08;
  return lr >= rl ? ['Left', 'Right'] : ['Right', 'Left'];
}

export function stabilizeHandedness(rawResults, state, now = performance.now(), options = {}) {
  const landmarks = rawResults?.landmarks || [];
  const handedness = rawResults?.handedness || [];
  const worldLandmarks = rawResults?.worldLandmarks || [];
  const isGlassesPov = options.isGlassesPov !== false;
  const trackTtlMs = options.trackTtlMs ?? DEFAULT_TRACK_TTL_MS;

  if (!Array.isArray(state.tracks)) state.tracks = [];
  if (typeof state.nextId !== 'number') state.nextId = 1;

  // Prune expired tracks so switching hands cleanly resets identity promptly.
  state.tracks = state.tracks.filter(t => now - t.lastSeen <= trackTtlMs);

  if (!landmarks.length) {
    return { landmarks: [], worldLandmarks: [], handedness: [] };
  }

  const dets = landmarks.map((lm, i) => {
    const center = lm && lm.length >= 21 ? getPalmCenter(lm) : { x: 0.5, y: 0.5 };
    const scale = lm && lm.length >= 21 ? getPalmScale(lm) : 0.1;
    const rawEntry = handedness[i]?.[0];
    return {
      index: i,
      cx: center.x,
      cy: center.y,
      scale,
      rawCat: normalizeCategory(rawEntry?.categoryName),
      rawScore: Number(rawEntry?.score ?? 0),
    };
  });

  // Match detections 1-to-1 to active tracks by normalized screen distance.
  const matchedTracks = new Array(dets.length).fill(null);
  const usedTrackIdx = new Set();
  const candidates = [];
  for (let di = 0; di < dets.length; di++) {
    for (let ti = 0; ti < state.tracks.length; ti++) {
      const t = state.tracks[ti];
      const dist = Math.hypot(dets[di].cx - t.cx, dets[di].cy - t.cy);
      const maxDist = Math.max(0.18, Math.max(t.scale, dets[di].scale) * 1.85);
      if (dist <= maxDist) {
        candidates.push({ di, ti, dist });
      }
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  for (const { di, ti } of candidates) {
    if (matchedTracks[di] || usedTrackIdx.has(ti)) continue;
    matchedTracks[di] = state.tracks[ti];
    usedTrackIdx.add(ti);
  }

  const resolvedLabels = new Array(dets.length);
  const resolvedScores = new Array(dets.length);

  for (let i = 0; i < dets.length; i++) {
    const d = dets[i];
    let t = matchedTracks[i];

    if (!t) {
      const initialLabel = d.rawCat || 'Right';
      const initialScore = d.rawScore || 0.5;
      t = {
        id: state.nextId++,
        cx: d.cx,
        cy: d.cy,
        scale: d.scale,
        label: initialLabel,
        confidence: initialScore,
        votes: d.rawCat ? 1 : 0,
        locked: d.rawScore >= 0.78,
        pendingLabel: null,
        pendingFrames: 0,
        pendingSince: 0,
        createdAt: now,
        lastSeen: now,
      };
      state.tracks.push(t);
      matchedTracks[i] = t;
    } else {
      t.cx = d.cx;
      t.cy = d.cy;
      t.scale = d.scale;
      t.lastSeen = now;

      if (!d.rawCat) {
        t.confidence = Math.max(0.45, t.confidence * 0.96);
      } else if (d.rawCat === t.label) {
        t.pendingLabel = null;
        t.pendingFrames = 0;
        t.pendingSince = 0;
        t.votes += 1;
        t.confidence = Math.min(0.99, Math.max(0.55, t.confidence * 0.65 + d.rawScore * 0.35));
        if (t.votes >= 2 || d.rawScore >= 0.76) {
          t.locked = true;
        }
      } else {
        // Opposite label detected on an existing spatially-continuous hand track.
        const earlyCorrection = !t.locked && t.votes <= 1 && (now - t.createdAt) < 220 && d.rawScore >= 0.76;
        if (earlyCorrection) {
          t.label = d.rawCat;
          t.confidence = d.rawScore;
          t.votes = 1;
          t.locked = d.rawScore >= 0.80;
          t.pendingLabel = null;
          t.pendingFrames = 0;
          t.pendingSince = 0;
        } else {
          if (t.pendingLabel !== d.rawCat) {
            t.pendingLabel = d.rawCat;
            t.pendingFrames = 1;
            t.pendingSince = now;
          } else {
            t.pendingFrames += 1;
          }
          const sustainedFlip =
            d.rawScore >= FLIP_MIN_RAW_SCORE &&
            t.pendingFrames >= FLIP_HOLD_FRAMES &&
            (now - t.pendingSince) >= FLIP_HOLD_MS;
          if (sustainedFlip) {
            t.label = d.rawCat;
            t.confidence = d.rawScore;
            t.votes = 2;
            t.locked = true;
            t.pendingLabel = null;
            t.pendingFrames = 0;
            t.pendingSince = 0;
          }
        }
      }
    }

    resolvedLabels[i] = t.label;
    resolvedScores[i] = Math.max(t.confidence, t.locked ? 0.72 : d.rawScore);
  }

  // Enforce 2-hand complementary Left/Right assignment so 2 visible hands don't collide.
  if (dets.length === 2 && resolvedLabels[0] === resolvedLabels[1]) {
    const pair = resolvePairOrder(dets, matchedTracks, isGlassesPov);
    if (pair) {
      for (let i = 0; i < 2; i++) {
        resolvedLabels[i] = pair[i];
        const t = matchedTracks[i];
        if (!t.locked) t.label = pair[i];
      }
    }
  }

  const nextHandedness = dets.map((d, i) => {
    const origRest = Array.isArray(handedness[i]) ? handedness[i].slice(1) : [];
    return [
      {
        categoryName: resolvedLabels[i],
        score: Number(resolvedScores[i].toFixed(4)),
        rawCategoryName: d.rawCat,
        rawScore: d.rawScore,
      },
      ...origRest,
    ];
  });

  return {
    ...rawResults,
    landmarks,
    worldLandmarks,
    handedness: nextHandedness,
  };
}

export function createHandednessStabilizer(options = {}) {
  const state = { tracks: [], nextId: 1 };
  const getIsGlasses = typeof options.isGlassesPov === 'function'
    ? options.isGlassesPov
    : () => options.isGlassesPov !== false;
  return {
    update(results, now = performance.now()) {
      return stabilizeHandedness(results, state, now, {
        ...options,
        isGlassesPov: getIsGlasses(),
      });
    },
    reset() {
      state.tracks = [];
    },
  };
}

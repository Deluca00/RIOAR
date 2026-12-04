import {
  WRIST,
  THUMB_TIP,
  INDEX_MCP,
  INDEX_TIP,
  PINKY_MCP,
  dist2D,
  handScale,
  getOpenness,
  isPinching,
} from './gestures.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEG_TO_RAD = Math.PI / 180;

const PRIMARY_ITEMS = [
  { id: 'explode', icon: '⊞', label: 'EXPLODE' },
  { id: 'xray', icon: '◌', label: 'X-RAY' },
  { id: 'library', icon: '▦', label: 'THƯ VIỆN' },
  { id: 'reset', icon: '🎯', label: 'RESET' },
  { id: 'tools', icon: '⚙', label: 'CÔNG CỤ ▸' },
];

const INSPECT_ITEMS = [
  { id: 'zoom-in', icon: '＋', label: 'ZOOM +' },
  { id: 'zoom-out', icon: '－', label: 'ZOOM −' },
  { id: 'detail-fit', icon: '⊡', label: 'VỪA KHUNG' },
  { id: 'close-spec', icon: '←', label: 'ĐÓNG' },
  { id: 'tools', icon: '⚙', label: 'CÔNG CỤ ▸' },
];

const SUB_ITEMS = [
  { id: 'back', icon: '←', label: 'QUAY LẠI' },
  { id: 'scan', icon: '⌁', label: 'AI SCAN' },
  { id: 'optics', icon: '🔭', label: 'QUANG HỌC' },
  { id: 'grid', icon: '⊞', label: 'LƯỚI' },
  { id: 'voice', icon: '🎙', label: 'GIỌNG NÓI' },
  { id: 'guide', icon: '✋', label: 'HƯỚNG DẪN' },
  { id: 'marker-heading', icon: '🧭', label: 'NEO AR' },
];

// Preserve the validated optical radius, while using clear angular gutters so
// adjacent command blocks do not visually touch inside the combiner.
const RING1_IN = 54;
const RING1_OUT = 132;
const RING1_SPAN = [-79, 79];
const RING1_GAP = 3.2;

const RING2_IN = 54;
const RING2_OUT = 140;
const RING2_SPAN = [-86, 86];
const RING2_GAP = 4.2;

const HUB_RADIUS = 44;
const OPEN_HOLD_MS = 280;
const CLOSE_GRACE_MS = 750;
const FLIP_CLOSE_MS = 280;
const DWELL_MS = 480;
const CLICK_COOLDOWN_MS = 650;
const MAX_PALM_OPEN_SPEED = 320;
const MIN_HANDEDNESS_SCORE = 0.55;
const MIN_KEEP_HANDEDNESS = 0.42;
const FIST_CLOSE_MS = 180;
const FIST_MAX_OPENNESS = 0.28;
const FIST_RELEASE_OPENNESS = 0.44;
const HUB_DRAG_THRESHOLD = 12;

/**
 * Resolves physical hand side ('Left' | 'Right' | null) from MediaPipe handedness.
 * MediaPipe assumes selfie-mirrored frames: POV glasses frames match categoryName
 * directly, whereas unmirrored desktop selfie webcams swap Left <-> Right.
 */
export function resolvePhysicalSide(rawCategory, isGlassesPov = true) {
  if (rawCategory !== 'Left' && rawCategory !== 'Right') return null;
  if (isGlassesPov) return rawCategory;
  return rawCategory === 'Left' ? 'Right' : 'Left';
}

function projectMeanPalm(lm, project) {
  const ids = [0, 5, 9, 13, 17];
  let x = 0;
  let y = 0;
  for (let i = 0; i < ids.length; i++) {
    const pt = project(lm[ids[i]]);
    x += pt.x;
    y += pt.y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

/**
 * Signed screen-space chirality score for the detected hand.  The sign is
 * normalized so a palm facing the glasses camera is positive for BOTH physical
 * hands: Left uses the raw cross-product; Right uses its inverse.  This avoids
 * treating the right palm's back-of-hand as its palm, which was the source of
 * the inconsistent right-hand reset gesture.
 */
export function getPalmFacingScore(lm, project, side = 'Left', isGlassesPov = true) {
  if (!lm || lm.length < 21 || typeof project !== 'function') return 0;
  const p0 = project(lm[WRIST]);
  const p5 = project(lm[INDEX_MCP]);
  const p17 = project(lm[PINKY_MCP]);
  if (!p0 || !p5 || !p17) return 0;
  const v1x = p5.x - p0.x;
  const v1y = p5.y - p0.y;
  const v2x = p17.x - p0.x;
  const v2y = p17.y - p0.y;
  const cross = v1x * v2y - v1y * v2x;
  const denom = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (denom <= 1e-3) return 0;
  // A non-glasses desktop preview mirrors X, which reverses chirality again.
  const mirrorSign = isGlassesPov ? 1 : -1;
  const handSign = side === 'Right' ? -1 : 1;
  return (cross / denom) * handSign * mirrorSign;
}

// Kept as a named compatibility helper for the left-palm radial menu.
export function getLeftPalmFacingScore(lm, project, isGlassesPov = true) {
  return getPalmFacingScore(lm, project, 'Left', isGlassesPov);
}

/**
 * Selects which detected hand is the left palm anchor and which is the pointing hand.
 */
export function selectPalmAnchorAndPointer(hands, project, options = {}) {
  if (!Array.isArray(hands) || !hands.length || typeof project !== 'function') {
    return { anchor: null, pointer: null };
  }
  const isOpen = Boolean(options.isOpen);
  const pinned = Boolean(options.pinned);
  const minScore = isOpen ? (options.closeScore ?? 0.20) : (options.openScore ?? 0.42);
  const minOpenness = isOpen ? 0.34 : 0.52;
  const minHandedness = isOpen ? MIN_KEEP_HANDEDNESS : MIN_HANDEDNESS_SCORE;
  const isGlassesPov = options.isGlassesPov ??
    (typeof document !== 'undefined' && Boolean(document.body?.classList.contains('ar-glasses-mode')));
  const handednessList = Array.isArray(options.handedness) ? options.handedness : null;

  const evaluated = hands.map((lm, index) => {
    const rawHand = handednessList?.[index]?.[0] ?? null;
    const side = resolvePhysicalSide(rawHand?.categoryName, isGlassesPov);
    const sideScore = typeof rawHand?.score === 'number' ? rawHand.score : 1;
    return {
      index,
      lm,
      side,
      sideScore,
      openness: getOpenness(lm),
      pinching: isPinching(lm),
      score: getLeftPalmFacingScore(lm, project, isGlassesPov),
      palmPt: projectMeanPalm(lm, project),
    };
  });

  // Strict Left-hand lock: when handedness is reported, only a confident Left hand may anchor the menu.
  let anchor = null;
  for (const item of evaluated) {
    if (item.side !== null && (item.side !== 'Left' || item.sideScore < minHandedness)) {
      continue;
    }
    if (item.score < minScore || item.openness < minOpenness || item.pinching) continue;
    if (!anchor || item.score > anchor.score + 0.04 ||
        (Math.abs(item.score - anchor.score) <= 0.04 && item.palmPt.x < anchor.palmPt.x)) {
      anchor = item;
    }
  }

  let pointer = null;
  if (anchor && evaluated.length >= 2) {
    const other = evaluated.find(item => item.index !== anchor.index && item.side === 'Right')
      || evaluated.find(item => item.index !== anchor.index);
    if (other) {
      pointer = {
        ...other,
        tip: project(other.lm[INDEX_TIP]),
      };
    }
  } else if (!anchor && pinned && evaluated.length >= 1) {
    const preferred = evaluated.find(item => item.side === 'Right') || evaluated[0];
    pointer = {
      ...preferred,
      tip: project(preferred.lm[INDEX_TIP]),
    };
  }

  return { anchor, pointer };
}

function polarToXY(r, deg) {
  const rad = deg * DEG_TO_RAD;
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
}

function buildSectorPath(rIn, rOut, startDeg, endDeg) {
  const p1 = polarToXY(rOut, startDeg);
  const p2 = polarToXY(rOut, endDeg);
  const p3 = polarToXY(rIn, endDeg);
  const p4 = polarToXY(rIn, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function buildArcPath(r, startDeg, endDeg) {
  const p1 = polarToXY(r, startDeg);
  const p2 = polarToXY(r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

function layoutRingSectors(items, rIn, rOut, [minDeg, maxDeg], gapDeg, ring) {
  const step = (maxDeg - minDeg) / items.length;
  return items.map((item, idx) => {
    const startDeg = minDeg + idx * step + gapDeg / 2;
    const endDeg = minDeg + (idx + 1) * step - gapDeg / 2;
    const midDeg = (startDeg + endDeg) / 2;
    const midR = (rIn + rOut) / 2;
    const center = polarToXY(midR, midDeg);
    return {
      ...item,
      ring,
      rIn,
      rOut,
      startDeg,
      endDeg,
      midDeg,
      center,
      path: buildSectorPath(rIn, rOut, startDeg, endDeg),
      dwellPath: buildArcPath(rOut - 3, startDeg + 2, endDeg - 2),
      dwellLength: (rOut - 3) * (endDeg - startDeg - 4) * DEG_TO_RAD,
    };
  });
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function clamp(v, min, max) {
  return max < min ? min : Math.min(Math.max(v, min), max);
}

/**
 * Creates a Triton-style 2-ring concentric SVG Palm Radial Launcher supporting both
 * left/right dual-eye stereo projection and standard desktop fallback.
 */
export function createPalmRadialMenu({
  project,
  getBounds,
  getState,
  onAction,
  onHoverAudio,
  onClickAudio,
  onStatus,
} = {}) {
  const layer = document.createElement('div');
  layer.id = 'palm-radial-layer';
  layer.className = 'palm-radial-layer';
  layer.hidden = true;

  const leftEye = createEyeRenderer('left');
  const rightEye = createEyeRenderer('right');
  layer.append(leftEye.host, rightEye.host);
  document.body.appendChild(layer);

  let enabled = false;
  let open = false;
  let pinned = false;
  let submenuOpen = false;
  let hoveredId = null;
  let dwellProgress = 0;
  let dwellTargetId = null;
  let dwellStart = 0;
  let dwellConsumed = false;
  let openCandidateSince = 0;
  let lostAt = 0;
  let lastClickAt = 0;
  let prevAnchorPalm = null;
  let prevPointerPinch = false;
  let smoothedAnchor = null;
  let pointerRel = null;
  let pointerPinchRatio = 1;
  let fistSince = 0;
  let fistLatched = false;
  let flipCloseSince = 0;
  let hubPinchStart = null;
  let lastRing1Key = '';

  function createEyeRenderer(side) {
    const host = document.createElement('div');
    host.className = `palm-radial-eye palm-radial-eye--${side}`;
    const svg = createSvgEl('svg', {
      class: 'palm-radial-svg',
      viewBox: '-220 -220 440 440',
      width: '440',
      height: '440',
    });

    const ring1Group = createSvgEl('g', { class: 'palm-ring-1' });
    const ring2Group = createSvgEl('g', { class: 'palm-ring-2' });
    const hubGroup = createSvgEl('g', { class: 'palm-hub', role: 'button', tabindex: '-1' });
    const hubBg = createSvgEl('circle', { class: 'palm-hub-bg', cx: 0, cy: 0, r: HUB_RADIUS });
    const hubCore = createSvgEl('circle', { class: 'palm-hub-core', cx: 0, cy: 0, r: 9 });
    const hubClock = createSvgEl('text', { class: 'palm-hub-clock', x: 0, y: -14, 'text-anchor': 'middle' });
    const hubState = createSvgEl('text', { class: 'palm-hub-state', x: 0, y: 24, 'text-anchor': 'middle' });
    const hubDwell = createSvgEl('circle', {
      class: 'palm-dwell-arc',
      cx: 0,
      cy: 0,
      r: HUB_RADIUS - 3,
      fill: 'none',
      'stroke-dasharray': (2 * Math.PI * (HUB_RADIUS - 3)).toFixed(2),
      'stroke-dashoffset': (2 * Math.PI * (HUB_RADIUS - 3)).toFixed(2),
    });
    hubGroup.append(hubBg, hubCore, hubClock, hubState, hubDwell);

    const pointerRing = createSvgEl('circle', {
      class: 'palm-pointer-ring',
      cx: 0,
      cy: 0,
      r: 13,
    });
    pointerRing.style.display = 'none';

    svg.append(ring2Group, ring1Group, hubGroup, pointerRing);
    host.appendChild(svg);

    hubGroup.addEventListener('click', event => {
      event.stopPropagation();
      triggerAction('hub-pin');
    });

    const sectorEls = new Map();
    return { host, svg, ring1Group, ring2Group, hubGroup, hubClock, hubState, hubDwell, pointerRing, sectorEls };
  }

  function populateRing(eye, group, sectors) {
    group.replaceChildren();
    sectors.forEach((sector, sIdx) => {
      eye.sectorEls.delete(sector.id);
      const g = createSvgEl('g', {
        class: 'palm-sector',
        'data-action': sector.id,
        'data-ring': String(sector.ring),
        role: 'button',
        'aria-label': sector.ariaLabel || sector.label,
      });
      g.style.setProperty('--sector-idx', String(sIdx));
      const bg = createSvgEl('path', { class: 'palm-sector-bg', d: sector.path });
      const dwellArc = createSvgEl('path', {
        class: 'palm-dwell-arc',
        d: sector.dwellPath,
        fill: 'none',
        'stroke-dasharray': sector.dwellLength.toFixed(2),
        'stroke-dashoffset': sector.dwellLength.toFixed(2),
      });
      const icon = createSvgEl('text', {
        class: 'palm-sector-icon',
        x: sector.center.x.toFixed(1),
        y: (sector.center.y - 4).toFixed(1),
        'text-anchor': 'middle',
      });
      icon.textContent = sector.icon;
      const label = createSvgEl('text', {
        class: 'palm-sector-label',
        x: sector.center.x.toFixed(1),
        y: (sector.center.y + 13).toFixed(1),
        'text-anchor': 'middle',
        'aria-hidden': 'true',
      });
      label.textContent = sector.label;
      g.append(bg, dwellArc, icon, label);
      g.addEventListener('click', event => {
        event.stopPropagation();
        triggerAction(sector.id);
      });
      group.appendChild(g);
      eye.sectorEls.set(sector.id, { g, bg, dwellArc, icon, label, sector });
    });
  }

  let ring1Sectors = [];
  let ring2Sectors = layoutRingSectors(SUB_ITEMS, RING2_IN, RING2_OUT, RING2_SPAN, RING2_GAP, 2);
  populateRing(leftEye, leftEye.ring2Group, ring2Sectors);
  populateRing(rightEye, rightEye.ring2Group, ring2Sectors);

  function ensureRing1Geometry(state) {
    const modeKey = state.inspecting ? 'inspect' : 'normal';
    if (modeKey === lastRing1Key) return;
    lastRing1Key = modeKey;
    const items = state.inspecting ? INSPECT_ITEMS : PRIMARY_ITEMS;
    ring1Sectors = layoutRingSectors(items, RING1_IN, RING1_OUT, RING1_SPAN, RING1_GAP, 1);
    populateRing(leftEye, leftEye.ring1Group, ring1Sectors);
    populateRing(rightEye, rightEye.ring1Group, ring1Sectors);
  }

  function isActionDisabled(id, state) {
    if (id === 'xray') return !state.canXRay;
    if (id === 'scan') return !state.canScan;
    return false;
  }

  function isActionActive(id, state) {
    if (id === 'explode') return Boolean(state.exploded);
    if (id === 'xray') return Boolean(state.xray);
    if (id === 'tools') return submenuOpen;
    if (id === 'grid') return Boolean(state.grid);
    if (id === 'voice') return Boolean(state.voice);
    if (id === 'marker-heading') return Boolean(state.markerHeading);
    return false;
  }

  function formatClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function computeLayout(palmPt) {
    const bounds = getBounds?.() || {
      left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight,
      width: window.innerWidth, height: window.innerHeight,
    };
    const stereo = document.body.classList.contains('ar-stereo-mode');
    const maxScale = stereo ? 0.92 : 0.98;
    const scale = Math.min(maxScale, Math.max(0.52, (bounds.height - 24) / 390));
    // Keep the launcher inside the tested optical-safe envelope.  Its anchor
    // retains the original reach/smoothing geometry so a hand near an eye edge
    // does not make the menu feel as if it is lagging behind it.
    const rightR = 142;
    const leftR = 54;
    const vertR = 142;
    const defaultY = bounds.top + bounds.height * 0.5;
    const targetY = palmPt ? palmPt.y : defaultY;
    const centerY = clamp(targetY, bounds.top + vertR * scale + 12, bounds.bottom - vertR * scale - 12);

    if (stereo) {
      const vw = window.innerWidth;
      const half = vw / 2;
      const rootStyles = getComputedStyle(document.documentElement);
      const parseVw = (prop, fallbackVw) => {
        const raw = rootStyles.getPropertyValue(prop).trim();
        const num = parseFloat(raw);
        return (Number.isFinite(num) ? num : fallbackVw) / 100 * vw;
      };
      const eyeLeftX = parseVw('--ar-eye-left', 29);
      const eyeRightX = parseVw('--ar-eye-right', 71);
      const eyeDelta = eyeRightX - eyeLeftX;
      const safeLeftEdge = Math.max(bounds.left + 12, vw * 0.10 + 6);
      const safeRightEdge = Math.min(bounds.right - 12, vw * 0.90 - 6);
      const minLeftX = Math.max(safeLeftEdge + leftR * scale, half + 14 + leftR * scale - eyeDelta);
      const maxLeftX = Math.min(half - 14 - rightR * scale, safeRightEdge - rightR * scale - eyeDelta);
      const defaultLeftX = eyeLeftX - 54;
      const targetLeftX = palmPt ? palmPt.x + 14 : defaultLeftX;
      const centerLeftX = clamp(targetLeftX, minLeftX, maxLeftX);
      return {
        stereo: true,
        scale,
        centerLeft: { x: centerLeftX, y: centerY },
        centerRight: { x: centerLeftX + eyeDelta, y: centerY },
      };
    }

    const baseX = palmPt ? palmPt.x : bounds.left + bounds.width * 0.42;
    const centerX = clamp(baseX, bounds.left + 12 + leftR * scale, bounds.right - 12 - rightR * scale);
    return {
      stereo: false,
      scale,
      centerLeft: { x: centerX, y: centerY },
      centerRight: null,
    };
  }

  let lastLayout = computeLayout(null);

  function renderVisuals() {
    layer.hidden = !open;
    if (typeof document !== 'undefined') {
      document.body?.classList.toggle('is-palm-menu-open', open);
    }
    if (!open) return;

    const state = getState?.() || {};
    ensureRing1Geometry(state);
    lastLayout = computeLayout(smoothedAnchor);
    const { stereo, scale, centerLeft, centerRight } = lastLayout;

    leftEye.host.style.left = `${centerLeft.x.toFixed(1)}px`;
    leftEye.host.style.top = `${centerLeft.y.toFixed(1)}px`;
    leftEye.host.style.setProperty('--palm-scale', scale.toFixed(3));
    leftEye.host.hidden = false;

    if (stereo && centerRight) {
      rightEye.host.style.left = `${centerRight.x.toFixed(1)}px`;
      rightEye.host.style.top = `${centerRight.y.toFixed(1)}px`;
      rightEye.host.style.setProperty('--palm-scale', scale.toFixed(3));
      rightEye.host.hidden = false;
    } else {
      rightEye.host.hidden = true;
    }

    const clockText = formatClock();
    const hoveredEntry = hoveredId ? leftEye.sectorEls.get(hoveredId) : null;
    const stateText = hoveredId === 'hub-pin'
      ? (pinned ? 'BỎ GHIM' : 'GHIM MENU')
      : hoveredEntry
        ? hoveredEntry.sector.label
        : pinned
          ? (submenuOpen ? '📌 TẦNG 2' : '📌 GHIM')
          : submenuOpen ? 'TẦNG 2' : state.inspecting ? 'CHI TIẾT' : 'AR MENU';
    const eyes = stereo ? [leftEye, rightEye] : [leftEye];
    const hubCircumference = 2 * Math.PI * (HUB_RADIUS - 3);

    for (const eye of eyes) {
      eye.host.classList.toggle('is-submenu-open', submenuOpen);
      eye.host.classList.toggle('is-pinned', pinned);
      eye.hubGroup.classList.toggle('is-hovered', hoveredId === 'hub-pin');
      eye.hubGroup.classList.toggle('is-active', pinned);
      eye.hubClock.textContent = clockText;
      eye.hubState.textContent = stateText;
      const hubProgress = hoveredId === 'hub-pin' ? dwellProgress : 0;
      eye.hubDwell.style.strokeDashoffset = (hubCircumference * (1 - hubProgress)).toFixed(2);

      for (const [, entry] of eye.sectorEls) {
        const { id } = entry.sector;
        const disabled = isActionDisabled(id, state);
        const active = isActionActive(id, state);
        const hovered = !disabled && hoveredId === id;
        entry.g.classList.toggle('is-disabled', disabled);
        entry.g.classList.toggle('is-active', active);
        entry.g.classList.toggle('is-hovered', hovered);
        if (id === 'explode' && entry.sector.ring === 1) {
          entry.label.textContent = state.exploded ? 'ASSEMBLE' : 'EXPLODE';
        }
        const p = hovered ? dwellProgress : 0;
        entry.dwellArc.style.strokeDashoffset = (entry.sector.dwellLength * (1 - p)).toFixed(2);
      }

      if (pointerRel) {
        const proximity = clamp((pointerPinchRatio - 0.34) / 0.51, 0, 1);
        eye.pointerRing.style.display = 'block';
        eye.pointerRing.setAttribute('cx', pointerRel.x.toFixed(1));
        eye.pointerRing.setAttribute('cy', pointerRel.y.toFixed(1));
        eye.pointerRing.setAttribute('r', (8.5 + proximity * 6.5).toFixed(1));
        eye.pointerRing.classList.toggle('is-pinching', prevPointerPinch);
      } else {
        eye.pointerRing.style.display = 'none';
      }
    }
  }

  function triggerAction(id) {
    const state = getState?.() || {};
    if (id === 'hub-pin') {
      pinned = !pinned;
      dwellTargetId = null;
      dwellStart = 0;
      dwellProgress = 0;
      onClickAudio?.();
      onStatus?.(pinned ? 'MENU VÒNG TAY ĐÃ GHIM · CHẠM ĐỂ BỎ GHIM HOẶC KÉO ĐỂ DI CHUYỂN' : 'ĐÃ BỎ GHIM · ÚP TAY ĐỂ ẨN MENU');
      renderVisuals();
      return true;
    }
    if (isActionDisabled(id, state)) return false;
    onClickAudio?.();
    for (const eye of [leftEye, rightEye]) {
      const clickedEntry = eye.sectorEls.get(id);
      if (clickedEntry?.g) {
        clickedEntry.g.classList.remove('is-clicked');
        void clickedEntry.g.getBoundingClientRect?.();
        clickedEntry.g.classList.add('is-clicked');
        setTimeout(() => clickedEntry.g.classList.remove('is-clicked'), 260);
      }
    }
    if (id === 'tools' || id === 'back') {
      submenuOpen = id === 'tools';
      const underPointer = pointerRel ? hitTestPolar(pointerRel.x, pointerRel.y, state) : null;
      hoveredId = underPointer;
      dwellTargetId = underPointer;
      dwellStart = 0;
      dwellProgress = 0;
      dwellConsumed = Boolean(underPointer);
      if (id === 'back') onStatus?.('ĐÃ LÙI VỀ TẦNG 1');
      renderVisuals();
      return true;
    }
    onAction?.(id);
    if (!pinned && ['library', 'guide', 'optics'].includes(id)) {
      close();
    } else {
      renderVisuals();
    }
    return true;
  }

  function hitTestPolar(relX, relY, state) {
    const r = Math.hypot(relX, relY);
    if (r <= HUB_RADIUS + 2) return 'hub-pin';
    let deg = Math.atan2(relY, relX) / DEG_TO_RAD;
    const outerR = (submenuOpen ? RING2_OUT : RING1_OUT) + 6;
    if (r >= RING1_IN - 2 && r <= outerR) {
      const list = submenuOpen ? ring2Sectors : ring1Sectors;
      for (const s of list) {
        if (deg >= s.startDeg - 1.5 && deg <= s.endDeg + 1.5) {
          return isActionDisabled(s.id, state) ? null : s.id;
        }
      }
    }
    return null;
  }

  function setHover(nextId, now) {
    if (hoveredId !== nextId) {
      hoveredId = nextId;
      dwellTargetId = nextId;
      dwellConsumed = false;
      dwellStart = nextId ? now : 0;
      dwellProgress = 0;
      if (nextId) onHoverAudio?.();
    }
  }

  function openMenu(palmPt, now) {
    open = true;
    lostAt = 0;
    fistSince = 0;
    fistLatched = false;
    flipCloseSince = 0;
    dwellConsumed = false;
    hubPinchStart = null;
    pointerPinchRatio = 1;
    smoothedAnchor = palmPt ? { ...palmPt } : null;
    dwellTargetId = null;
    hoveredId = null;
    dwellProgress = 0;
    lastClickAt = now;
    renderVisuals();
  }

  function close() {
    if (!open && layer.hidden) return;
    open = false;
    pinned = false;
    submenuOpen = false;
    hoveredId = null;
    dwellTargetId = null;
    dwellProgress = 0;
    dwellConsumed = false;
    openCandidateSince = 0;
    lostAt = 0;
    fistSince = 0;
    fistLatched = false;
    flipCloseSince = 0;
    hubPinchStart = null;
    pointerPinchRatio = 1;
    prevAnchorPalm = null;
    prevPointerPinch = false;
    pointerRel = null;
    layer.hidden = true;
    if (typeof document !== 'undefined') {
      document.body?.classList.remove('is-palm-menu-open');
    }
  }

  function updateHands(hands, results, now = performance.now(), dt = 1 / 30) {
    if (!enabled) {
      if (open) close();
      return false;
    }

    const isGlassesPov = typeof document !== 'undefined' && document.body.classList.contains('ar-glasses-mode');
    const { anchor, pointer } = selectPalmAnchorAndPointer(hands, project, {
      isOpen: open,
      pinned,
      handedness: results?.handedness,
      isGlassesPov,
    });
    const safeDt = Math.max(0.008, Math.min(dt || 1 / 30, 0.15));

    if (!open) {
      if (!anchor) {
        openCandidateSince = 0;
        prevAnchorPalm = null;
        return false;
      }
      const speed = prevAnchorPalm
        ? Math.hypot(anchor.palmPt.x - prevAnchorPalm.x, anchor.palmPt.y - prevAnchorPalm.y) / safeDt
        : 0;
      prevAnchorPalm = { ...anchor.palmPt };
      if (speed > MAX_PALM_OPEN_SPEED) {
        openCandidateSince = 0;
        return false;
      }
      if (!openCandidateSince) openCandidateSince = now;
      if (now - openCandidateSince >= OPEN_HOLD_MS) {
        openMenu(anchor.palmPt, now);
        return true;
      }
      return false;
    }

    // Menu is currently open:
    // 1) Left Fist in Level 2 steps back to Level 1 (latched until hand opens again);
    //    Left Fist in Level 1 (when unlatched) closes the menu.
    let leftHandLm = null;
    for (let idx = 0; idx < hands.length; idx++) {
      const lm = hands[idx];
      const rawCat = results?.handedness?.[idx]?.[0]?.categoryName;
      const side = resolvePhysicalSide(rawCat, isGlassesPov);
      if (side !== null && side !== 'Left') continue;
      if (side === null && hands.length >= 2) continue;
      leftHandLm = lm;
      break;
    }

    const leftOpenness = leftHandLm ? getOpenness(leftHandLm) : null;
    if (leftOpenness !== null && leftOpenness <= FIST_MAX_OPENNESS) {
      if (!fistLatched) {
        if (!fistSince) fistSince = now;
        if (now - fistSince >= FIST_CLOSE_MS) {
          fistLatched = true;
          hoveredId = null;
          dwellTargetId = null;
          dwellStart = 0;
          dwellProgress = 0;
          lostAt = 0;
          if (submenuOpen) {
            onClickAudio?.();
            submenuOpen = false;
            lastClickAt = now;
            onStatus?.('ĐÃ NẮM TAY LÙI VỀ TẦNG 1 · XÒE TAY LẠI ĐỂ DÙNG');
          } else {
            onStatus?.('ĐANG Ở TẦNG 1 · XOAY ÚP BÀN TAY ĐỂ ĐÓNG MENU');
          }
          renderVisuals();
          return true;
        }
      }
    } else {
      fistSince = 0;
      if (leftOpenness === null || leftOpenness >= FIST_RELEASE_OPENNESS) {
        fistLatched = false;
      }
    }

    // 2) Rotating / flipping left hand palm-down closes the menu immediately (even if pinned).
    const leftScore = leftHandLm ? getLeftPalmFacingScore(leftHandLm, project) : null;
    if (leftScore !== null && leftScore <= -0.22 && leftOpenness >= 0.28) {
      if (!flipCloseSince) flipCloseSince = now;
      if (now - flipCloseSince >= FLIP_CLOSE_MS) {
        onClickAudio?.();
        onStatus?.('ĐÃ XOAY BÀN TAY ĐÓNG MENU VÒNG TAY');
        close();
        return true;
      }
    } else {
      flipCloseSince = 0;
    }

    if (!anchor && !pinned && !fistLatched) {
      if (!lostAt) lostAt = now;
      if (now - lostAt >= CLOSE_GRACE_MS) {
        close();
        return false;
      }
      renderVisuals();
      return true;
    }
    lostAt = 0;

    if (anchor && !pinned) {
      if (!smoothedAnchor) smoothedAnchor = { ...anchor.palmPt };
      else {
        const dist = Math.hypot(anchor.palmPt.x - smoothedAnchor.x, anchor.palmPt.y - smoothedAnchor.y);
        const deadzone = hoveredId ? 28 : 16;
        if (dist > deadzone) {
          const alpha = 1 - Math.exp(-5.5 * safeDt);
          smoothedAnchor.x += (anchor.palmPt.x - smoothedAnchor.x) * alpha;
          smoothedAnchor.y += (anchor.palmPt.y - smoothedAnchor.y) * alpha;
        }
      }
    }

    const state = getState?.() || {};
    ensureRing1Geometry(state);
    lastLayout = computeLayout(smoothedAnchor);

    let nextHover = null;
    let pointerPinching = false;

    if (pointer) {
      let origin = lastLayout.centerLeft;
      if (lastLayout.stereo && lastLayout.centerRight && pointer.tip.x > window.innerWidth / 2) {
        origin = lastLayout.centerRight;
      }
      const rawRelX = (pointer.tip.x - origin.x) / lastLayout.scale;
      const rawRelY = (pointer.tip.y - origin.y) / lastLayout.scale;
      pointerRel = { x: rawRelX, y: rawRelY };
      pointerPinching = pointer.pinching;
      pointerPinchRatio = dist2D(pointer.lm[THUMB_TIP], pointer.lm[INDEX_TIP]) / handScale(pointer.lm);
      nextHover = hitTestPolar(rawRelX, rawRelY, state);
    } else {
      pointerRel = null;
      pointerPinchRatio = 1;
    }

    const pinchJustPressed = pointerPinching && !prevPointerPinch;
    prevPointerPinch = pointerPinching;
    const cooledDown = now - lastClickAt >= CLICK_COOLDOWN_MS;

    // Pinned Hub Pinch & Drag (also supports immediate pinch-drag directly from unpinned state)
    if (pinned && hubPinchStart) {
      if (pointerPinching && pointer) {
        const dx = pointer.tip.x - hubPinchStart.tip.x;
        const dy = pointer.tip.y - hubPinchStart.tip.y;
        if (!hubPinchStart.dragged && Math.hypot(dx, dy) > HUB_DRAG_THRESHOLD) {
          hubPinchStart.dragged = true;
        }
        if (hubPinchStart.dragged) {
          smoothedAnchor = {
            x: hubPinchStart.baseAnchor.x + dx,
            y: hubPinchStart.baseAnchor.y + dy,
          };
          lastLayout = computeLayout(smoothedAnchor);
          setHover('hub-pin', now);
          dwellProgress = 0;
          onStatus?.('ĐANG KÉO VỊ TRÍ MENU · THẢ NGÓN ĐỂ CỐ ĐỊNH');
          renderVisuals();
          return true;
        }
        dwellProgress = 0;
        renderVisuals();
        return true;
      } else {
        const wasDragged = hubPinchStart.dragged;
        const wasInitiallyPinned = hubPinchStart.wasInitiallyPinned;
        hubPinchStart = null;
        lastClickAt = now;
        dwellProgress = 0;
        if (wasDragged) {
          onClickAudio?.();
          onStatus?.('ĐÃ CỐ ĐỊNH VỊ TRÍ MENU MỚI');
          renderVisuals();
          return true;
        }
        if (!wasInitiallyPinned) pinned = false;
        triggerAction('hub-pin');
        return open;
      }
    }

    setHover(nextHover, now);

    if (nextHover && cooledDown) {
      if (pinchJustPressed) {
        if (nextHover === 'hub-pin' && pointer) {
          const wasInitiallyPinned = pinned;
          pinned = true;
          hubPinchStart = {
            tip: { ...pointer.tip },
            baseAnchor: {
              x: lastLayout.centerLeft.x - (lastLayout.stereo ? 14 : 0),
              y: lastLayout.centerLeft.y,
            },
            stereo: lastLayout.stereo,
            at: now,
            dragged: false,
            wasInitiallyPinned,
          };
          dwellProgress = 0;
          renderVisuals();
          return true;
        }
        lastClickAt = now;
        dwellProgress = 0;
        dwellStart = 0;
        dwellConsumed = true;
        triggerAction(nextHover);
      } else if (!dwellConsumed && dwellTargetId === nextHover && dwellStart > 0 && !(nextHover === 'hub-pin' && pinned)) {
        dwellProgress = clamp((now - dwellStart) / DWELL_MS, 0, 1);
        if (dwellProgress >= 1) {
          lastClickAt = now;
          dwellProgress = 0;
          dwellStart = 0;
          dwellConsumed = true;
          triggerAction(nextHover);
        }
      }
    } else {
      dwellProgress = 0;
    }

    if (open) {
      onStatus?.(hoveredId
        ? `MENU VÒNG TAY: ${hoveredId.toUpperCase()} · GIỮ HOẶC CHỤM NGÓN ĐỂ BẤM`
        : 'MENU VÒNG TAY ĐANG MỞ · CHỈ VÀO MÚI QUẠT ĐỂ CHỌN');
      renderVisuals();
    }
    return open;
  }

  return {
    updateHands,
    onTrackingReset() {
      if (!pinned) close();
    },
    setEnabled(next) {
      enabled = Boolean(next);
      if (!enabled) close();
    },
    isEnabled: () => enabled,
    isOpen: () => open,
    isPinned: () => pinned,
    setPinned(next) {
      pinned = Boolean(next);
      if (pinned && !open) openMenu(smoothedAnchor, performance.now());
      else renderVisuals();
    },
    openForPreview({ pin = true, submenu = false } = {}) {
      open = true;
      pinned = Boolean(pin);
      submenuOpen = Boolean(submenu);
      smoothedAnchor = null;
      pointerRel = null;
      renderVisuals();
    },
    close,
    setSubmenuOpen(next) {
      submenuOpen = Boolean(next);
      if (open) renderVisuals();
    },
    toggleSubmenu() {
      submenuOpen = !submenuOpen;
      if (open) renderVisuals();
      return submenuOpen;
    },
    refresh() {
      if (open) renderVisuals();
    },
    getStateSnapshot() {
      const measureEye = eye => {
        if (eye.host.hidden || layer.hidden) return null;
        const parts = [eye.hubBg, submenuOpen ? eye.ring2Group : eye.ring1Group].filter(Boolean);
        let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
        for (const el of parts) {
          const box = el.getBoundingClientRect();
          if (box.width <= 0 || box.height <= 0) continue;
          l = Math.min(l, box.left); t = Math.min(t, box.top);
          r = Math.max(r, box.right); b = Math.max(b, box.bottom);
        }
        return Number.isFinite(l) ? { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t } : null;
      };
      return {
        enabled, open, pinned, submenuOpen, hoveredId,
        leftRect: measureEye(leftEye),
        rightRect: measureEye(rightEye),
        layout: lastLayout,
      };
    },
  };
}

// Use the visible DOM hit target so a HUD/panel always wins over a mesh behind it.
export function createHandUI(canvas, {
  snapMargin = 16, dwellMs = 750, onHoverChange, onPress,
  onDragStart, onDragMove, onDragEnd,
} = {}) {
  let hovered = null;
  let dragged = null;
  let dwellStart = 0;
  let dwellTriggered = false;
  const interactiveSelector = [
    '.action-buttons button', '.ar-top-bar button', '.ar-bottom-bar button',
    '.cad-panel button', '.detail-tools button', '.ar-optics-panel button',
    '.ar-optics-panel input[type="range"]', '.device-library button', '.guide-modal button',
    '.ar-tag-item[role="button"]', '[data-hand-drag]', '[role="button"]', 'button', 'summary',
  ].join(', ');

  function canUse(element) {
    return Boolean(element && element.isConnected && !element.matches(':disabled, [aria-disabled="true"]') &&
      !element.closest('[hidden], [inert]') && element.getClientRects().length);
  }

  // Find the nearest usable control within snapMargin px when the pointer is
  // slightly outside a button/hotspot edge (magnetic targeting).
  function findMagneticTarget(point) {
    if (snapMargin <= 0) return null;
    let best = null;
    let bestDist = Infinity;
    const candidates = document.querySelectorAll(interactiveSelector);
    for (const el of candidates) {
      if (!canUse(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const dx = Math.max(r.left - point.x, 0, point.x - r.right);
      const dy = Math.max(r.top - point.y, 0, point.y - r.bottom);
      const edgeDist = Math.hypot(dx, dy);
      if (edgeDist > snapMargin) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const centerDist = Math.hypot(point.x - cx, point.y - cy);
      if (edgeDist < bestDist || (edgeDist === bestDist && centerDist < (best?.centerDist ?? Infinity))) {
        const centerHit = document.elementFromPoint(cx, cy);
        if (centerHit && (centerHit === el || el.contains(centerHit))) {
          bestDist = edgeDist;
          best = { el, cx, cy, centerDist };
        }
      }
    }
    return best;
  }

  // Mirror the browser's native mouse hit-testing. AR visual layers use
  // pointer-events: none, so they are naturally ignored while a modal or HUD
  // panel correctly prevents clicks from reaching controls behind it.
  function resolveAt(point) {
    const hit = document.elementFromPoint(point.x, point.y);
    let target = hit?.closest(interactiveSelector) || null;
    let snapped = null;
    if (!canUse(target)) {
      const magnetic = findMagneticTarget(point);
      if (magnetic) {
        target = magnetic.el;
        snapped = { x: magnetic.cx, y: magnetic.cy };
      }
    } else {
      const r = target.getBoundingClientRect();
      snapped = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { hit, target, element: canUse(target) ? target : null, snapPoint: snapped };
  }

  function probe(point) {
    const { hit, target, element, snapPoint } = resolveAt(point);
    // Disabled controls and empty regions of a visible UI panel should still
    // block model interaction, just as they do for a physical mouse click.
    const blocked = Boolean(hit && hit !== canvas && (target || hit.closest(
      '.ar-top-bar, .ar-bottom-bar, .action-buttons, .cad-panel, .detail-tools, .ar-optics-panel, ' +
      '.gesture-guide-content, .device-library, .guide-modal, .telemetry-rail, .model-status')));
    const enabled = canUse(element);
    const label = element?.getAttribute('aria-label') || element?.textContent.trim().replace(/\s+/g, ' ') || '';
    return { element, blocked: blocked || Boolean(element), enabled, label, snapPoint };
  }
  function clear() {
    hovered?.classList.remove('hand-hover');
    hovered = null;
    dwellStart = 0;
    dwellTriggered = false;
  }
  function hover(point, now = performance.now()) {
    const hit = probe(point);
    if (hovered !== hit.element) {
      clear();
      hovered = hit.element;
      hovered?.classList.add('hand-hover');
      if (hovered && hit.enabled) {
        dwellStart = now;
        onHoverChange?.(hovered, hit);
      }
    }
    let dwellProgress = 0;
    if (dwellMs > 0 && hovered && hit.enabled && !hovered.matches('[data-hand-drag]') && dwellStart > 0 && !dwellTriggered) {
      dwellProgress = Math.min(1, Math.max(0, (now - dwellStart) / dwellMs));
      if (dwellProgress >= 1) {
        dwellTriggered = true;
        press(hit);
      }
    }
    return { ...hit, dwellProgress, dwellClicked: dwellTriggered };
  }
  function press(hit) {
    if (!hit.enabled || !hit.element?.isConnected || hit.element.matches(':disabled, [aria-disabled="true"]')) return false;
    hit.element.focus({ preventScroll: true });
    hit.element.classList.remove('hand-clicked');
    // A native click also supports summary's default open/close action.
    hit.element.click();
    onPress?.(hit.element, hit);
    hit.element.classList.add('hand-clicked');
    setTimeout(() => hit.element.classList.remove('hand-clicked'), 250);
    return true;
  }
  function beginDrag(hit, point) {
    if (!hit.enabled || !hit.element?.matches('[data-hand-drag]')) return false;
    if (onDragStart?.(hit.element, point) === false) return false;
    dragged = hit.element;
    dragged.classList.add('hand-dragging');
    return true;
  }
  function moveDrag(point) {
    if (!dragged?.isConnected) return false;
    onDragMove?.(dragged, point);
    return true;
  }
  function endDrag() {
    if (!dragged) return false;
    const element = dragged;
    dragged = null;
    element.classList.remove('hand-dragging');
    onDragEnd?.(element);
    return true;
  }
  return { probe, hover, press, beginDrag, moveDrag, endDrag, clear };
}

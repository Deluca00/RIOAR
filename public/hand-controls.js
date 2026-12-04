import { isPinching, dist2D, handScale, GestureDebouncer } from './gestures.js';
import { createAirGestures } from './air-gestures.js?v=3';

// Gesture state is separate from rendering so lost tracking and pose changes
// re-anchor instead of making the model jump. All points are screen pixels.
export function createHandControls({ project, point, grab, inspect, rotation, rotate, zoom, status, clear, ui, palmMenu }) {
  const air = createAirGestures({ project, rotation, zoom, status });
  const debounce = new GestureDebouncer(3);
  let mode = 'NONE';
  let previous = null;
  let smoothPointer = null;
  let pinchTarget = null;
  let pinchOrigin = null;
  let pinchStarted = 0;
  let releaseStarted = null;
  let pendingAim = null;
  let pendingUI = null;
  let dragging = false;
  let uiDrag = false;
  let requiresRelease = false;
  let suppressPan = false;
  let lastTime = null;
  // This latch survives resets triggered inside a button's click handler.
  let uiHeld = false;
  let uiReleaseFrames = 0;

  // While a panel is being moved, the gesture must belong to the hand that
  // started the drag.  MediaPipe may reorder two visible hands, especially
  // when the wrist is rolled.  Keeping this screen-space anchor prevents a
  // momentary hand-order swap from making the panel jump or release.
  const dragHand = hands => {
    if (!uiDrag || !smoothPointer || hands.length < 2) return hands[0];
    return hands.reduce((closest, candidate) => {
      const closestDistance = dist2D(project(closest[8]), smoothPointer);
      const candidateDistance = dist2D(project(candidate[8]), smoothPointer);
      return candidateDistance < closestDistance ? candidate : closest;
    }, hands[0]);
  };
  const pinchRatio = hand => dist2D(hand[4], hand[8]) / handScale(hand);

  function reset({ preserveInertia = false, preservePalmMenu = false } = {}) {
    if (!preserveInertia) air.stop();
    requiresRelease ||= mode === 'PINCH';
    suppressPan ||= Boolean(pinchTarget);
    grab.release(); // Lost tracking drops at the last valid position; never clicks.
    if (uiDrag) ui?.endDrag?.();
    uiDrag = false;
    if (!preservePalmMenu) palmMenu?.onTrackingReset?.();
    debounce.reset();
    mode = 'NONE';
    previous = smoothPointer = lastTime = null;
    pinchTarget = pinchOrigin = releaseStarted = null;
    pendingAim = pendingUI = null;
    dragging = false;
    clear();
  }

  function update(results, now = performance.now()) {
    const hands = results?.landmarks?.filter(hand => hand.length >= 21 &&
      hand.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) || [];
    if (!hands.length) {
      if (palmMenu?.updateHands([], results, now, lastTime !== null ? Math.max(0.001, Math.min((now - lastTime) / 1000, 0.1)) : 1 / 30)) {
        air.stop();
        grab.release();
        clear();
        return;
      }
      if (mode === 'SWIPE' || mode === 'DUAL') {
        if (lastTime !== null && now - lastTime <= 150) air.release();
        else air.stop();
      }
      reset({ preserveInertia: air.coasting });
      if (!air.coasting) status('CHỜ BÀN TAY · VẪY ĐỂ XOAY · TRỎ VÀ NHÉO ĐỂ CHỌN/CẦM');
      return;
    }
    if (air.coasting) air.stop();
    if (lastTime !== null && now - lastTime > 650) reset({ preservePalmMenu: true });
    const dt = lastTime === null ? 1 / 30 : Math.max(0.001, Math.min((now - lastTime) / 1000, 0.1));
    lastTime = now;

    // A panel drag owns the hand until the user releases it.  Do not let an
    // open-palm classifier steal the interaction simply because the wrist was
    // tilted while pinching.
    if (!uiDrag && palmMenu?.updateHands(hands, results, now, dt)) {
      air.stop();
      if (uiDrag) { ui?.endDrag?.(); uiDrag = false; }
      pinchTarget = null;
      dragging = false;
      grab.release();
      debounce.reset();
      mode = 'NONE';
      previous = smoothPointer = null;
      clear();
      return;
    }
    const hand = dragHand(hands);
    const stillClosed = hand => dist2D(hand[4], hand[8]) / handScale(hand) < 0.48;
    if (uiHeld) {
      if (hands.some(stillClosed)) {
        uiReleaseFrames = 0;
        point(project(hand[8]), true);
        status('ĐÃ CHẠM · TÁCH HAI NGÓN RỒI CHẠM LẠI ĐỂ CLICK TIẾP');
        return;
      }
      if (++uiReleaseFrames < 3) return;
      uiHeld = false;
      uiReleaseFrames = 0;
    }
    const airMode = air.classify(hands);
    if (pinchTarget && hands.length !== 1) {
      reset();
      status('ĐÃ ĐẶT LINH KIỆN · THẢ NHÉO TRƯỚC KHI CẦM TIẾP');
      return;
    }
    if (requiresRelease && hands.some(stillClosed) && airMode !== 'BRAKE') {
      debounce.reset();
      status('THẢ NHÉO RỒI NHÉO LẠI ĐỂ CẦM LINH KIỆN');
      return;
    }
    // A wider release threshold prevents an already held part flickering loose.
    // Entry remains precise, but a latched panel drag accepts a wider release
    // envelope.  Perspective foreshortening makes a real thumb/index pinch
    // appear farther apart when the wearer rolls the hand toward the camera.
    // Releasing still requires three stable open frames below, so this cannot
    // turn a brief tracking wobble into an endless drag.
    const pinched = uiDrag
      ? pinchRatio(hand) < 0.62
      : mode === 'PINCH' ? stillClosed(hand) : isPinching(hand);
    // Floating 3D hotspot tags sit over mesh centres; let pinch-drag grab the mesh
    // underneath (quick pinch+release still inspects it), while real HUD controls block.
    const probeBlockingUI = pt => {
      const hit = ui?.probe(pt);
      return hit?.element?.classList?.contains('ar-tag-item') ? null : hit;
    };
    const uiHit = probeBlockingUI(project(hand[8]));
    const rawMode = uiDrag ? (pinched ? 'PINCH' : 'POINT')
      : pinchTarget && pinched ? 'PINCH'
      : hands.length === 1 && uiHit?.blocked ? (pinched ? 'PINCH' : 'POINT')
      : hands.length >= 2 ? airMode
      : airMode === 'BRAKE' ? 'BRAKE'
      : pinched ? 'PINCH'
        : airMode || 'POINT';
    // Capture the intended target at the first close frame, before the index
    // fingertip shifts toward the thumb. The debouncer still confirms pinch.
    if (rawMode === 'PINCH' && mode !== 'PINCH' && !pendingAim) {
      pendingAim = { ...(smoothPointer || project(hand[8])) };
      const hit = probeBlockingUI(pendingAim);
      pendingUI = hit?.blocked ? hit : null;
    } else if (rawMode !== 'PINCH' && mode !== 'PINCH') {
      pendingAim = pendingUI = null;
    }
    if (rawMode === 'BRAKE') air.stop();
    if (mode === 'PINCH' && rawMode !== 'PINCH') releaseStarted ??= now;
    else releaseStarted = null;
    const stable = debounce.update(rawMode);
    // Stop motion immediately while a new pose is being confirmed.
    if (stable !== rawMode) {
      air.stop();
      previous = null;
      return;
    }
    requiresRelease = false;
    const changed = mode !== stable;
    // Keep the button aimed at just before the fingers close. Closing a pinch
    // naturally shifts the index tip; don't let that knock the click off target.
    const aim = changed && stable === 'PINCH' && pendingAim &&
      Math.hypot(project(hand[8]).x - pendingAim.x,
        project(hand[8]).y - pendingAim.y) < 85 ? { ...pendingAim } : null;
    if (changed) {
      if (mode === 'PINCH') {
        if (uiDrag) {
          ui?.endDrag?.();
          uiDrag = false;
          suppressPan = true;
        }
        const tapped = pinchTarget && !dragging && (releaseStarted ?? now) - pinchStarted < 750;
        const target = pinchTarget;
        suppressPan = Boolean(target) && !tapped;
        pinchTarget = null;
        grab.release();
        if (tapped && (stable === 'POINT' || stable === 'SWIPE')) inspect(target);
      }
      previous = null;
      smoothPointer = aim;
      pinchOrigin = releaseStarted = null;
      if (mode === 'PINCH') pendingAim = pendingUI = null;
      dragging = false;
      air.stop();
      clear();
    }
    mode = stable;

    if (['SWIPE', 'DUAL', 'SUPPORT', 'BRAKE'].includes(mode)) {
      if (suppressPan && mode === 'SWIPE') {
        status('ĐÃ ĐẶT LINH KIỆN · TRỎ NGÓN TAY ĐỂ CHỌN TIẾP');
        return;
      }
      if (mode === 'BRAKE') suppressPan = false;
      air.update(hands, results, dt, mode);
      return;
    }

    const target = project(hand[8]);
    const alpha = 1 - Math.exp(-15 * dt);
    if (!smoothPointer) smoothPointer = { ...target };
    else if (!aim) {
      const stepDx = target.x - smoothPointer.x;
      const stepDy = target.y - smoothPointer.y;
      if (Math.hypot(stepDx, stepDy) > 1.5) {
        smoothPointer.x += stepDx * alpha;
        smoothPointer.y += stepDy * alpha;
      }
    }
    const pointedUI = point(smoothPointer, mode === 'PINCH');
    if (mode === 'PINCH') {
      if (changed) {
        if (pendingAim && !aim) {
          uiHeld = true;
          uiReleaseFrames = 0;
          pendingAim = pendingUI = null;
          status('MỤC TIÊU ĐÃ DI CHUYỂN · THẢ NHÉO RỒI TRỎ LẠI');
          return;
        }
        // A press commits to the pre-pinch focus. Never retarget a neighboring
        // control during the three frames used to recognize the gesture.
        const hit = pendingUI;
        if (hit?.blocked) {
          if (hit.element?.matches('[data-hand-drag]') && ui?.beginDrag?.(hit, smoothPointer)) {
            uiDrag = true;
            pendingAim = pendingUI = null;
            air.stop();
            status('ĐANG GIỮ BẢNG CÔNG CỤ · DI CHUYỂN TAY · THẢ NHÉO ĐỂ ĐẶT');
            return;
          }
          uiHeld = true;
          uiReleaseFrames = 0;
          pendingAim = pendingUI = null;
          air.stop();
          const clicked = ui.press(hit);
          status(clicked ? `ĐÃ CLICK: ${hit.label} · TÁCH HAI NGÓN ĐỂ BẤM TIẾP`
            : hit.element ? 'NÚT CHƯA KHẢ DỤNG · TÁCH HAI NGÓN ĐỂ THỬ LẠI' : 'TRỎ VÀO MỘT NÚT RỒI CHẠM HAI NGÓN ĐỂ CLICK');
          return;
        }
        pinchTarget = grab.begin(smoothPointer);
        pinchOrigin = { ...smoothPointer };
        pinchStarted = now;
        pendingAim = pendingUI = null;
      }
      if (uiDrag) {
        ui?.moveDrag?.(smoothPointer);
        previous = { ...smoothPointer };
        status('ĐANG KÉO BẢNG CÔNG CỤ · THẢ NHÉO ĐỂ LƯU VỊ TRÍ');
        return;
      }
      if (pinchTarget) {
        const travelled = Math.hypot(smoothPointer.x - pinchOrigin.x, smoothPointer.y - pinchOrigin.y);
        dragging ||= travelled >= 22 || now - pinchStarted >= 700;
        if (dragging) grab.move(smoothPointer);
      } else if (previous) {
        rotate(smoothPointer.x - previous.x, smoothPointer.y - previous.y);
      }
      previous = { ...smoothPointer };
      status(pinchTarget
        ? dragging ? 'ĐANG CẦM LINH KIỆN · DI CHUYỂN TAY · THẢ NHÉO ĐỂ ĐẶT'
          : 'GIỮ NHÉO ĐỂ CẦM · NHÉO NHANH RỒI THẢ ĐỂ XEM CHI TIẾT'
        : 'NHÉO VÀ KÉO Ở KHOẢNG TRỐNG: XOAY GÓC NHÌN');
    } else {
      suppressPan = false;
      status(pointedUI?.element ? `${pointedUI.label} · CHẠM NGÓN CÁI + TRỎ ĐỂ CLICK`
        : 'TRỎ VÀO NÚT/LINH KIỆN · CHẠM NGÓN CÁI + TRỎ ĐỂ CHỌN');
    }
  }
  return { update, reset, tick: air.tick, get coasting() { return air.coasting; },
    get mode() { return mode; }, get dragging() { return dragging; } };
}

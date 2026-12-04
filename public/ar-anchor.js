import * as THREE from 'three';

const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _yawQ = new THREE.Quaternion();
const _imuQ = new THREE.Quaternion();
const _desiredQ = new THREE.Quaternion();

export function wrapAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Extract horizontal yaw angle around world +Y from a camera/head quaternion.
 * Yaw = 0 faces -Z, positive yaw turns left toward -X.
 */
export function extractHorizontalYaw(quat) {
  _fwd.set(0, 0, -1).applyQuaternion(quat);
  if (Math.hypot(_fwd.x, _fwd.z) < 1e-3) {
    _up.set(0, 1, 0).applyQuaternion(quat);
    return Math.atan2(_up.x, _up.z);
  }
  return Math.atan2(-_fwd.x, -_fwd.z);
}

/**
 * Compute world camera quaternion by shifting a gravity-leveled IMU head
 * quaternion around world +Y by yawOffsetRad.
 */
export function computeAnchoredCameraQuaternion(imuQuatArray, yawOffsetRad, out = new THREE.Quaternion()) {
  _imuQ.set(imuQuatArray[0], imuQuatArray[1], imuQuatArray[2], imuQuatArray[3]).normalize();
  _yawQ.setFromAxisAngle(_yAxis, yawOffsetRad);
  return out.copy(_yawQ).multiply(_imuQ).normalize();
}

/**
 * Complementary visual-inertial yaw fusion: pulls IMU horizontal yaw offset
 * smoothly toward visual Marker 0 heading while ignoring POSIT planar flips.
 */
export function fuseImuAndMarkerYaw({
  yawOffset,
  imuCamQuat,
  markerAnchorCamQuat,
  markerRefQuat,
  markerCurrentQuat,
  gain = 0.08,
  maxJumpRad = Math.PI / 3,
}) {
  const markerDelta = markerRefQuat.clone().invert().multiply(markerCurrentQuat);
  const markerCamQuat = markerAnchorCamQuat.clone().multiply(markerDelta).normalize();
  const markerYaw = extractHorizontalYaw(markerCamQuat);
  const imuYaw = extractHorizontalYaw(imuCamQuat);
  const err = wrapAngle(markerYaw - imuYaw);
  if (Math.abs(err) > maxJumpRad) {
    return { yawOffset, rejected: true, err };
  }
  return { yawOffset: wrapAngle(yawOffset + err * gain), rejected: false, err };
}

/**
 * Hybrid AR Spatial Anchoring Engine:
 * - Primary (when connected): Raspberry Pi MPU-6050 100+ Hz AHRS stream (/api/imu/stream)
 *   for 360-degree low-latency head tracking with gravity horizon lock.
 * - Drift Lock & Anchor Ref: ArUco Marker 0 (marker-worker.js) cancels long-term gyro
 *   yaw drift whenever Marker 0 enters the camera FOV, and acts as fallback if no MPU exists.
 */
export function createARAnchor({
  video,
  camera,
  controls,
  onStatus = () => {},
  onImuTelemetry = () => {},
  onModeChange = () => {},
  imuBaseUrl = '',
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let worker = null;
  let workerBusy = false;
  let enabled = false;
  let lastFrameTime = -1;
  let lastWorkerSent = 0;

  // Marker-0 state
  let lastMarkerSeen = -Infinity;
  let markerCurrent = null;
  let markerRef = null;
  let markerAnchorCamQuat = null;
  let markerRejectStreak = 0;

  // IMU state (always monitored lightly or via SSE while anchored)
  let imuSource = null;
  let imuProbeTimer = null;
  let imuState = {
    available: false,
    connected: false,
    chip: 'NONE',
    hz: 0,
    epoch: 0,
    quat: [0, 0, 0, 1],
    raw_quat: [0, 0, 0, 1],
    euler_deg: [0, 0, 0],
    gyro_dps: [0, 0, 0],
    stationary: false,
    mount_preset: 'flat_z_up',
    cal_state: 'ready',
    temp_c: 0,
  };
  let lastImuSeen = -Infinity;
  let yawOffset = 0;
  let imuNeedsAlign = true;
  let oldControlsEnabled = true;
  let markerTracking = false;
  let anchorTarget = new THREE.Vector3();
  const anchorBaseCamQuat = new THREE.Quaternion();
  const localRefRawQuat = new THREE.Quaternion();
  let useLocalRefQuat = false;
  let pendingOriginEpoch = 0;
  let pendingOriginAt = -Infinity;

  const status = text => onStatus(text);
  const hasFreshImu = (now = performance.now()) => Boolean(imuState.connected && (now - lastImuSeen) < 2500);
  const hasFreshMarker = (now = performance.now()) => Boolean(markerCurrent && (now - lastMarkerSeen) < 500);

  function applyImuSnapshot(data) {
    if (!data || typeof data !== 'object') return;
    imuState = { ...imuState, ...data };
    if (data.connected && Array.isArray(data.quat) && data.quat.length === 4) {
      lastImuSeen = performance.now();
      if (pendingOriginEpoch && typeof data.epoch === 'number' && data.epoch >= pendingOriginEpoch) {
        // Backend reset_origin synced cleanly: switch seamlessly from local delta to backend epoch!
        useLocalRefQuat = false;
        pendingOriginEpoch = 0;
      }
    }
    onImuTelemetry(imuState);
  }

  async function probeImuOnce() {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${imuBaseUrl}/api/imu/state`, { cache: 'no-store', signal: controller.signal });
      clearTimeout(t);
      if (!res.ok) return imuState;
      const data = await res.json();
      applyImuSnapshot(data);
    } catch {
      // Desktop/offline host without IMU endpoint
    }
    return imuState;
  }

  function startImuStream() {
    if (imuSource || typeof EventSource === 'undefined') return;
    try {
      imuSource = new EventSource(`${imuBaseUrl}/api/imu/stream`);
      imuSource.addEventListener('imu', evt => {
        try {
          applyImuSnapshot(JSON.parse(evt.data));
        } catch {}
      });
      imuSource.onerror = () => {
        // Keep EventSource auto-retrying natively unless disabled
      };
    } catch {
      imuSource = null;
    }
  }

  function stopImuStream() {
    if (imuSource) {
      try { imuSource.close(); } catch {}
      imuSource = null;
    }
  }

  // Probe once at startup so UI knows immediately if Pi 5 has MPU-6050 hardware.
  probeImuOnce();
  imuProbeTimer = setInterval(() => {
    if (!enabled) probeImuOnce();
  }, 5000);

  function computeHeadQuat(out = _imuQ) {
    const rawArr = Array.isArray(imuState.raw_quat) && imuState.raw_quat.length === 4 ? imuState.raw_quat : imuState.quat;
    const relArr = imuState.quat;
    if (useLocalRefQuat) {
      out.set(rawArr[0], rawArr[1], rawArr[2], rawArr[3]).normalize();
      return out.premultiply(localRefRawQuat.clone().invert()).normalize();
    }
    return out.set(relArr[0], relArr[1], relArr[2], relArr[3]).normalize();
  }

  function computeWorldCamQuat(out = _desiredQ) {
    computeHeadQuat(_imuQ);
    _yawQ.setFromAxisAngle(_yAxis, yawOffset);
    // Apply yaw correction around room +Y on top of neutral anchored camera facing robot
    return out.copy(_yawQ).multiply(anchorBaseCamQuat).multiply(_imuQ).normalize();
  }

  function formatActiveStatus(now = performance.now()) {
    const imuLive = hasFreshImu(now);
    const markerLive = hasFreshMarker(now);
    if (imuLive && markerLive) {
      return `🧭 NEO AR: MPU-6050 (${Math.round(imuState.hz || 100)}Hz) + MARKER 0`;
    }
    if (imuLive) {
      return `🧭 NEO AR: MPU-6050 360° (${Math.round(imuState.hz || 100)}Hz)`;
    }
    if (markerLive) {
      return '◎ NEO AR: ĐANG THEO DÕI MARKER 0';
    }
    return imuState.available
      ? '🧭 NEO AR: ĐANG KẾT NỐI MPU-6050…'
      : '◎ NEO AR: ĐƯA MARKER 0 VÀO CAMERA';
  }

  function recenter() {
    if (!enabled) return true;
    const now = performance.now();
    const imuLive = hasFreshImu(now);
    const markerLive = hasFreshMarker(now);
    if (!imuLive && !markerLive) {
      status('NEO: CẦN MPU HOẶC MARKER — CHƯA ĐẶT GỐC');
      return false;
    }
    if (imuLive) {
      // Anchor the exact startup camera framing directly at the current physical pose
      // and reset MPU origin to (0°, 0°, 0°) at this spot.
      anchorTarget.copy(controls.target);
      anchorBaseCamQuat.copy(camera.quaternion);
      camera.updateMatrixWorld();

      const rawArr = Array.isArray(imuState.raw_quat) && imuState.raw_quat.length === 4 ? imuState.raw_quat : imuState.quat;
      localRefRawQuat.set(rawArr[0], rawArr[1], rawArr[2], rawArr[3]).normalize();
      useLocalRefQuat = true;
      yawOffset = 0;
      imuNeedsAlign = false;
      pendingOriginEpoch = (imuState.epoch || 0) + 1;
      pendingOriginAt = now;
      fetch(`${imuBaseUrl}/api/imu/calibrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_origin' }),
      })
        .then(r => r.ok ? r.json() : null)
        .then(res => {
          if (res?.state) applyImuSnapshot(res.state);
          else if (typeof imuState.epoch !== 'number' || imuState.epoch === 0) {
            pendingOriginEpoch = 0;
          }
        })
        .catch(() => {});
    }
    if (markerLive) {
      markerRef = markerCurrent.clone();
      markerAnchorCamQuat = camera.quaternion.clone();
      markerRejectStreak = 0;
    } else {
      markerRef = null;
      markerAnchorCamQuat = null;
    }
    status(imuLive ? '🧭 ĐÃ ĐẶT GỐC MPU & KHÔNG GIAN AR TẠI ĐÂY (0°)' : '◎ ĐÃ ĐẶT HƯỚNG MARKER TRƯỚC MẶT');
    return true;
  }

  function startMarkerWorker() {
    if (worker || typeof Worker === 'undefined') return;
    worker = new Worker('./marker-worker.js');
    worker.onmessage = ({ data }) => {
      workerBusy = false;
      if (!enabled || !data?.pose) return;
      const r = data.pose.rotation;
      if (!r?.flat?.().every(Number.isFinite)) return;
      // POSIT uses +X right, +Y up, +Z forward. Conjugate with Z reflection, invert to head pose.
      const mat = new THREE.Matrix4().set(
        r[0][0], r[0][1], -r[0][2], 0,
        r[1][0], r[1][1], -r[1][2], 0,
        -r[2][0], -r[2][1], r[2][2], 0,
        0, 0, 0, 1
      );
      const q = new THREE.Quaternion().setFromRotationMatrix(mat).normalize().invert();
      const now = performance.now();
      markerCurrent = q;
      lastMarkerSeen = now;

      if (hasFreshImu(now) && !imuNeedsAlign) {
        if (!markerRef || !markerAnchorCamQuat) {
          markerRef = q.clone();
          computeWorldCamQuat(_desiredQ);
          markerAnchorCamQuat = _desiredQ.clone();
          markerRejectStreak = 0;
        } else {
          computeWorldCamQuat(_desiredQ);
          const fused = fuseImuAndMarkerYaw({
            yawOffset,
            imuCamQuat: _desiredQ,
            markerAnchorCamQuat,
            markerRefQuat: markerRef,
            markerCurrentQuat: q,
          });
          if (fused.rejected) {
            markerRejectStreak += 1;
            if (markerRejectStreak >= 4) {
              // Marker physically moved cleanly to a new reference orientation; re-seed anchor
              markerRef = q.clone();
              markerAnchorCamQuat = _desiredQ.clone();
              markerRejectStreak = 0;
            }
          } else {
            yawOffset = fused.yawOffset;
            markerRejectStreak = 0;
          }
        }
      } else if (!markerRef) {
        markerRef = q.clone();
        markerAnchorCamQuat = camera.quaternion.clone();
      }
      status(formatActiveStatus(now));
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      if (!hasFreshImu()) {
        setEnabled(false);
        status('NEO: LỖI BỘ THEO DÕI MARKER');
      }
    };
  }

  function setEnabled(value) {
    const next = Boolean(value);
    if (next === enabled) return;
    enabled = next;
    markerRef = null;
    markerAnchorCamQuat = null;
    markerCurrent = null;
    markerTracking = false;
    workerBusy = false;
    imuNeedsAlign = true;
    markerRejectStreak = 0;

    if (!enabled) {
      worker?.terminate();
      worker = null;
      stopImuStream();
      controls.enabled = oldControlsEnabled;
      const dist = camera.position.distanceTo(controls.target);
      if (dist > 0.05) {
        // Restore OrbitControls target smoothly along view or keep anchor target
        camera.up.set(0, 1, 0);
      }
      status('NEO AR: TẮT');
      onModeChange(false);
      return;
    }

    oldControlsEnabled = controls.enabled;
    controls.enabled = false;
    anchorTarget.copy(controls.target);
    startImuStream();
    startMarkerWorker();
    if (hasFreshImu()) {
      recenter();
    } else {
      status(imuState.available ? '🧭 NEO AR: ĐANG BẬT MPU-6050…' : '◎ NEO: ĐƯA MARKER 0 VÀO CAMERA');
    }
    onModeChange(true);
  }

  function update(now = performance.now()) {
    if (!enabled) return;

    // 1. Poll camera video asynchronously for ArUco Marker 0 when video stream is active
    if (video && video.readyState >= 2 && video.videoWidth > 0 && worker && !workerBusy && now - lastWorkerSent > 150 && video.currentTime !== lastFrameTime) {
      lastWorkerSent = now;
      lastFrameTime = video.currentTime;
      workerBusy = true;
      canvas.height = Math.max(1, Math.round(320 * video.videoHeight / video.videoWidth));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer;
      worker.postMessage({ pixels, width: canvas.width, height: canvas.height, focal: canvas.width, id: 0 }, [pixels]);
    }

    // 2. Primary: Live MPU-6050 100+ Hz AHRS head tracking
    const imuLive = hasFreshImu(now);
    const markerLive = hasFreshMarker(now);

    if (imuLive) {
      if (imuNeedsAlign) recenter();
      computeWorldCamQuat(_desiredQ);
      camera.quaternion.slerp(_desiredQ, 0.55);
      camera.updateMatrixWorld();
      if (markerTracking !== markerLive) {
        markerTracking = markerLive;
        status(formatActiveStatus(now));
      }
      return;
    }

    // 3. Fallback: Marker-0-only experimental pose tracking (e.g. desktop without MPU)
    if (!markerLive) {
      if (markerTracking) status('NEO: MẤT MARKER — GIỮ GÓC CUỐI');
      markerTracking = false;
      return;
    }
    markerTracking = true;
    const desired = markerAnchorCamQuat.clone().multiply(markerRef.clone().invert().multiply(markerCurrent));
    camera.quaternion.slerp(desired, 0.35);
    camera.updateMatrixWorld();
  }

  async function calibrate(action, payload = {}) {
    try {
      const res = await fetch(`${imuBaseUrl}/api/imu/calibrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (json.state) applyImuSnapshot(json.state);
      if (enabled && json.status === 'success' && (action === 'level' || action === 'nod_commit' || action === 'yaw_step' || action === 'preset')) {
        imuNeedsAlign = true;
        recenter();
      }
      return json;
    } catch (err) {
      return { status: 'error', message: err.message || 'Không gọi được /api/imu/calibrate' };
    }
  }

  function dispose() {
    if (imuProbeTimer) clearInterval(imuProbeTimer);
    stopImuStream();
    worker?.terminate();
    worker = null;
  }

  return {
    setEnabled,
    update,
    recenter,
    calibrate,
    probeImuOnce,
    dispose,
    get enabled() { return enabled; },
    get fresh() { return hasFreshImu() || hasFreshMarker(); },
    get markerFresh() { return hasFreshMarker(); },
    get imuFresh() { return hasFreshImu(); },
    get imuState() { return imuState; },
    get anchorTarget() { return anchorTarget; },
  };
}

/**
 * MediaPipe Hand Landmarker integration for AR Smart Glasses
 */

import { FilesetResolver, HandLandmarker } from './vendor/mediapipe/vision_bundle.mjs';
import { createHandednessStabilizer } from './handedness-stabilizer.js?v=1';

const LOCAL_WASM_ROOT = './vendor/mediapipe/wasm';
const CDN_WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [0, 13], [13, 14], [14, 15], [15, 16],// Ring
  [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [5, 9], [9, 13], [13, 17]             // Palm base
];

const FINGER_CHAINS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];
const PALM_POLY = [0, 1, 2, 5, 9, 13, 17];
const PALM_MESH_LINES = [
  [0, 5], [0, 9], [0, 13], [0, 17],
  [1, 2], [2, 5], [5, 9], [9, 13], [13, 17],
];
const MID_JOINTS = [2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19];
const TIP_INDICES = [4, 8, 12, 16, 20];
const HAND_PALETTES = [
  {
    meshFill: 'rgba(0, 240, 255, 0.11)',
    meshStroke: 'rgba(0, 240, 255, 0.30)',
    aura: 'rgba(0, 240, 255, 0.24)',
    core: 'rgba(216, 251, 255, 0.92)',
    accent: 'rgba(0, 240, 255, 0.88)',
    ring: 'rgba(130, 248, 255, 0.88)',
  },
  {
    meshFill: 'rgba(255, 216, 77, 0.11)',
    meshStroke: 'rgba(255, 216, 77, 0.30)',
    aura: 'rgba(255, 216, 77, 0.24)',
    core: 'rgba(255, 247, 204, 0.92)',
    accent: 'rgba(255, 216, 77, 0.90)',
    ring: 'rgba(255, 234, 140, 0.90)',
  },
];

export class ARHandTracker {
  constructor(videoElement, canvasElement, options = {}) {
    this.video = videoElement;
    this.canvas = canvasElement;
    this.ctx = canvasElement ? canvasElement.getContext('2d') : null;
    this.landmarker = null;
    this.isRunning = false;
    this.lastVideoTime = -1;
    this.lastDetectAt = 0;
    this.onResultsCallback = null;
    this.drawSkeleton = true;
    this.isPassthrough = false;
    this.paused = false;
    this.frameId = null;
    this._smoothState = new Map();

    this.isEmbeddedGpu = options.embeddedGpu ?? /aarch64|armv|raspberry/i.test(navigator.userAgent || '');
    this.numHands = options.numHands ?? 2;
    // Pi 5 default: prioritize a continuously tracked, responsive two-hand
    // interaction over stricter re-detection thresholds.  The model remains
    // exactly the same and keeps both hands enabled; this profile simply avoids
    // needlessly falling back to the expensive palm-detector pass.
    this.fastMode = options.fastMode ?? this.isEmbeddedGpu;
    this.minHandDetectionConfidence = options.minHandDetectionConfidence ?? (this.fastMode ? 0.35 : 0.45);
    this.minHandPresenceConfidence = options.minHandPresenceConfidence ?? (this.fastMode ? 0.35 : 0.45);
    this.minTrackingConfidence = options.minTrackingConfidence ?? (this.fastMode ? 0.30 : 0.45);
    // Try WebGL first even on Pi. The worker falls back to CPU if unavailable;
    // forcing CPU here measured only 9–10 FPS and made pinch/drag feel late.
    this.forceCpu = options.forceCpu ?? false;
    this.useWorker = options.useWorker ?? (typeof Worker !== 'undefined' && typeof createImageBitmap === 'function');
    this.worker = null;
    this.workerBusy = false;
    this.workerReqId = 0;
    this.delegate = null;
    this.lastDetectMs = 0;
    this.detectFps = 0;
    this._detectTimestamps = [];
    this._stabilizer = createHandednessStabilizer({
      isGlassesPov: () => typeof document !== 'undefined' && Boolean(document.body?.classList.contains('ar-glasses-mode')),
    });
    // Backpressure (workerBusy) paces detection naturally at full camera/CPU-worker throughput without 9Hz artificial cap.
    this.minDetectIntervalMs = options.minDetectIntervalMs ?? 0;
    this.detectWidth = options.detectWidth ?? (this.isEmbeddedGpu ? 192 : 0);
    this.detectHeight = options.detectHeight ?? (this.isEmbeddedGpu ? 144 : 0);
    this.detectCanvas = null;
    this.detectCtx = null;
    if (this.detectWidth > 0 && this.detectHeight > 0) {
      this.detectCanvas = document.createElement('canvas');
      this.detectCanvas.width = this.detectWidth;
      this.detectCanvas.height = this.detectHeight;
      this.detectCtx = this.detectCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  async _initWorker(onProgress = () => {}) {
    if (!this.useWorker || typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      return false;
    }
    const baseHref = typeof window !== 'undefined' ? window.location.href : '';
    if (!baseHref) return false;

    return new Promise((resolve) => {
      let settled = false;
      let worker = null;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { worker?.terminate(); } catch {}
        resolve(false);
      }, 12000);

      try {
        worker = new Worker(new URL('./hand-worker.js?v=2', baseHref).href);
      } catch {
        clearTimeout(timer);
        resolve(false);
        return;
      }

      worker.onmessage = (event) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'ready') {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.worker = worker;
          this.workerBusy = false;
          this.delegate = `worker:${msg.delegate || 'CPU'}`;
          onProgress(`MediaPipe HandLandmarker (${this.delegate}) đã sẵn sàng.`);
          resolve(true);
          return;
        }
        if (msg.type === 'error') {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            try { worker.terminate(); } catch {}
            resolve(false);
          }
          return;
        }
        if (msg.type === 'result') {
          this.workerBusy = false;
          if (!this.isRunning || this.paused) return;
          this._handleRawDetections(msg.results, performance.now(), msg.detectMs, msg.delegate);
          this._pumpWorkerFrame(performance.now());
          return;
        }
        if (msg.type === 'detect-error') {
          this.workerBusy = false;
          if (this.isRunning && !this.paused) this._pumpWorkerFrame(performance.now());
        }
      };

      worker.onerror = () => {
        this.workerBusy = false;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { worker.terminate(); } catch {}
          resolve(false);
        }
      };

      worker.postMessage({
        type: 'init',
        bundleUrl: new URL('./vendor/mediapipe/vision_bundle.mjs', baseHref).href,
        wasmUrl: new URL('./vendor/mediapipe/wasm', baseHref).href,
        modelUrl: new URL('./models/hand_landmarker.task', baseHref).href,
        numHands: this.numHands,
        forceCpu: this.forceCpu,
        minHandDetectionConfidence: this.minHandDetectionConfidence,
        minHandPresenceConfidence: this.minHandPresenceConfidence,
        minTrackingConfidence: this.minTrackingConfidence,
      });
    });
  }

  async initialize(onProgress = () => {}) {
    onProgress('Nạp mô hình nhận diện bàn tay MediaPipe...');

    if (await this._initWorker(onProgress)) {
      return true;
    }

    // Prefer local Edge WASM assets so Edge/Pi works without internet DNS
    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_ROOT);
    } catch (localErr) {
      console.warn('Không nạp được WASM local, chuyển sang CDN:', localErr);
      vision = await FilesetResolver.forVisionTasks(CDN_WASM_ROOT);
    }

    const baseOpts = {
      runningMode: 'VIDEO',
      numHands: this.numHands,
      minHandDetectionConfidence: this.minHandDetectionConfidence,
      minHandPresenceConfidence: this.minHandPresenceConfidence,
      minTrackingConfidence: this.minTrackingConfidence
    };

    const delegates = this.forceCpu ? ['CPU'] : ['GPU', 'CPU'];
    let lastErr = null;
    for (const delegate of delegates) {
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseOpts,
          baseOptions: {
            modelAssetPath: 'models/hand_landmarker.task',
            delegate
          }
        });
        this.delegate = `inline:${delegate}`;
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`${delegate} delegate không khả dụng, thử fallback:`, err);
      }
    }
    if (!this.landmarker) throw lastErr || new Error('Không khởi tạo được HandLandmarker');

    onProgress(`MediaPipe HandLandmarker (${this.delegate}) đã sẵn sàng.`);
    return true;
  }

  async startCamera(onProgress = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ truy cập camera qua getUserMedia.');
    }

    onProgress('Đang kết nối camera kính AR...');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: 'user',
        frameRate: { ideal: 24, max: 30 }
      },
      audio: false
    });
    
    this.video.srcObject = stream;
    await new Promise((resolve) => {
      this.video.onloadedmetadata = () => {
        this.video.play();
        resolve();
      };
    });
    
    this.isRunning = true;
    this.renderLoop();
    onProgress('Camera kính AR đã hoạt động.');
  }

  stopCamera() {
    this.stop();
    if (this.video.srcObject) {
      const tracks = this.video.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.video.srcObject = null;
    }
  }

  onResults(callback) {
    this.onResultsCallback = callback;
  }

  /**
   * Convenience: start the render loop (video must already be playing)
   * @param {Function} callback - called each frame with MediaPipe results
   */
  start(callback) {
    if (callback) this.onResultsCallback = callback;
    if (this.isRunning) return;
    this.lastVideoTime = -1;
    this.isRunning = true;
    this.renderLoop();
  }

  /**
   * Convenience: stop the render loop without stopping the video stream
   * (caller is responsible for stopping the stream itself)
   */
  stop() {
    this.isRunning = false;
    this.workerBusy = false;
    cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this._stabilizer?.reset();
    this._smoothState.clear();
    if (this.worker) {
      try { this.worker.postMessage({ type: 'close' }); } catch {}
      try { this.worker.terminate(); } catch {}
      this.worker = null;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) this.workerBusy = false;
  }

  getStats() {
    return {
      mode: this.worker ? 'worker' : 'inline',
      delegate: this.delegate || 'unknown',
      detectMs: Number(this.lastDetectMs.toFixed(1)),
      detectFps: Number(this.detectFps.toFixed(1)),
      profile: this.fastMode ? 'FAST' : 'PRECISION',
      hands: this.numHands,
      input: this.detectWidth > 0 ? `${this.detectWidth}x${this.detectHeight}` : 'native',
    };
  }

  _recordDetectTiming(now, detectMs) {
    if (Number.isFinite(detectMs)) this.lastDetectMs = detectMs;
    this._detectTimestamps.push(now);
    const cutoff = now - 1000;
    while (this._detectTimestamps.length > 0 && this._detectTimestamps[0] < cutoff) {
      this._detectTimestamps.shift();
    }
    if (this._detectTimestamps.length >= 2) {
      const span = now - this._detectTimestamps[0];
      this.detectFps = span > 0 ? ((this._detectTimestamps.length - 1) * 1000) / span : 0;
    } else if (this._detectTimestamps.length === 1 && detectMs > 0) {
      this.detectFps = Math.min(60, 1000 / detectMs);
    }
  }

  _handleRawDetections(rawDetections, now, detectMs = 0, delegate = null) {
    if (delegate) this.delegate = `worker:${delegate}`;
    this._recordDetectTiming(now, detectMs);
    const stabilized = this._stabilizer ? this._stabilizer.update(rawDetections, now) : rawDetections;
    const detections = this._smoothDetections(stabilized, now);

    if (this.ctx && this.canvas) {
      this.drawOverlay(detections);
    }

    if (this.onResultsCallback && detections) {
      this.onResultsCallback(detections);
    }
  }

  _smoothDetections(detections, now) {
    if (!detections?.landmarks?.length) {
      for (const [k, s] of this._smoothState) {
        if (now - s.at > 600) this._smoothState.delete(k);
      }
      return detections;
    }
    const isGlasses = typeof document !== 'undefined' && Boolean(document.body?.classList.contains('ar-glasses-mode'));
    const nextLandmarks = detections.landmarks.map((lm, idx) => {
      if (!lm || lm.length < 21) return lm;
      const rawCat = detections.handedness?.[idx]?.[0]?.categoryName;
      const side = (rawCat === 'Left' || rawCat === 'Right')
        ? (isGlasses ? rawCat : (rawCat === 'Left' ? 'Right' : 'Left'))
        : `slot-${idx}`;
      const palmX = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
      const palmY = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;
      const prev = this._smoothState.get(side);
      if (!prev || now - prev.at > 550 || Math.hypot(palmX - prev.palmX, palmY - prev.palmY) > 0.18) {
        const cloned = lm.map(p => ({ x: p.x, y: p.y, z: p.z || 0 }));
        this._smoothState.set(side, { at: now, palmX, palmY, landmarks: cloned });
        return cloned;
      }
      const dtSec = Math.max(0.012, Math.min((now - prev.at) / 1000, 0.25));
      const dist = Math.hypot(palmX - prev.palmX, palmY - prev.palmY);
      const speed = dist / dtSec;
      // Suppress micro-jitter when steady (dist < 0.032) while keeping deliberate motion snappy.
      const alpha = dist < 0.032
        ? 0.42
        : Math.max(0.58, Math.min(0.94, 0.58 + speed * 0.36));
      const smoothed = lm.map((p, i) => {
        const old = prev.landmarks[i];
        return {
          x: old.x + (p.x - old.x) * alpha,
          y: old.y + (p.y - old.y) * alpha,
          z: (old.z || 0) + ((p.z || 0) - (old.z || 0)) * alpha,
        };
      });
      this._smoothState.set(side, { at: now, palmX, palmY, landmarks: smoothed });
      return smoothed;
    });
    return { ...detections, landmarks: nextLandmarks };
  }

  _pumpWorkerFrame(now = performance.now()) {
    if (!this.isRunning || this.paused || !this.worker || this.workerBusy) return false;
    if ((now - this.lastDetectAt) < this.minDetectIntervalMs) return false;
    if (!this.video || this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) return false;

    this.workerBusy = true;
    this.lastVideoTime = this.video.currentTime;
    this.lastDetectAt = now;
    const reqId = ++this.workerReqId;
    const resizeOpts = (this.detectWidth > 0 && this.detectHeight > 0)
      ? { resizeWidth: this.detectWidth, resizeHeight: this.detectHeight }
      : undefined;
    createImageBitmap(this.video, resizeOpts)
      .then((bitmap) => {
        if (!this.isRunning || !this.worker || this.paused) {
          bitmap.close();
          this.workerBusy = false;
          return;
        }
        this.worker.postMessage({ type: 'detect', id: reqId, bitmap, timestampMs: now }, [bitmap]);
      })
      .catch(() => {
        this.workerBusy = false;
      });
    return true;
  }

  renderLoop() {
    if (!this.isRunning) return;

    const now = performance.now();
    if (this.worker) {
      this._pumpWorkerFrame(now);
    } else {
      const due = (now - this.lastDetectAt) >= this.minDetectIntervalMs;
      if (!this.paused && due && this.landmarker && this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.video.currentTime;
        this.lastDetectAt = now;
        try {
          let inputSource = this.video;
          if (this.detectCtx && this.detectCanvas) {
            this.detectCtx.drawImage(this.video, 0, 0, this.detectCanvas.width, this.detectCanvas.height);
            inputSource = this.detectCanvas;
          }
          const t0 = performance.now();
          const rawDetections = this.landmarker.detectForVideo(inputSource, now);
          this._handleRawDetections(rawDetections, now, performance.now() - t0);
        } catch (err) {
          console.warn('Bỏ qua lỗi frame MediaPipe:', err);
        }
      }
    }

    this.frameId = requestAnimationFrame(() => this.renderLoop());
  }

  getStereoMetrics() {
    const width = this.canvas.width || window.innerWidth;
    const height = this.canvas.height || window.innerHeight;
    const isStereo = typeof document !== 'undefined' && Boolean(document.body?.classList.contains('ar-stereo-mode'));
    const isGlasses = typeof document !== 'undefined' && Boolean(document.body?.classList.contains('ar-glasses-mode'));
    if (!isStereo) {
      return { isStereo: false, isGlasses, width, height, halfW: width, stereoDeltaX: 0 };
    }
    const rootStyle = typeof getComputedStyle !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const parseVw = (prop, fallback) => {
      const n = parseFloat(rootStyle?.getPropertyValue(prop) || '');
      return ((Number.isFinite(n) ? n : fallback) / 100) * width;
    };
    const eyeLeftX = parseVw('--ar-eye-left', 29);
    const eyeRightX = parseVw('--ar-eye-right', 71);
    const halfW = width / 2;
    const padX = Math.max(24, halfW * 0.05);
    const xMin = Math.max(padX, eyeLeftX - halfW * 0.44);
    const xMax = Math.min(halfW - 18, eyeLeftX + halfW * 0.42);
    const yPad = Math.max(10, height * 0.03);
    const yMin = yPad;
    const yMax = Math.max(yMin + 100, height - yPad);
    return {
      isStereo: true,
      isGlasses,
      width,
      height,
      halfW,
      eyeLeftX,
      eyeRightX,
      stereoDeltaX: eyeRightX - eyeLeftX,
      xMin,
      xMax,
      yMin,
      yMax,
    };
  }

  projectLandmark(point) {
    const width = this.canvas.width;
    const height = this.canvas.height;
    const metrics = this.getStereoMetrics();
    if (metrics.isStereo) {
      // Map physical camera hand zone [0.10..0.90] x [0.12..0.88] across the full
      // interactive Left-Eye workspace so both hands remain comfortably inside FOV
      // and can reach every radial sector, panel handle, modal, and 3D robot joint.
      const nx = metrics.isGlasses ? point.x : 1 - point.x;
      const ux = Math.max(-0.08, Math.min(1.08, (nx - 0.10) / 0.80));
      const uy = Math.max(-0.08, Math.min(1.08, (point.y - 0.12) / 0.76));
      return {
        x: Math.max(12, Math.min(metrics.halfW - 10, metrics.xMin + ux * (metrics.xMax - metrics.xMin))),
        y: Math.max(6, Math.min(height - 6, metrics.yMin + uy * (metrics.yMax - metrics.yMin))),
      };
    }
    const videoWidth = this.video.videoWidth || width;
    const videoHeight = this.video.videoHeight || height;
    const baseScale = metrics.isGlasses
      ? Math.min(width / videoWidth, height / videoHeight) * 0.82
      : Math.max(width / videoWidth, height / videoHeight);
    return {
      x: (width - videoWidth * baseScale) / 2 + point.x * videoWidth * baseScale,
      y: (height - videoHeight * baseScale) / 2 + point.y * videoHeight * baseScale,
    };
  }

  unprojectScreenPoint(sx, sy, topOffsetPx = 0) {
    const metrics = this.getStereoMetrics();
    const ry = sy - topOffsetPx;
    if (metrics.isStereo) {
      const lx = sx > metrics.halfW ? sx - metrics.stereoDeltaX : sx;
      const ux = (lx - metrics.xMin) / Math.max(1, metrics.xMax - metrics.xMin);
      const uy = (ry - metrics.yMin) / Math.max(1, metrics.yMax - metrics.yMin);
      const nx = 0.10 + ux * 0.80;
      return {
        x: metrics.isGlasses ? nx : 1 - nx,
        y: 0.12 + uy * 0.76,
        z: 0,
      };
    }
    const width = metrics.width;
    const height = metrics.height;
    const videoWidth = this.video.videoWidth || width;
    const videoHeight = this.video.videoHeight || height;
    const baseScale = metrics.isGlasses
      ? Math.min(width / videoWidth, height / videoHeight) * 0.82
      : Math.max(width / videoWidth, height / videoHeight);
    const px = metrics.isGlasses ? sx : width - sx;
    return {
      x: (px - (width - videoWidth * baseScale) / 2) / (videoWidth * baseScale),
      y: (ry - (height - videoHeight * baseScale) / 2) / (videoHeight * baseScale),
      z: 0,
    };
  }

  drawOverlay(detections) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    ctx.clearRect(0, 0, w, h);
    
    // In AR Passthrough mode, draw full video on canvas if needed
    if (this.isPassthrough) {
      ctx.drawImage(this.video, 0, 0, w, h);
      // Dark semi-transparent filter so 3D holograms pop out
      ctx.fillStyle = 'rgba(5, 8, 16, 0.45)';
      ctx.fillRect(0, 0, w, h);
    }
    
    if (!this.drawSkeleton || !detections?.landmarks?.length) return;

    const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
    const isEmb = this.isEmbeddedGpu;
    const metrics = this.getStereoMetrics();
    const isGlasses = metrics.isGlasses;

    const renderEyeHands = offsetX => {
      ctx.save();
      ctx.shadowBlur = 0;

      detections.landmarks.forEach((landmarks, handIndex) => {
        if (!landmarks || landmarks.length < 21) return;
        const rawPts = landmarks.map(p => {
          const proj = this.projectLandmark(p);
          return { x: proj.x + offsetX, y: proj.y };
        });
        const rawCat = detections.handedness?.[handIndex]?.[0]?.categoryName;
        const isRightHand = (rawCat === 'Left' || rawCat === 'Right')
          ? (isGlasses ? rawCat === 'Right' : rawCat === 'Left')
          : handIndex === 1;
        // Keep the rendered hand compact relative to the stereo AR model/menu while
        // anchoring the right pointer's fingertip so cursor aim stays pixel-exact.
        const drawScale = metrics.isStereo ? 0.62 : 0.78;
        const pivot = isRightHand
          ? rawPts[8]
          : {
              x: (rawPts[0].x + rawPts[5].x + rawPts[9].x + rawPts[13].x + rawPts[17].x) / 5,
              y: (rawPts[0].y + rawPts[5].y + rawPts[9].y + rawPts[13].y + rawPts[17].y) / 5,
            };
        const pts = rawPts.map(p => ({
          x: pivot.x + (p.x - pivot.x) * drawScale,
          y: pivot.y + (p.y - pivot.y) * drawScale,
        }));
        const palmLen = Math.max(Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y), 14);
        const palmCenter = {
          x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5,
          y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5,
        };
        const pal = HAND_PALETTES[isRightHand ? 1 : 0];

        // 1. Translucent Holographic Palm Mesh
        ctx.beginPath();
        PALM_POLY.forEach((idx, i) => {
          if (i === 0) ctx.moveTo(pts[idx].x, pts[idx].y);
          else ctx.lineTo(pts[idx].x, pts[idx].y);
        });
        ctx.closePath();
        ctx.fillStyle = pal.meshFill;
        ctx.fill();

        ctx.beginPath();
        PALM_MESH_LINES.forEach(([i, j]) => {
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
        });
        ctx.lineWidth = 1;
        ctx.strokeStyle = pal.meshStroke;
        ctx.stroke();

        // 2. Triton-Style Chamfered Tech Wrist Cuff
        const ax = (pts[9].x - pts[0].x) / palmLen;
        const ay = (pts[9].y - pts[0].y) / palmLen;
        const px = -ay;
        const py = ax;
        const hw = Math.max(9, palmLen * 0.40);
        const bd = Math.max(5.5, palmLen * 0.22);
        const bv = hw * 0.22;
        const fd = palmLen * 0.06;
        const wristPt = (u, v) => ({
          x: pts[0].x + ax * u + px * v,
          y: pts[0].y + ay * u + py * v,
        });
        const cuff = [
          wristPt(fd, -hw),
          wristPt(-(bd - bv), -hw),
          wristPt(-bd, -(hw - bv)),
          wristPt(-bd, hw - bv),
          wristPt(-(bd - bv), hw),
          wristPt(fd, hw),
        ];
        const traceCuff = () => {
          ctx.beginPath();
          cuff.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        };
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        traceCuff();
        ctx.lineWidth = isEmb ? 3.2 : 4.0;
        ctx.strokeStyle = pal.aura;
        ctx.stroke();
        traceCuff();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = pal.accent;
        ctx.stroke();

        // Wrist tick end-caps
        const capIn = hw * 0.22;
        const lCap = wristPt(fd, -hw + capIn);
        const rCap = wristPt(fd, hw - capIn);
        ctx.beginPath();
        ctx.moveTo(cuff[0].x, cuff[0].y);
        ctx.lineTo(lCap.x, lCap.y);
        ctx.moveTo(cuff[5].x, cuff[5].y);
        ctx.lineTo(rCap.x, rCap.y);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = pal.core;
        ctx.stroke();

        // 3. Palm Core HUD Reticle
        const coreR = Math.max(5.5, Math.min(12, palmLen * 0.16));
        const spin = nowSec * 0.9 + handIndex * 1.4;
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = pal.accent;
        for (const offset of [0, Math.PI]) {
          ctx.beginPath();
          ctx.arc(palmCenter.x, palmCenter.y, coreR, spin + offset, spin + offset + 1.15);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(palmCenter.x, palmCenter.y, 1.9, 0, Math.PI * 2);
        ctx.fillStyle = pal.core;
        ctx.fill();

        // 4. Tapered Dual-Pass Neon Finger Capsules
        ctx.lineCap = 'round';
        for (const chain of FINGER_CHAINS) {
          for (let s = 0; s < chain.length - 1; s++) {
            const p1 = pts[chain[s]];
            const p2 = pts[chain[s + 1]];
            const t = s / (chain.length - 2);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineWidth = (isEmb ? 4.2 : 5.0) - t * (isEmb ? 1.8 : 2.2);
            ctx.strokeStyle = pal.aura;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineWidth = 1.6 - t * 0.6;
            ctx.strokeStyle = pal.core;
            ctx.stroke();
          }
        }

        // 5. Minimalist Joint Micro-Diamonds & Fingertip Halo Rings
        const dSize = isEmb ? 1.8 : 2.1;
        ctx.fillStyle = pal.core;
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 0.9;
        for (const idx of MID_JOINTS) {
          const p = pts[idx];
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - dSize);
          ctx.lineTo(p.x + dSize, p.y);
          ctx.lineTo(p.x, p.y + dSize);
          ctx.lineTo(p.x - dSize, p.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        const haloR = isEmb ? 3.5 : 4.2;
        for (const idx of TIP_INDICES) {
          const p = pts[idx];
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = pal.ring;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = pal.core;
          ctx.fill();
        }

        // 6. Pinch Energy Tether & Secondary Pointer Aiming Reticle
        const thumbTip = pts[4];
        const indexTip = pts[8];
        const pinchRatio = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y) / palmLen;
        const pinchActive = pinchRatio < 0.34;
        if (pinchRatio < 0.65) {
          const tetherColor = pinchActive ? 'rgba(92, 255, 200, 0.95)' : pal.accent;
          const tetherAura = pinchActive ? 'rgba(92, 255, 200, 0.30)' : pal.aura;
          ctx.beginPath();
          ctx.moveTo(thumbTip.x, thumbTip.y);
          ctx.lineTo(indexTip.x, indexTip.y);
          ctx.lineWidth = 4;
          ctx.strokeStyle = tetherAura;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(thumbTip.x, thumbTip.y);
          ctx.lineTo(indexTip.x, indexTip.y);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = tetherColor;
          ctx.stroke();

          const mx = (thumbTip.x + indexTip.x) / 2;
          const my = (thumbTip.y + indexTip.y) / 2;
          ctx.beginPath();
          ctx.arc(mx, my, pinchActive ? 4.5 : 2.8, 0, Math.PI * 2);
          ctx.strokeStyle = tetherColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        if (isRightHand) {
          const proximity = Math.max(0, Math.min(1, (pinchRatio - 0.34) / 0.51));
          const aimR = (isEmb ? 6.0 : 7.0) + proximity * 5.5;
          const aimSpin = -nowSec * 1.6;
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = pinchActive ? 'rgba(92, 255, 200, 0.96)' : pal.ring;
          const arcSpan = (70 * Math.PI) / 180;
          const step = (120 * Math.PI) / 180;
          for (let k = 0; k < 3; k++) {
            const a0 = aimSpin + k * step;
            ctx.beginPath();
            ctx.arc(indexTip.x, indexTip.y, aimR, a0, a0 + arcSpan);
            ctx.stroke();
          }
        }
      });

      ctx.restore();
    };

    if (metrics.isStereo) {
      // Clip and render fused stereo hands symmetrically into both eye cells
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, metrics.halfW, h);
      ctx.clip();
      renderEyeHands(0);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(metrics.halfW, 0, w - metrics.halfW, h);
      ctx.clip();
      renderEyeHands(metrics.stereoDeltaX);
      ctx.restore();
    } else {
      renderEyeHands(0);
    }
  }
}

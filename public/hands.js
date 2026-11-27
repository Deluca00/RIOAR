/**
 * MediaPipe Hand Landmarker integration for AR Smart Glasses
 */

import { FilesetResolver, HandLandmarker } from './vendor/mediapipe/vision_bundle.mjs';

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

    this.isEmbeddedGpu = options.embeddedGpu ?? /aarch64|armv|raspberry/i.test(navigator.userAgent || '');
    this.numHands = options.numHands ?? 2;
    this.minDetectIntervalMs = options.minDetectIntervalMs ?? (this.isEmbeddedGpu ? 110 : 0);
    this.detectWidth = options.detectWidth ?? (this.isEmbeddedGpu ? 320 : 0);
    this.detectHeight = options.detectHeight ?? (this.isEmbeddedGpu ? 240 : 0);
    this.detectCanvas = null;
    this.detectCtx = null;
    if (this.detectWidth > 0 && this.detectHeight > 0) {
      this.detectCanvas = document.createElement('canvas');
      this.detectCanvas.width = this.detectWidth;
      this.detectCanvas.height = this.detectHeight;
      this.detectCtx = this.detectCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  async initialize(onProgress = () => {}) {
    onProgress('Nạp mô hình nhận diện bàn tay MediaPipe...');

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
      minHandDetectionConfidence: 0.45,
      minHandPresenceConfidence: 0.45,
      minTrackingConfidence: 0.45
    };

    // On Raspberry Pi / embedded GLES GPUs, TFLite GPU delegate stalls at <1 FPS; use CPU SIMD directly.
    if (this.isEmbeddedGpu) {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        ...baseOpts,
        baseOptions: {
          modelAssetPath: 'models/hand_landmarker.task',
          delegate: 'CPU'
        }
      });
    } else {
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseOpts,
          baseOptions: {
            modelAssetPath: 'models/hand_landmarker.task',
            delegate: 'GPU'
          }
        });
      } catch (gpuErr) {
        console.warn('GPU delegate không khả dụng, sử dụng CPU:', gpuErr);
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseOpts,
          baseOptions: {
            modelAssetPath: 'models/hand_landmarker.task',
            delegate: 'CPU'
          }
        });
      }
    }

    onProgress('MediaPipe HandLandmarker đã sẵn sàng.');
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
    cancelAnimationFrame(this.frameId);
    this.frameId = null;
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  renderLoop() {
    if (!this.isRunning) return;

    const now = performance.now();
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
        const detections = this.landmarker.detectForVideo(inputSource, now);

        if (this.ctx && this.canvas) {
          this.drawOverlay(detections);
        }

        if (this.onResultsCallback && detections) {
          this.onResultsCallback(detections);
        }
      } catch (err) {
        console.warn('Bỏ qua lỗi frame MediaPipe:', err);
      }
    }

    this.frameId = requestAnimationFrame(() => this.renderLoop());
  }

  projectLandmark(point) {
    const width = this.canvas.width;
    const height = this.canvas.height;
    const videoWidth = this.video.videoWidth || width;
    const videoHeight = this.video.videoHeight || height;
    const isGlasses = typeof document !== 'undefined' && document.body?.classList.contains('ar-glasses-mode');
    // Use contain-fit (min) in glasses mode so wide 1707x499 canvas doesn't zoom hand 2.67x
    const baseScale = isGlasses
      ? Math.min(width / videoWidth, height / videoHeight) * 0.82
      : Math.max(width / videoWidth, height / videoHeight);
    return {
      x: (width - videoWidth * baseScale) / 2 + point.x * videoWidth * baseScale,
      y: (height - videoHeight * baseScale) / 2 + point.y * videoHeight * baseScale,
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
    const isGlasses = typeof document !== 'undefined' && Boolean(document.body?.classList.contains('ar-glasses-mode'));

    ctx.save();
    ctx.shadowBlur = 0;

    detections.landmarks.forEach((landmarks, handIndex) => {
      if (!landmarks || landmarks.length < 21) return;
      const pts = landmarks.map(p => this.projectLandmark(p));
      const palmLen = Math.max(Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y), 18);
      const palmCenter = {
        x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5,
        y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5,
      };
      const rawCat = detections.handedness?.[handIndex]?.[0]?.categoryName;
      const isRightHand = (rawCat === 'Left' || rawCat === 'Right')
        ? (isGlasses ? rawCat === 'Right' : rawCat === 'Left')
        : handIndex === 1;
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
      const hw = Math.max(12, palmLen * 0.42);
      const bd = Math.max(7, palmLen * 0.24);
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
      ctx.lineWidth = isEmb ? 4.2 : 5.2;
      ctx.strokeStyle = pal.aura;
      ctx.stroke();
      traceCuff();
      ctx.lineWidth = 1.6;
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
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = pal.core;
      ctx.stroke();

      // 3. Palm Core HUD Reticle
      const coreR = Math.max(7, Math.min(16, palmLen * 0.16));
      const spin = nowSec * 0.9 + handIndex * 1.4;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = pal.accent;
      for (const offset of [0, Math.PI]) {
        ctx.beginPath();
        ctx.arc(palmCenter.x, palmCenter.y, coreR, spin + offset, spin + offset + 1.15);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(palmCenter.x, palmCenter.y, 2.2, 0, Math.PI * 2);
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
          ctx.lineWidth = (isEmb ? 5.5 : 6.5) - t * (isEmb ? 2.5 : 3.0);
          ctx.strokeStyle = pal.aura;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineWidth = 2.0 - t * 0.8;
          ctx.strokeStyle = pal.core;
          ctx.stroke();
        }
      }

      // 5. Minimalist Joint Micro-Diamonds & Fingertip Halo Rings
      const dSize = isEmb ? 2.2 : 2.6;
      ctx.fillStyle = pal.core;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1;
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

      const haloR = isEmb ? 4.4 : 5.2;
      for (const idx of TIP_INDICES) {
        const p = pts[idx];
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = pal.ring;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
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
        const aimR = (isEmb ? 7.5 : 8.5) + proximity * 7.0;
        const aimSpin = -nowSec * 1.6;
        ctx.lineWidth = 1.9;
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
  }
}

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

  renderLoop() {
    if (!this.isRunning) return;

    const now = performance.now();
    const due = (now - this.lastDetectAt) >= this.minDetectIntervalMs;
    if (due && this.landmarker && this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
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
    
    if (!this.drawSkeleton || !detections.landmarks) return;

    detections.landmarks.forEach((landmarks, handIndex) => {
      // Sci-Fi Hologram Hand Skeleton Style (bright cyan/white Triton bones)
      ctx.lineWidth = this.isEmbeddedGpu ? 2 : 3;
      ctx.strokeStyle = handIndex === 0 ? 'rgba(186, 230, 253, 0.90)' : 'rgba(253, 224, 71, 0.90)';
      if (!this.isEmbeddedGpu) {
        ctx.shadowColor = handIndex === 0 ? '#38bdf8' : '#facc15';
        ctx.shadowBlur = 8;
      } else {
        ctx.shadowBlur = 0;
      }
      
      // Draw bones
      HAND_CONNECTIONS.forEach(([i, j]) => {
        const p1 = this.projectLandmark(landmarks[i]);
        const p2 = this.projectLandmark(landmarks[j]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });
      
      // Draw joint dots
      const tipRadius = this.isEmbeddedGpu ? 4 : 6;
      const jointRadius = this.isEmbeddedGpu ? 2.5 : 3.5;
      landmarks.forEach((p, idx) => {
        const point = this.projectLandmark(p);
        const isTip = [4, 8, 12, 16, 20].includes(idx);
        ctx.beginPath();
        ctx.arc(point.x, point.y, isTip ? tipRadius : jointRadius, 0, 2 * Math.PI);
        ctx.fillStyle = isTip ? '#ffffff' : (handIndex === 0 ? '#0ea5e9' : '#f59e0b');
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // Triton-style glowing index ring for secondary pointer hand
        if (handIndex === 1 && idx === 8) {
          ctx.beginPath();
          ctx.arc(point.x, point.y, tipRadius + 7, 0, 2 * Math.PI);
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.95)';
          ctx.stroke();
        }
      });
    });
    
    ctx.shadowBlur = 0; // Reset
  }
}

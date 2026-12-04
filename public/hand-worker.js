/**
 * Dedicated Web Worker running MediaPipe HandLandmarker off Chromium's main UI/WebGL thread.
 * Converts MediaPipe's ESM bundle into a classic-worker global on startup so importScripts
 * (used internally by FilesetResolver WASM loading) succeeds reliably across Pi 5 / Desktop.
 */

let landmarker = null;
let activeDelegate = 'GPU';
let initPromise = null;

async function loadMediaPipeGlobal(bundleUrl) {
  if (self.__MP) return self.__MP;
  const resp = await fetch(bundleUrl);
  if (!resp.ok) throw new Error(`Failed to fetch vision bundle: ${resp.status}`);
  let src = await resp.text();
  src = src.replace(/export\s*\{([^}]+)\}\s*;?\s*(\/\/#[^\n]*)?$/m, (_, body) => {
    const pairs = body
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(entry => {
        const m = entry.match(/^(\w+)\s+as\s+(\w+)$/);
        return m ? `${m[2]}:${m[1]}` : `${entry}:${entry}`;
      });
    return `self.__MP={${pairs.join(',')}};`;
  });
  const blobUrl = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
  try {
    importScripts(blobUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
  if (!self.__MP) throw new Error('Failed to initialize MediaPipe global inside worker');
  return self.__MP;
}

async function initWorker(cfg) {
  const mp = await loadMediaPipeGlobal(cfg.bundleUrl);
  const vision = await mp.FilesetResolver.forVisionTasks(cfg.wasmUrl);
  const delegates = cfg.forceCpu ? ['CPU'] : ['GPU', 'CPU'];
  let lastErr = null;
  for (const delegate of delegates) {
    try {
      landmarker = await mp.HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: cfg.modelUrl,
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: cfg.numHands ?? 2,
        minHandDetectionConfidence: cfg.minHandDetectionConfidence ?? 0.45,
        minHandPresenceConfidence: cfg.minHandPresenceConfidence ?? 0.45,
        minTrackingConfidence: cfg.minTrackingConfidence ?? 0.45,
      });
      activeDelegate = delegate;
      return delegate;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Failed to initialize HandLandmarker in worker');
}

function serializeLandmarks(list) {
  if (!Array.isArray(list)) return [];
  return list.map(hand => hand.map(pt => ({ x: pt.x, y: pt.y, z: pt.z ?? 0 })));
}

function serializeHandedness(list) {
  if (!Array.isArray(list)) return [];
  return list.map(entry =>
    Array.isArray(entry)
      ? entry.map(c => ({ categoryName: c.categoryName, score: c.score }))
      : []
  );
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'init') {
    try {
      initPromise = initWorker(msg);
      const delegate = await initPromise;
      self.postMessage({ type: 'ready', delegate });
    } catch (err) {
      self.postMessage({ type: 'error', error: String(err?.message || err) });
    }
    return;
  }

  if (msg.type === 'detect') {
    const bitmap = msg.bitmap;
    try {
      if (initPromise) await initPromise;
      if (!landmarker) {
        bitmap?.close?.();
        self.postMessage({ type: 'result', id: msg.id, detectMs: 0, results: { landmarks: [], worldLandmarks: [], handedness: [] } });
        return;
      }
      const t0 = performance.now();
      const raw = landmarker.detectForVideo(bitmap, msg.timestampMs);
      const detectMs = performance.now() - t0;
      bitmap?.close?.();
      self.postMessage({
        type: 'result',
        id: msg.id,
        detectMs,
        delegate: activeDelegate,
        results: {
          landmarks: serializeLandmarks(raw?.landmarks),
          worldLandmarks: serializeLandmarks(raw?.worldLandmarks),
          handedness: serializeHandedness(raw?.handedness),
        },
      });
    } catch (err) {
      bitmap?.close?.();
      self.postMessage({ type: 'detect-error', id: msg.id, error: String(err?.message || err) });
    }
    return;
  }

  if (msg.type === 'close') {
    try { landmarker?.close?.(); } catch {}
    landmarker = null;
    self.close();
  }
};

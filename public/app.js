/**
 * AR SMART GLASSES // DIGITAL TWIN CORE APPLICATION
 * 4-DOF Robot Arm Interactive Hologram with MediaPipe Hand Gestures
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

import { createHandControls } from './hand-controls.js?v=7';
import { createViewControls } from './view-controls.js';
import { createPartGrab } from './part-grab.js?v=2';
import { createObjectRotation } from './object-rotation.js';
import { createHandUI } from './hand-ui.js?v=3';
import { createAudioFeedback } from './audio-feedback.js';
import { createVoiceControls } from './voice-controls.js';
import { createXRayEffect } from './xray-effect.js';
import { createPartPicker, createExplodedView } from './interactions.js?v=2';
import { createSpawnScan } from './scan-effect.js';
import { createStereoWarp } from './stereo-warp.js?v=6';
import { createPalmRadialMenu, resolvePhysicalSide } from './palm-menu.js?v=16';
import { createHandRecenter, createRecenterBadge } from './hand-recenter.js?v=8';
import { createMarkerHeading } from './marker-heading.js?v=5';

// ========================================================
// 1. THREE.JS SCENE, LIGHTS & RENDERER (DIRECT RENDERING)
// ========================================================
const container = document.getElementById('webgl-container');
// Host all workspace UI panels inside per-eye clipped spatial stages so in AR
// Anchor mode the entire interface moves in 3D space with ZERO screen-glued HUD.
const spatialLeftStage = document.createElement('div');
spatialLeftStage.id = 'spatial-left-stage';
const spatialRightStage = document.createElement('div');
spatialRightStage.id = 'spatial-right-stage';
document.body.append(spatialLeftStage, spatialRightStage);
[
  '.ar-top-bar',
  '.telemetry-rail',
  '.action-buttons',
  '.ar-bottom-bar',
  '#cad-spec-panel',
  '#ar-optics-panel',
  '.ar-hud-frame',
].forEach(selector => {
  const el = document.querySelector(selector);
  if (el) spatialLeftStage.appendChild(el);
});

// Every command needs an immediate acknowledgement in both optical eyes. The
// model boot loader only appears for asset loads, which made short actions
// (scan, X-ray, library, part click) feel like they had been ignored.
function createActionFeedback() {
  const root = document.createElement('div');
  root.className = 'ar-action-feedback';
  const state = document.createElement('b');
  state.className = 'ar-action-feedback__state';
  state.textContent = 'SYNCING COMMAND';
  const label = document.createElement('span');
  label.className = 'ar-action-feedback__label';
  const bar = document.createElement('i');
  bar.className = 'ar-action-feedback__bar';
  root.append(state, label, bar);
  return { root, state, label };
}
const leftActionFeedback = createActionFeedback();
const rightActionFeedback = createActionFeedback();
const rightActionFeedbackHost = document.createElement('div');
rightActionFeedbackHost.className = 'stereo-hud-mirror stereo-hud-mirror--feedback';
rightActionFeedbackHost.setAttribute('aria-hidden', 'true');
rightActionFeedbackHost.appendChild(rightActionFeedback.root);
spatialLeftStage.appendChild(leftActionFeedback.root);
spatialRightStage.appendChild(rightActionFeedbackHost);
let actionFeedbackTimer = 0;
function showActionFeedback(label = 'COMMAND', detail = 'ĐANG ĐỒNG BỘ…', duration = 680) {
  clearTimeout(actionFeedbackTimer);
  for (const feedback of [leftActionFeedback, rightActionFeedback]) {
    feedback.state.textContent = 'SYNCING COMMAND';
    feedback.label.textContent = `${label} // ${detail}`;
    feedback.root.classList.remove('active');
    void feedback.root.offsetWidth;
    feedback.root.classList.add('active');
  }
  actionFeedbackTimer = setTimeout(() => {
    leftActionFeedback.root.classList.remove('active');
    rightActionFeedback.root.classList.remove('active');
  }, duration);
}
document.addEventListener('click', event => {
  const action = event.target.closest('button, summary, [role="button"], .device-card, .ar-tag-item');
  if (!action || action.matches(':disabled, [aria-disabled="true"], .btn-close, [data-close-guide], [data-close-library], #btn-guide-skip, .optics-step-btn, .library-scroll-btn')) return;
  const label = action.getAttribute('aria-label') || action.title || action.textContent.trim().replace(/\s+/g, ' ');
  if (label) showActionFeedback(label, 'ĐANG XỬ LÝ');
}, true);
const actionDock = document.querySelector('.action-buttons');

// The optical viewport is much smaller than the physical LCD. Let the operator
// move the dock away from the current machine/part while always clamping it to
// the visible AR area. The position survives kiosk reloads.
const dockDragHandle = document.getElementById('dock-drag-handle');
const dockResetButton = document.getElementById('btn-reset-dock');
const DOCK_POSITION_KEY = 'dtx-ar-dock-position-v1';
let dockDrag = null;

function getDockBounds() {
  const bounds = container.getBoundingClientRect();
  return bounds.width > 0 && bounds.height > 0
    ? bounds
    : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
}

function updateDockOrientation(x, y) {
  const bounds = getDockBounds();
  const rect = actionDock.getBoundingClientRect();
  const centerX = x + rect.width / 2;
  const centerY = y + rect.height / 2;
  actionDock.classList.toggle('dock-left-side', centerX <= bounds.left + bounds.width / 2);
  actionDock.classList.toggle('dock-right-side', centerX > bounds.left + bounds.width / 2);
  actionDock.classList.toggle('dock-top-side', centerY <= bounds.top + bounds.height / 2);
  actionDock.classList.toggle('dock-bottom-side', centerY > bounds.top + bounds.height / 2);
}

function placeDock(x, y, persist = false) {
  actionDock.classList.add('is-user-positioned');
  const bounds = getDockBounds();
  const rect = actionDock.getBoundingClientRect();
  const margin = 8;
  const maxX = Math.max(bounds.left + margin, bounds.right - rect.width - margin);
  const maxY = Math.max(bounds.top + margin, bounds.bottom - rect.height - margin);
  const nextX = Math.min(Math.max(Number(x) || bounds.left + margin, bounds.left + margin), maxX);
  const nextY = Math.min(Math.max(Number(y) || bounds.top + margin, bounds.top + margin), maxY);
  actionDock.style.setProperty('--dock-x', `${nextX}px`);
  actionDock.style.setProperty('--dock-y', `${nextY}px`);
  updateDockOrientation(nextX, nextY);
  if (persist) localStorage.setItem(DOCK_POSITION_KEY, JSON.stringify({ x: nextX, y: nextY }));
}

function resetDockPosition() {
  dockDrag = null;
  actionDock.classList.remove('is-dragging', 'is-user-positioned', 'dock-left-side', 'dock-right-side', 'dock-top-side', 'dock-bottom-side');
  actionDock.style.removeProperty('--dock-x');
  actionDock.style.removeProperty('--dock-y');
  localStorage.removeItem(DOCK_POSITION_KEY);
}

try {
  const savedDockPosition = JSON.parse(localStorage.getItem(DOCK_POSITION_KEY) || 'null');
  if (Number.isFinite(savedDockPosition?.x) && Number.isFinite(savedDockPosition?.y)) {
    requestAnimationFrame(() => placeDock(savedDockPosition.x, savedDockPosition.y));
  }
} catch {
  localStorage.removeItem(DOCK_POSITION_KEY);
}

dockDragHandle?.addEventListener('pointerdown', event => {
  if (event.target.closest('.dock-reset')) return;
  const rect = actionDock.getBoundingClientRect();
  placeDock(rect.left, rect.top);
  dockDrag = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
  dockDragHandle.setPointerCapture(event.pointerId);
  actionDock.classList.add('is-dragging');
  event.preventDefault();
});
dockDragHandle?.addEventListener('pointermove', event => {
  if (!dockDrag || event.pointerId !== dockDrag.pointerId) return;
  placeDock(event.clientX - dockDrag.offsetX, event.clientY - dockDrag.offsetY);
});
const finishDockDrag = event => {
  if (!dockDrag || event.pointerId !== dockDrag.pointerId) return;
  const rect = actionDock.getBoundingClientRect();
  placeDock(rect.left, rect.top, true);
  actionDock.classList.remove('is-dragging');
  dockDrag = null;
};
dockDragHandle?.addEventListener('pointerup', finishDockDrag);
dockDragHandle?.addEventListener('pointercancel', finishDockDrag);
dockDragHandle?.addEventListener('dblclick', resetDockPosition);
dockResetButton?.addEventListener('click', event => {
  event.stopPropagation();
  resetDockPosition();
});
actionDock.querySelector('.hud-tools-menu')?.addEventListener('click', event => {
  if (!event.target.closest('#btn-toggle-optics, #btn-open-guide')) return;
  actionDock.querySelector('.hud-tools')?.removeAttribute('open');
});
function clampToolsMenu() {
  const details = actionDock.querySelector('details.hud-tools');
  const menu = details?.querySelector('.hud-tools-menu');
  if (!menu) return;
  menu.style.removeProperty('top');
  menu.style.removeProperty('bottom');
  if (!details.open) return;
  const bounds = getDockBounds();
  const topBarRect = document.querySelector('.ar-top-bar')?.getBoundingClientRect();
  const bottomBarRect = document.querySelector('.ar-bottom-bar')?.getBoundingClientRect();
  // Hidden optional readouts report a zero-size rect at 0,0. Treat them as
  // absent so the menu clamps against the real optical viewport instead.
  const topBarBottom = topBarRect?.height ? topBarRect.bottom : bounds.top;
  const bottomBarTop = bottomBarRect?.height ? bottomBarRect.top : bounds.bottom;
  const minTop = Math.max(bounds.top + 8, topBarBottom + 8);
  const maxBottom = Math.min(bounds.bottom - 10, bottomBarTop - 8);
  const rect = menu.getBoundingClientRect();
  const detailsRect = details.getBoundingClientRect();
  const scale = rect.height / Math.max(menu.offsetHeight, 1) || 1;
  const clampedTop = Math.min(Math.max(rect.top, minTop), Math.max(minTop, maxBottom - rect.height));
  if (Math.abs(clampedTop - rect.top) > 1) {
    menu.style.bottom = 'auto';
    menu.style.top = `${(clampedTop - detailsRect.top) / scale}px`;
  }
}
actionDock.querySelector('details.hud-tools')?.addEventListener('toggle', () => requestAnimationFrame(clampToolsMenu));
window.addEventListener('resize', () => {
  if (!actionDock.classList.contains('is-user-positioned')) return;
  const rect = actionDock.getBoundingClientRect();
  placeDock(rect.left, rect.top, true);
});
const scene = new THREE.Scene();

// Camera setup
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 1000);
camera.position.set(0.6, 0.8, 1.6);

function detectEmbeddedGpu() {
  try {
    const ua = navigator.userAgent || '';
    if (/aarch64|armv|raspberry/i.test(ua)) return true;
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    return /v3d|vc4|broadcom|mali|llvmpipe|swiftshader/i.test(rendererName);
  } catch {
    return false;
  }
}

const isEmbeddedGpu = detectEmbeddedGpu();
if (isEmbeddedGpu) {
  document.body.classList.add('low-power-gpu');
}

// Clean WebGL renderer (Alpha enabled for AR Camera Passthrough)
const renderer = new THREE.WebGLRenderer({
  antialias: !isEmbeddedGpu,
  alpha: true,
  powerPreference: 'high-performance'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(isEmbeddedGpu ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

// OrbitControls for mouse / touch interaction
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI - 0.02;
controls.screenSpacePanning = true;
controls.enablePan = true;
const view = createViewControls(camera, controls, renderer.domElement);
controls.minDistance = 0.3;
controls.maxDistance = 5.0;

// Neutral Studio Lighting + Procedural Metallic Environment Reflection
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

(function setupMetallicEnv() {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1e293b);
    const panelGeo = new THREE.PlaneGeometry(10, 10);
    const topLight = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    topLight.position.set(0, 6, 0);
    topLight.rotation.x = Math.PI / 2;
    envScene.add(topLight);
    const sideWarm = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: 0xffe4b5, side: THREE.DoubleSide }));
    sideWarm.position.set(6, 1, 3);
    sideWarm.lookAt(0, 0, 0);
    envScene.add(sideWarm);
    const sideCool = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide }));
    sideCool.position.set(-6, 2, -3);
    sideCool.lookAt(0, 0, 0);
    envScene.add(sideCool);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
  } catch {
    // Fallback cleanly to directional/hemisphere lights if PMREM fails
  }
})();

const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.75);
scene.add(hemiLight);

const mainDirLight = new THREE.DirectionalLight(0xffffff, 1.15);
mainDirLight.position.set(3, 5, 4);
scene.add(mainDirLight);

const rimLight = new THREE.DirectionalLight(0xcbd5e1, 0.7);
rimLight.position.set(-4, 3, -3);
scene.add(rimLight);

const fillWarmLight = new THREE.DirectionalLight(0xfde68a, 0.28);
fillWarmLight.position.set(2, -2, -2);
scene.add(fillWarmLight);

// Subtle Metallic Floor Ring for Spatial Depth
const ringGeo = new THREE.RingGeometry(0.35, 0.36, 64);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0x64748b,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.35,
});
const floorRing = new THREE.Mesh(ringGeo, ringMat);
floorRing.rotation.x = -Math.PI / 2;
floorRing.position.y = -0.01;
scene.add(floorRing);

// Concentric decorative ring
const ringGeo2 = new THREE.RingGeometry(0.55, 0.555, 64);
const ringMat2 = new THREE.MeshBasicMaterial({
  color: 0x94a3b8,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.22,
});
const floorRing2 = new THREE.Mesh(ringGeo2, ringMat2);
floorRing2.rotation.x = -Math.PI / 2;
floorRing2.position.y = -0.01;
scene.add(floorRing2);

// ========================================================
// 2. ROBOT MODEL ASSEMBLY & EXPLODED VIEW ENGINE
// ========================================================
const robotGroup = new THREE.Group();
robotGroup.visible = false;
scene.add(robotGroup);

let robotMeshes = [];
let explodedView = null;
let xrayEffect = null;
let libraryDevices = [];
let activeDevice = null;
let modelLoadVersion = 0;
const defaultCameraPosition = new THREE.Vector3();
const defaultCameraTarget = new THREE.Vector3();
let cameraFitScale = 1;
let selectedPartMesh = null;
let readyMessage = '';
let readyState = 'ready';
const loadingOverlay = document.getElementById('model-loading');
const loadingTitle = document.getElementById('model-loading-title');
const loadingDetail = document.getElementById('model-loading-detail');
const loadingFill = document.getElementById('model-loading-fill');
const loadingCount = document.getElementById('model-loading-count');
const loadingPercent = document.getElementById('model-loading-percent');

function setLoading({ visible = true, title, detail, completed = 0, total = 0 }) {
  if (title) loadingTitle.textContent = title;
  if (detail) loadingDetail.textContent = detail;
  const percent = total ? Math.round(completed / total * 100) : 0;
  loadingFill.style.width = `${percent}%`;
  loadingCount.textContent = total ? `${completed} / ${total} PARTS` : 'SYNCING SYSTEM';
  loadingPercent.textContent = `${percent}%`;
  loadingOverlay.classList.toggle('hidden', !visible);
}
const scan = createSpawnScan(running => {
  document.body.classList.toggle('is-scanning', running);
  if (running) {
    setLoading({ title: 'AI SCAN // GPU OPTIMIZING', detail: 'Đang biên dịch shader và đồng bộ không gian AR…', completed: 1, total: 1 });
  } else if (readyState === 'ready' && loadStatus?.dataset.state !== 'loading') {
    setTimeout(() => setLoading({ visible: false }), 280);
  }
  picker.clear();
  btnToggleExplode.disabled = running || Boolean(selectedPartMesh);
  if (btnToggleXRay) btnToggleXRay.disabled = running;
  document.getElementById('btn-replay-scan').disabled = running || Boolean(selectedPartMesh);
  document.getElementById('btn-reset-parts').disabled = running;
  loadStatus.dataset.state = running ? 'scanning' : readyState;
  loadStatus.textContent = running ? 'Đang quét mô hình từ dưới lên…' : readyMessage;
});

// Industrial Metallic Materials
const defaultColors = {
  Base: 0x3b4654,  // Dark Cast Iron / Structural Steel
  Base1: 0x7c8b9e, // Brushed Stainless Steel
  Base2: 0xa8b5c4, // CNC Machined Aluminum
  Base3: 0x526275, // Gunmetal Titanium
  Base4: 0xc8963e  // Anodized Bronze / Brass Wrist
};

const stlLoader = new STLLoader();

function colorForPart(part, index) {
  if (typeof part.color === 'number') return part.color;
  if (Array.isArray(part.color) && part.color.length >= 3) {
    return new THREE.Color(part.color[0], part.color[1], part.color[2]).getHex();
  }
  return defaultColors[part.part_name] || [0x526275, 0x7c8b9e, 0xa8b5c4, 0x3b4654, 0xb48238][index % 5];
}

function deviceAsset(device, path) {
  return new URL(path, new URL(device.manifest_url, window.location.href)).toString();
}

function disposeCurrentDevice() {
  scan.cancel();
  if (selectedPartMesh) clearSelection();
  view.stop();
  handControls?.reset();
  robotMeshes.forEach(mesh => {
    robotGroup.remove(mesh);
    mesh.traverse(child => {
      child.geometry?.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.filter(Boolean).forEach(material => material.dispose());
    });
  });
  robotMeshes = [];
  pickerParts.splice(0, pickerParts.length);
  xrayEffect = null;
  explodedView = null;
  robotGroup.position.set(0, 0, 0);
  robotGroup.quaternion.identity();
  robotGroup.visible = false;
  floorRing.visible = floorRing2.visible = true;
  btnToggleXRay?.classList.remove('active');
  if (btnToggleXRay) {
    btnToggleXRay.setAttribute('aria-pressed', 'false');
    btnToggleXRay.textContent = '◌ X-RAY';
  }
  tagsContainer.replaceChildren();
  tagElements.clear();
}

function loadSTLPart(partData, index, unitScale, loadVersion) {
  return new Promise(resolve => {
    stlLoader.load(partData.stl_file, geometry => {
      if (loadVersion !== modelLoadVersion) { geometry.dispose(); resolve(null); return; }
      geometry.scale(unitScale, unitScale, unitScale);
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const pColor = colorForPart(partData, index);
      const mat = new THREE.MeshStandardMaterial({
        color: pColor, metalness: 0.78, roughness: 0.34, envMapIntensity: 1.1,
        transparent: true, opacity: 0.98,
        // Hover owns the emissive channel, so only its current target glows.
        emissive: 0x000000, emissiveIntensity: 0.28,
      });
      scan.applyToMaterial(mat);
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.name = partData.part_name || `part-${index + 1}`;
      mesh.userData = { partName: mesh.name, metadata: partData, originalColor: pColor };
      const matrix = new THREE.Matrix4();
      const r = partData.rotation || [1, 0, 0, 0, 1, 0, 0, 0, 1];
      const t = partData.translation || [0, 0, 0];
      matrix.set(r[0], r[1], r[2], t[0], r[3], r[4], r[5], t[1], r[6], r[7], r[8], t[2], 0, 0, 0, 1);
      mesh.applyMatrix4(matrix);
      mesh.userData.originalPosition = mesh.position.clone();
      resolve(mesh);
    }, undefined, error => {
      console.error(`Lỗi tải STL ${partData.stl_file}:`, error);
      resolve(null);
    });
  });
}

async function loadDevice(device) {
  if (!device?.parts?.length) return;
  if (device === activeDevice && robotMeshes.length) { closeLibrary(); return; }
  const loadVersion = ++modelLoadVersion;
  closeLibrary();
  loadStatus.dataset.state = 'loading';
  loadStatus.textContent = `Đang tải ${device.name_vi || device.name}…`;
  setLoading({
    title: 'DIGITAL TWIN // LOADING CAD',
    detail: `Đang nạp ${device.name_vi || device.name} vào không gian AR…`,
    completed: 0, total: device.parts.length,
  });
  btnToggleExplode.disabled = btnToggleXRay.disabled = true;
  document.getElementById('btn-replay-scan').disabled = true;
  document.getElementById('btn-reset-parts').disabled = true;
  disposeCurrentDevice();
  try {
    const unitScale = device.units?.toLowerCase().startsWith('metre') ? 1 : 0.001;
    let completedParts = 0;
    const loaded = await Promise.all(device.parts.map((part, index) =>
      loadSTLPart({ ...part, stl_file: deviceAsset(device, part.stl_file) }, index, unitScale, loadVersion)
        .then(mesh => {
          if (loadVersion === modelLoadVersion) {
            completedParts += 1;
            setLoading({
              title: 'DIGITAL TWIN // LOADING CAD',
              detail: `Đang giải mã hình học và vật liệu của ${device.name_vi || device.name}…`,
              completed: completedParts, total: device.parts.length,
            });
          }
          return mesh;
        })));
    if (loadVersion !== modelLoadVersion) return;
    robotMeshes = loaded.filter(Boolean); // Preserve API order regardless of download order.
    if (!robotMeshes.length) throw new Error('Không tải được tệp STL nào.');
    robotMeshes.forEach(mesh => robotGroup.add(mesh));
    pickerParts.splice(0, pickerParts.length, ...robotMeshes);
    const missing = device.parts.length - robotMeshes.length;
    loadStatus.textContent = missing ? `Thiếu ${missing} linh kiện của ${device.name}. Kiểm tra manifest rồi tải lại.` : `${device.name_vi || device.name} · ${robotMeshes.length} linh kiện · Rê để chọn, click để xem chi tiết.`;
    loadStatus.dataset.state = missing ? 'warning' : 'ready';
    readyMessage = loadStatus.textContent;
    readyState = loadStatus.dataset.state;

    // Imported STEP assemblies do not always share the viewer's Y-up axis.
    // Each manifest may opt into a display rotation without affecting CAD data.
    const rotationDegrees = device.display?.rotation_degrees || [0, 0, 0];
    robotGroup.rotation.set(
      THREE.MathUtils.degToRad(rotationDegrees[0] || 0),
      THREE.MathUtils.degToRad(rotationDegrees[1] || 0),
      THREE.MathUtils.degToRad(rotationDegrees[2] || 0),
    );

    // Compute assembly bounding box and center after its display orientation.
    const overallBox = new THREE.Box3().setFromObject(robotGroup);
    const center = new THREE.Vector3();
    overallBox.getCenter(center);

    // Move center to (0, heightOffset, 0)
    robotGroup.position.x = -center.x;
    robotGroup.position.z = -center.z;
    robotGroup.position.y = -overallBox.min.y; // Sit exactly on holographic ring floor
    objectRotation.remember(robotGroup, true);

    // Recalculate box after repositioning
    overallBox.setFromObject(robotGroup);
    const size = new THREE.Vector3();
    overallBox.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);

    // Position camera nicely
    controls.target.set(0, size.y * 0.45, 0);
    camera.position.set(maxDim * 1.3, size.y * 0.9, maxDim * 1.6);
    cameraFitScale = Math.max(1, 1 / camera.aspect);
    camera.position.sub(controls.target).multiplyScalar(cameraFitScale).add(controls.target);
    controls.maxDistance = Math.max(5, camera.position.distanceTo(controls.target) * 2);
    controls.update();

    defaultCameraPosition.copy(camera.position);
    defaultCameraTarget.copy(controls.target);
    explodedView = createExplodedView(robotMeshes, (progress, isExploded) => {
      const pct = Math.round(progress * 100);
      document.getElementById('meter-fill').style.width = `${pct}%`;
      document.getElementById('meter-percent').textContent = `${pct}%`;
      btnToggleExplode.textContent = isExploded ? '⊞ ASSEMBLE' : '⊞ EXPLODE VIEW';
      btnToggleExplode.setAttribute('aria-pressed', String(isExploded));
    });
    xrayEffect = createXRayEffect(robotMeshes);
    btnToggleExplode.disabled = false;
    btnToggleXRay.disabled = false;

    // Create HUD Leader Tags in DOM
    createHUDLeaderTags();
    renderPartPills();
    robotGroup.visible = true;
    activeDevice = device;
    document.querySelector('.brand-sub').textContent = `DIGITAL TWIN // ${device.name}`;
    localStorage.setItem('ar-device-library:last-device', device.id);
    renderLibrary();
    scan.start(robotGroup);
    if (markerHeading?.enabled) {
      markerHeading.recenter();
    } else if (autoImuAnchor && !imuAutoTried && markerHeading?.imuState?.connected) {
      imuAutoTried = true;
      markerHeading.setEnabled(true);
      syncMarkerButtonUI();
    }

  } catch (err) {
    if (loadVersion !== modelLoadVersion) return;
    console.error('Lỗi khi tải thiết bị:', err);
    loadStatus.textContent = `Không tải được ${device.name || 'thiết bị'}: ${err.message}. Kiểm tra manifest và tệp STL.`;
    loadStatus.dataset.state = 'error';
    setLoading({ title: 'LOAD ERROR', detail: 'Không thể tạo digital twin. Kiểm tra tệp CAD và tải lại.', completed: 0, total: 0 });
  }
}

async function loadLibrary() {
  const response = await fetch('library/index.json');
  if (!response.ok) throw new Error(`library/index.json: HTTP ${response.status}`);
  const index = await response.json();
  const records = await Promise.all((index.devices || []).map(async entry => {
    const manifest = await fetch(entry.manifest);
    if (!manifest.ok) throw new Error(`${entry.manifest}: HTTP ${manifest.status}`);
    return { ...await manifest.json(), manifest_url: entry.manifest };
  }));
  libraryDevices = records.filter(device => device.id && device.parts?.length);
  if (!libraryDevices.length) throw new Error('Thư viện chưa có thiết bị hợp lệ.');
  renderLibrary();
  const last = localStorage.getItem('ar-device-library:last-device');
  await loadDevice(libraryDevices.find(device => device.id === last) || libraryDevices[0]);
}

function toggleExplodedView() {
  if (explodedView && !scan.running && !selectedPartMesh) explodedView.toggleExplodedView();
}

// ========================================================
// 3. AR SPATIAL LEADER LINES & 3D HUD TAGS
// ========================================================
const tagsContainer = document.getElementById('ar-tags-layer');
const svgLayer = document.getElementById('ar-svg-layer');
const tagElements = new Map();
// Dense community CAD assemblies may contain hundreds of meshes. Keep the
// operational HUD intentionally sparse and expose only the six largest parts.
const MAX_HUD_PARTS = 6;
const _hudWorldPoint = new THREE.Vector3();
const _telemetryPoint = new THREE.Vector3();
const _gridAvoidBox = new THREE.Box3();
const _gridAvoidCorner = new THREE.Vector3();
let lastGridAvoidanceUpdate = 0;

// The optical calibration crosshair is a reference, not a label.  If it lands
// on the projected twin it obscures the very component being inspected.  Move
// it to the closest clear edge of the live AR workspace and return it to the
// true optical centre as soon as the model no longer occupies that point.
function updateGridReticleAvoidance(time) {
  const grid = document.getElementById('ar-cal-grid');
  if (!grid || grid.hidden || !robotMeshes.length || time - lastGridAvoidanceUpdate < 90) return;
  lastGridAvoidanceUpdate = time;

  const viewport = container.getBoundingClientRect();
  const gridBox = grid.getBoundingClientRect();
  _gridAvoidBox.makeEmpty();
  robotMeshes.forEach(mesh => {
    if (mesh.visible) _gridAvoidBox.expandByObject(mesh);
  });
  if (_gridAvoidBox.isEmpty()) {
    grid.style.setProperty('--cal-reticle-x', '0px');
    grid.style.setProperty('--cal-reticle-y', '0px');
    stereoWarp?.setParams({ reticleOffsetX: 0, reticleOffsetY: 0 });
    return;
  }

  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const x of [_gridAvoidBox.min.x, _gridAvoidBox.max.x]) {
    for (const y of [_gridAvoidBox.min.y, _gridAvoidBox.max.y]) {
      for (const z of [_gridAvoidBox.min.z, _gridAvoidBox.max.z]) {
        _gridAvoidCorner.set(x, y, z).project(camera);
        if (_gridAvoidCorner.z < -1 || _gridAvoidCorner.z > 1) continue;
        const sx = viewport.left + (_gridAvoidCorner.x * .5 + .5) * viewport.width;
        const sy = viewport.top + (-_gridAvoidCorner.y * .5 + .5) * viewport.height;
        left = Math.min(left, sx); right = Math.max(right, sx);
        top = Math.min(top, sy); bottom = Math.max(bottom, sy);
      }
    }
  }
  if (!Number.isFinite(left)) return;

  const origin = { x: gridBox.left + gridBox.width * .5, y: gridBox.top + gridBox.height * .5 };
  const clearance = 46;
  const coversOrigin = origin.x >= left - clearance && origin.x <= right + clearance &&
    origin.y >= top - clearance && origin.y <= bottom + clearance;
  if (!coversOrigin) {
    grid.style.setProperty('--cal-reticle-x', '0px');
    grid.style.setProperty('--cal-reticle-y', '0px');
    stereoWarp?.setParams({ reticleOffsetX: 0, reticleOffsetY: 0 });
    return;
  }

  const safe = 36;
  const choices = [
    { x: origin.x, y: top - clearance },
    { x: origin.x, y: bottom + clearance },
    { x: left - clearance, y: origin.y },
    { x: right + clearance, y: origin.y },
  ].filter(point => point.x >= gridBox.left + safe && point.x <= gridBox.right - safe &&
    point.y >= gridBox.top + safe && point.y <= gridBox.bottom - safe);
  if (!choices.length) return;
  const target = choices.reduce((best, point) => {
    const bestDistance = (best.x - origin.x) ** 2 + (best.y - origin.y) ** 2;
    const pointDistance = (point.x - origin.x) ** 2 + (point.y - origin.y) ** 2;
    return pointDistance < bestDistance ? point : best;
  });
  grid.style.setProperty('--cal-reticle-x', `${(target.x - origin.x).toFixed(1)}px`);
  grid.style.setProperty('--cal-reticle-y', `${(target.y - origin.y).toFixed(1)}px`);
  // In side-by-side mode the actual yellow lock reticle is shader-rendered
  // once per eye.  A 0.24 eye-space sidestep gives it a clear lane beside the
  // twin while preserving the calibrated grid and avoiding the nose seam.
  stereoWarp?.setParams({ reticleOffsetX: 0.24, reticleOffsetY: 0 });
}

function featuredMeshes(limit = MAX_HUD_PARTS) {
  return [...robotMeshes]
    .sort((left, right) => {
      left.geometry.computeBoundingBox();
      right.geometry.computeBoundingBox();
      const leftSize = left.geometry.boundingBox.getSize(new THREE.Vector3()).lengthSq();
      const rightSize = right.geometry.boundingBox.getSize(new THREE.Vector3()).lengthSq();
      return rightSize - leftSize;
    })
    .slice(0, limit);
}

function createHUDLeaderTags() {
  tagsContainer.innerHTML = '';
  tagElements.clear();

  featuredMeshes().forEach((mesh, index) => {
    const meta = mesh.userData.metadata || {};
    const tag = document.createElement('div');
    tag.className = 'ar-tag-item';
    tag.id = `tag-${mesh.name}`;
    tag.dataset.part = mesh.name;
    tag.setAttribute('role', 'button');
    tag.tabIndex = 0;
    tag.setAttribute('aria-label', `Xem ${meta.name_vi || mesh.name}`);
    const node = document.createElement('span');
    node.className = 'hotspot-node';
    node.setAttribute('aria-hidden', 'true');
    const code = document.createElement('span');
    code.className = 'tag-code hotspot-code';
    code.textContent = meta.joint_code || `PART ${index + 1}`;
    const name = document.createElement('span');
    name.className = 'tag-name';
    name.textContent = meta.name_vi || mesh.name;
    tag.append(node, code, name);

    const syncTagHover = event => {
      picker.move(event.clientX, event.clientY);
      picker.update();
    };
    tag.addEventListener('pointerenter', syncTagHover);
    tag.addEventListener('pointermove', syncTagHover);
    tag.addEventListener('click', () => {
      selectPart(mesh);
    });
    tag.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); tag.click(); }
    });

    tagsContainer.appendChild(tag);
    tagElements.set(mesh.name, tag);
  });
}

// Keep the camera and twin full-screen. The HUD only unfolds for a chosen part.
let focusMesh = null;
let focusCandidate = null;
let focusSince = 0;
const leaderPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
leaderPath.setAttribute('class', 'inspection-leader');
const leaderAnchor = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
leaderAnchor.setAttribute('class', 'inspection-anchor');
leaderAnchor.setAttribute('r', '6');
svgLayer.replaceChildren(leaderPath, leaderAnchor);

function updateSpatialHUD(time) {
  if (!robotMeshes.length) return;
  const inspecting = Boolean(selectedPartMesh);
  tagsContainer.style.visibility = scan.running || inspecting ? 'hidden' : 'visible';
  svgLayer.style.visibility = scan.running || !inspecting ? 'hidden' : 'visible';
  if (scan.running) return;

  if (inspecting) {
    selectedPartMesh.geometry.boundingBox.getCenter(_hudWorldPoint);
    selectedPartMesh.localToWorld(_hudWorldPoint);
    const point = _hudWorldPoint.clone().project(camera);
    const viewport = container.getBoundingClientRect();
    const x = viewport.left + (point.x * .5 + .5) * viewport.width;
    const y = viewport.top + (-point.y * .5 + .5) * viewport.height;
    if (point.z < -1 || point.z > 1 ||
        x < viewport.left || x > viewport.right || y < viewport.top || y > viewport.bottom) {
      leaderPath.setAttribute('d', '');
      leaderAnchor.setAttribute('visibility', 'hidden');
      return;
    }
    const box = specPanel.getBoundingClientRect();
    const endX = box.left;
    const endY = Math.max(box.top + 34, Math.min(box.bottom - 34, y - 30));
    const deltaY = endY - y;
    const diagonal = Math.min(36, Math.abs(endX - x) * .35);
    const elbowX = x + Math.sign(endX - x) * diagonal;
    const elbowY = y + Math.sign(deltaY) * Math.min(Math.abs(deltaY), diagonal);
    leaderPath.setAttribute('d', `M ${x} ${y} L ${elbowX} ${elbowY} L ${endX} ${endY}`);
    leaderAnchor.setAttribute('cx', x);
    leaderAnchor.setAttribute('cy', y);
    leaderAnchor.removeAttribute('visibility');
    return;
  }

  // A short dwell keeps focus labels steady when hand tracking jitters.
  const candidate = picker.hovered || null;
  if (candidate !== focusCandidate) { focusCandidate = candidate; focusSince = time; }
  if (time - focusSince > (candidate ? 110 : 180)) focusMesh = candidate;
  const viewport = container.getBoundingClientRect();
  const top = markerHeading?.enabled
    ? viewport.top + 14
    : Math.max(viewport.top, document.querySelector('.ar-top-bar').getBoundingClientRect().bottom) + 14;
  const bottom = markerHeading?.enabled
    ? viewport.bottom - 14
    : Math.min(viewport.bottom, document.querySelector('.ar-bottom-bar').getBoundingClientRect().top) - 14;
  const candidates = [];
  tagElements.forEach((tag, name) => {
    const mesh = robotMeshes.find(part => part.name === name);
    if (!mesh || !mesh.visible) { tag.style.display = 'none'; return; }
    mesh.geometry.boundingBox.getCenter(_hudWorldPoint);
    mesh.localToWorld(_hudWorldPoint);
    const point = _hudWorldPoint.clone().project(camera);
    const x = viewport.left + (point.x * .5 + .5) * viewport.width;
    const y = viewport.top + (-point.y * .5 + .5) * viewport.height;
    const inBounds = point.z >= -1 && point.z <= 1 &&
      x > viewport.left + 30 && x < viewport.right - 30 && y > top && y < bottom;
    tag.style.display = inBounds ? 'flex' : 'none';
    if (!inBounds) return;
    tag.classList.toggle('is-focused', mesh === focusMesh);
    candidates.push({ tag, x, y });
  });

  // CAD assemblies can place several large mesh centres on the same joint.
  // Pack nearby hotspot hitboxes into a tiny radial cluster so every node is
  // independently clickable while staying visually tied to its 3D anchor.
  const placed = [];
  const offsets = [
    [0, 0], [30, 0], [-30, 0], [0, 30], [0, -30],
    [25, 25], [-25, 25], [25, -25], [-25, -25],
    [56, 0], [-56, 0], [0, 56], [0, -56],
  ];
  candidates.sort((a, b) => a.y - b.y || a.x - b.x).forEach(entry => {
    let packedX = entry.x;
    let packedY = entry.y;
    for (const [offsetX, offsetY] of offsets) {
      const nextX = THREE.MathUtils.clamp(entry.x + offsetX, viewport.left + 24, viewport.right - 24);
      const nextY = THREE.MathUtils.clamp(entry.y + offsetY, top + 18, bottom - 18);
      if (!placed.some(point => Math.abs(point.x - nextX) < 28 && Math.abs(point.y - nextY) < 26)) {
        packedX = nextX;
        packedY = nextY;
        break;
      }
    }
    placed.push({ x: packedX, y: packedY });
    entry.tag.style.left = `${packedX}px`;
    entry.tag.style.top = `${packedY}px`;
    entry.tag.dataset.anchorX = entry.x.toFixed(1);
    entry.tag.dataset.anchorY = entry.y.toFixed(1);
  });
}

// ========================================================
// 4. PART SELECTION, CAD METADATA & SPATIAL INSPECTION
// ========================================================
const specPanel = document.getElementById('cad-spec-panel');
const selectionPulse = document.getElementById('selection-pulse');
const vibrationScope = document.getElementById('vibration-scope');
const scopeContext = vibrationScope.getContext('2d');
let selectedDiagnostic = null;

function diagnosticFor(mesh) {
  const index = Math.max(0, robotMeshes.indexOf(mesh));
  const temp = 48 + ((index * 11 + 7) % 31);
  const vibration = 1.2 + ((index * 13 + 3) % 29) / 10;
  const warning = temp >= 70 || vibration >= 3.4;
  const critical = temp >= 75 || vibration >= 3.8;
  return {
    temp, vibration, warning, critical,
    confidence: warning ? 94 + index % 5 : 82 + index % 13,
    phase: index * 0.86,
    message: critical
      ? 'Mô phỏng: chỉ số vượt ngưỡng nghiêm trọng. Cần kiểm tra thiết bị.'
      : warning
        ? 'Mô phỏng: nhiệt độ hoặc rung cao. Nên kiểm tra liên kết cơ khí và ổ trục.'
        : 'Mô phỏng: chưa thấy sai lệch vượt ngưỡng. Duy trì giám sát chu kỳ.'
  };
}

function setDiagnostic(mesh) {
  selectedDiagnostic = diagnosticFor(mesh);
  const d = selectedDiagnostic;
  const state = d.critical ? 'CRITICAL' : d.warning ? 'WATCH' : 'NOMINAL';
  specPanel.dataset.severity = d.critical ? 'critical' : d.warning ? 'warning' : 'nominal';
  svgLayer.dataset.severity = specPanel.dataset.severity;
  document.getElementById('diag-state').textContent = state;
  document.getElementById('diag-temp').textContent = `${d.temp.toFixed(1)} °C`;
  document.getElementById('diag-vibration').textContent = `${d.vibration.toFixed(1)} mm/s`;
  document.getElementById('diag-confidence').textContent = `${d.confidence}%`;
  document.getElementById('diag-message').textContent = d.message;
  document.getElementById('telemetry-anomaly').textContent = state;
}

function drawVibrationScope(time) {
  const { width, height } = vibrationScope;
  scopeContext.clearRect(0, 0, width, height);
  scopeContext.fillStyle = 'rgba(3, 12, 19, .55)';
  scopeContext.fillRect(0, 0, width, height);
  scopeContext.strokeStyle = 'rgba(0, 240, 255, .12)';
  scopeContext.lineWidth = 1;
  for (let x = 0; x <= width; x += 30) { scopeContext.beginPath(); scopeContext.moveTo(x, 0); scopeContext.lineTo(x, height); scopeContext.stroke(); }
  for (let y = 0; y <= height; y += 18) { scopeContext.beginPath(); scopeContext.moveTo(0, y); scopeContext.lineTo(width, y); scopeContext.stroke(); }
  if (!selectedDiagnostic) return;
  const d = selectedDiagnostic;
  const amplitude = 7 + d.vibration * 4;
  scopeContext.beginPath();
  for (let x = 0; x < width; x += 2) {
    const y = height / 2 + Math.sin(x / 13 + time / 110 + d.phase) * amplitude + Math.sin(x / 4.5 + time / 77) * 2.2;
    x ? scopeContext.lineTo(x, y) : scopeContext.moveTo(x, y);
  }
  scopeContext.strokeStyle = d.critical ? '#ff003c' : d.warning ? '#ffb800' : '#00f0ff';
  scopeContext.shadowColor = scopeContext.strokeStyle;
  scopeContext.shadowBlur = 8;
  scopeContext.lineWidth = 1.5;
  scopeContext.stroke();
  scopeContext.shadowBlur = 0;
}

function finishPartMotion() {
  robotMeshes.forEach(mesh => gsap.getTweensOf(mesh.position).forEach(tween => tween.progress(1)));
}

function resizeViewport() {
  const rect = container.getBoundingClientRect();
  camera.aspect = rect.width / Math.max(rect.height, 1);
  camera.updateProjectionMatrix();
  renderer.setSize(rect.width, rect.height);
}

let savedOverviewPos = null;
let savedOverviewTarget = null;

function selectPart(mesh) {
  if (!mesh) return;
  // A component click has higher intent than a decorative scan. Previously
  // scan.running silently discarded the click for roughly three seconds.
  if (scan.running) scan.cancel();
  if (selectedPartMesh === mesh) return;
  closeGuide();
  closeLibrary();
  showActionFeedback(mesh.userData.metadata?.name_vi || mesh.name, 'ĐANG MỞ TELEMETRY', 760);
  objectRotation.end();
  if (partGrab.mesh) handControls.reset();
  finishPartMotion();
  view.stop();
  picker.clear();
  if (!selectedPartMesh) {
    savedOverviewPos = camera.position.clone();
    savedOverviewTarget = controls.target.clone();
  }
  selectedPartMesh = mesh;
  robotMeshes.forEach(m => { m.visible = m === mesh; });
  floorRing.visible = floorRing2.visible = false;
  document.body.classList.add('inspecting');
  specPanel.classList.remove('hidden');
  document.getElementById('detail-tools').hidden = false;
  document.querySelectorAll('.pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.part === mesh.name);
  });
  tagElements.forEach(tag => {
    tag.classList.remove('active');
    tag.hidden = tag.dataset.part !== mesh.name;
  });
  btnToggleExplode.disabled = true;
  document.getElementById('btn-replay-scan').disabled = true;

  const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
  const meta = mesh.userData.metadata || {};
  document.getElementById('spec-part-title').textContent = meta.name_vi || mesh.name;
  document.getElementById('spec-joint-code').textContent = meta.joint_code || mesh.name;
  document.getElementById('spec-description').textContent = meta.description || 'Chưa có mô tả chi tiết.';
  document.getElementById('spec-mass').textContent = Number.isFinite(meta.mass) ? `${meta.mass.toFixed(2)} kg` : 'Chưa có dữ liệu';
  document.getElementById('spec-material').textContent = meta.material || 'Chưa có dữ liệu';
  document.getElementById('spec-dimensions').textContent = `${(size.x * 1000).toFixed(0)} × ${(size.y * 1000).toFixed(0)} × ${(size.z * 1000).toFixed(0)} mm`;
  document.getElementById('spec-role').textContent = meta.role || 'Chưa có dữ liệu';
  setDiagnostic(mesh);
  specPanel.classList.remove('part-updated');
  void specPanel.offsetWidth;
  specPanel.classList.add('part-updated');
  triggerSelectionFeedback(mesh);
  view.focus(mesh, 0.55);
}

function triggerSelectionFeedback(mesh) {
  // A brief lock-on cue confirms both mouse and pinch-and-release selection.
  mesh.geometry.boundingBox.getCenter(_hudWorldPoint);
  mesh.localToWorld(_hudWorldPoint);
  const point = _hudWorldPoint.clone().project(camera);
  const viewport = container.getBoundingClientRect();
  selectionPulse.style.setProperty('--lock-x', `${viewport.left + (point.x * 0.5 + 0.5) * viewport.width}px`);
  selectionPulse.style.setProperty('--lock-y', `${viewport.top + (-point.y * 0.5 + 0.5) * viewport.height}px`);
  selectionPulse.style.setProperty('--selection-color', selectedDiagnostic?.critical ? '#ff003c' : selectedDiagnostic?.warning ? '#ffb800' : '#00f0ff');
  selectionPulse.classList.remove('active');
  void selectionPulse.offsetWidth;
  selectionPulse.classList.add('active');
  setTimeout(() => selectionPulse.classList.remove('active'), 620);
  const material = mesh.material;
  if (!material?.emissive) return;
  material.emissive.setHex(selectedDiagnostic?.critical ? 0xff003c : selectedDiagnostic?.warning ? 0xffb800 : 0x00f0ff);
  gsap.killTweensOf(material);
  gsap.fromTo(material, { emissiveIntensity: 1.5 }, {
    emissiveIntensity: 0.32,
    duration: 0.72,
    ease: 'power2.out',
    // Restore this mesh even if selection moved on while the cue was playing.
    onComplete: () => {
      const base = material.userData.interactionBaseEmissive;
      if (xrayEffect?.enabled && base) {
        material.emissive.copy(base.color);
        material.emissiveIntensity = base.intensity;
      } else {
        material.emissive.setHex(0x000000);
        material.emissiveIntensity = 0.32;
      }
    },
  });
  labelGesture.textContent = `AI LOCK · ${mesh.userData.metadata?.name_vi || mesh.name} · PINCH GIỮ ĐỂ KÉO`;
}

function clearSelection() {
  if (!selectedPartMesh) return;
  view.stop();
  picker.clear();
  handControls.reset();
  selectedPartMesh = null;
  selectedDiagnostic = null;
  delete specPanel.dataset.severity;
  delete svgLayer.dataset.severity;
  document.getElementById('telemetry-anomaly').textContent = 'MONITORING';
  controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
  document.getElementById('btn-drag-mode').setAttribute('aria-pressed', 'false');
  document.getElementById('btn-drag-mode').textContent = '⟳ KÉO: XOAY';
  robotMeshes.forEach(mesh => { mesh.visible = true; });
  floorRing.visible = floorRing2.visible = true;
  tagElements.forEach(tag => { tag.hidden = false; });
  document.body.classList.remove('inspecting');
  document.getElementById('detail-tools').hidden = true;
  specPanel.classList.add('hidden');
  document.querySelectorAll('.pill-btn').forEach(btn => btn.classList.remove('active'));
  btnToggleExplode.disabled = scan.running;
  document.getElementById('btn-replay-scan').disabled = scan.running;
  const targetPos = savedOverviewPos || defaultCameraPosition.clone();
  const targetLook = savedOverviewTarget || defaultCameraTarget.clone();
  savedOverviewPos = savedOverviewTarget = null;
  controls.minDistance = 0.3;
  controls.maxDistance = Math.max(5, defaultCameraPosition.distanceTo(defaultCameraTarget) * 2);
  view.moveTo(targetPos, targetLook, 0.55);
}

// Selection remains in the CAD panel; only hover changes emissive.
const loadStatus = document.getElementById('model-status');
const pickerParts = [];
const mapStereoPointer = (x, y, rect) => (
  document.body.classList.contains('ar-stereo-mode') && typeof stereoWarp !== 'undefined'
    ? stereoWarp.screenToEyeRayInput(x, y, rect)
    : null
);
const picker = createPartPicker(camera, renderer.domElement, pickerParts,
  hit => scan.canPick(hit), mapStereoPointer);
let pointerDown = null;
let pointerDragged = false;
renderer.domElement.addEventListener('pointerdown', event => {
  pointerDown = { x: event.clientX, y: event.clientY, id: event.pointerId };
  pointerDragged = event.button !== 0 || !event.isPrimary;
});
renderer.domElement.addEventListener('pointermove', event => {
  if (pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) {
    pointerDragged = true;
  }
});
renderer.domElement.addEventListener('pointercancel', () => { pointerDown = null; });
renderer.domElement.addEventListener('click', event => {
  if (!pointerDown || pointerDragged) return;
  pointerDown = null;
  picker.move(event.clientX, event.clientY);
  const mesh = picker.update();
  if (mesh) selectPart(mesh);
  // Clicking empty space keeps the inspection open; use Back or Escape to leave.
});

// Bottom quick pills click
const partPills = document.getElementById('parts-pill-container');
function renderPartPills() {
  partPills.replaceChildren();
  featuredMeshes().forEach((mesh, index) => {
    const metadata = mesh.userData.metadata || {};
    const button = document.createElement('button');
    button.className = 'pill-btn';
    button.dataset.part = mesh.name;
    button.textContent = `${String(index + 1).padStart(2, '0')}. ${metadata.joint_code || mesh.name}`;
    button.title = metadata.name_vi || mesh.name;
    button.addEventListener('click', () => selectPart(mesh));
    partPills.appendChild(button);
  });
}

const libraryDialog = document.getElementById('device-library');
const libraryGrid = document.getElementById('library-grid');
const libraryCategories = document.getElementById('library-categories');
const librarySearch = document.getElementById('library-search');
const btnOpenLibrary = document.getElementById('btn-open-library');
let libraryFilter = 'TẤT CẢ';

function renderLibrary() {
  if (!libraryGrid) return;
  const search = librarySearch.value.trim().toLocaleLowerCase('vi');
  const categories = [...new Set(libraryDevices.map(device => device.category).filter(Boolean))];
  libraryCategories.replaceChildren();
  ['TẤT CẢ', ...categories].forEach(category => {
    const filter = document.createElement('button');
    filter.className = `library-filter${libraryFilter === category ? ' active' : ''}`;
    filter.textContent = category;
    filter.setAttribute('aria-pressed', String(libraryFilter === category));
    filter.addEventListener('click', () => { libraryFilter = category; renderLibrary(); });
    libraryCategories.appendChild(filter);
  });
  const visible = libraryDevices.filter(device => {
    const text = [device.name, device.name_vi, device.category, ...(device.tags || [])].join(' ').toLocaleLowerCase('vi');
    return (libraryFilter === 'TẤT CẢ' || device.category === libraryFilter) && (!search || text.includes(search));
  });
  libraryGrid.replaceChildren();
  if (!visible.length) {
    const empty = document.createElement('p');
    empty.className = 'library-empty';
    empty.textContent = 'Không tìm thấy thiết bị phù hợp.';
    libraryGrid.appendChild(empty);
    return;
  }
  visible.forEach(device => {
    const card = document.createElement('button');
    card.className = `device-card${activeDevice?.id === device.id ? ' active' : ''}`;
    card.dataset.deviceId = device.id;
    card.setAttribute('aria-label', `Tải thiết bị ${device.name_vi || device.name}`);
    const image = document.createElement('img');
    image.src = deviceAsset(device, device.thumbnail);
    image.alt = '';
    const body = document.createElement('div');
    body.className = 'device-card-body';
    const category = document.createElement('span');
    category.className = 'device-card-category';
    category.textContent = device.category || 'THIẾT BỊ CAD';
    const name = document.createElement('h3');
    name.textContent = device.name_vi || device.name;
    const description = document.createElement('p');
    description.textContent = device.description || 'Chưa có mô tả.';
    const meta = document.createElement('div');
    meta.className = 'device-card-meta';
    meta.innerHTML = `<span>${device.parts.length} LINH KIỆN</span><span>${activeDevice?.id === device.id ? 'ĐANG DÙNG' : 'CHỌN TẢI'}</span>`;
    const tags = document.createElement('div');
    tags.className = 'device-card-tags';
    (device.tags || []).slice(0, 4).forEach(tag => {
      const chip = document.createElement('span');
      chip.textContent = tag;
      tags.appendChild(chip);
    });
    body.append(category, name, description, meta, tags);
    card.append(image, body);
    card.addEventListener('click', () => loadDevice(device));
    libraryGrid.appendChild(card);
  });
}

function openLibrary() {
  closeGuide();
  document.querySelector('details.hud-tools')?.removeAttribute('open');
  if (opticsPanel && !opticsPanel.hidden) setOpticsOpen(false);
  handControls.reset();
  libraryDialog.hidden = false;
  document.body.classList.add('library-open');
  renderLibrary();
  requestAnimationFrame(() => librarySearch.focus());
}
function closeLibrary() {
  if (!libraryDialog || libraryDialog.hidden) return;
  libraryDialog.hidden = true;
  document.body.classList.remove('library-open');
  btnOpenLibrary.focus({ preventScroll: true });
}
btnOpenLibrary.addEventListener('click', openLibrary);
document.getElementById('btn-close-library').addEventListener('click', closeLibrary);
document.getElementById('btn-lib-scroll-up')?.addEventListener('click', () => {
  audioFeedback.click();
  libraryGrid?.scrollBy({ top: -160, behavior: 'smooth' });
});
document.getElementById('btn-lib-scroll-down')?.addEventListener('click', () => {
  audioFeedback.click();
  libraryGrid?.scrollBy({ top: 160, behavior: 'smooth' });
});
libraryDialog.addEventListener('click', event => { if (event.target.matches('[data-close-library]')) closeLibrary(); });
librarySearch.addEventListener('input', renderLibrary);

const libraryImportName = document.getElementById('library-import-name');
const libraryImportFile = document.getElementById('library-import-file');
const libraryImportDropzone = document.getElementById('library-import-dropzone');
const libraryImportStatus = document.getElementById('library-import-status');

function setLibraryImportStatus(message, isError = false) {
  libraryImportStatus.textContent = message;
  libraryImportStatus.classList.toggle('error', isError);
}

async function importLibraryZip(file) {
  if (!file) return;
  if (!file.name.toLocaleLowerCase('vi').endsWith('.zip')) {
    setLibraryImportStatus('Hãy chọn tệp .ZIP chứa STEP/STP hoặc STL.', true);
    return;
  }
  if (file.size > 250 * 1024 * 1024) {
    setLibraryImportStatus('ZIP vượt giới hạn 250 MB.', true);
    return;
  }
  libraryImportDropzone.disabled = true;
  libraryImportFile.disabled = true;
  setLibraryImportStatus(`Đang kiểm tra và nhập ${file.name}…`);
  try {
    const query = new URLSearchParams({ filename: file.name });
    const requestedName = libraryImportName.value.trim();
    if (requestedName) query.set('name', requestedName);
    const response = await fetch(`/api/library/import-zip?${query}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: file,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.status !== 'success') throw new Error(payload.message || `HTTP ${response.status}`);
    setLibraryImportStatus(`Đã nhập ${payload.source_format}: đang nạp model…`);
    await loadLibrary();
    const imported = libraryDevices.find(device => device.id === payload.device_id);
    if (!imported) throw new Error('Thiết bị đã nhập không xuất hiện trong thư viện.');
    await loadDevice(imported);
    labelGesture.textContent = `ĐÃ NẠP ${imported.name_vi || imported.name}`;
    labelGesture.title = 'Model được tạo tự động từ ZIP';
  } catch (error) {
    setLibraryImportStatus(`Không thể nhập ZIP: ${error.message}`, true);
  } finally {
    libraryImportDropzone.disabled = false;
    libraryImportFile.disabled = false;
    libraryImportFile.value = '';
  }
}

libraryImportDropzone.addEventListener('click', () => libraryImportFile.click());
libraryImportFile.addEventListener('change', () => importLibraryZip(libraryImportFile.files?.[0]));
['dragenter', 'dragover'].forEach(type => libraryImportDropzone.addEventListener(type, event => {
  event.preventDefault();
  libraryImportDropzone.classList.add('drag-over');
}));
['dragleave', 'drop'].forEach(type => libraryImportDropzone.addEventListener(type, event => {
  event.preventDefault();
  libraryImportDropzone.classList.remove('drag-over');
}));
libraryImportDropzone.addEventListener('drop', event => importLibraryZip(event.dataTransfer?.files?.[0]));

document.getElementById('btn-close-spec').addEventListener('click', clearSelection);
document.getElementById('btn-isolate-part').addEventListener('click', clearSelection);
window.addEventListener('keydown', event => {
  if (guideModal && !guideModal.hidden) {
    if (event.key === 'Escape') { closeGuide(); return; }
    if (event.key === 'ArrowRight' && guideIndex < guideSteps.length - 1) { guideIndex += 1; renderGuideStep(); return; }
    if (event.key === 'ArrowLeft' && guideIndex > 0) { guideIndex -= 1; renderGuideStep(); return; }
  }
  if (event.key === 'Escape' && !libraryDialog.hidden) { closeLibrary(); return; }
  if (event.key === 'Escape' && palmMenu?.isOpen()) { palmMenu.close(); return; }
  if ((event.key === 'm' || event.key === 'M') && !event.target?.matches('input, textarea, select')) {
    if (!palmLauncherMode) setPalmLauncherMode(true, { persist: false });
    if (palmMenu?.isOpen()) palmMenu.close();
    else palmMenu?.openForPreview({ pin: true });
    return;
  }
  if (event.key === 'Escape') { handControls.reset(); clearSelection(); }
});

// Reframe the current subject without leaving inspection.
document.getElementById('btn-reset-view').addEventListener('click', () => {
  // Reset the complete workspace, not merely the currently inspected mesh.
  if (recenterFront()) return;
  handControls.reset();
  clearSelection();
  objectRotation.restore(robotGroup);
  controls.minDistance = 0.3;
  controls.maxDistance = Math.max(5, defaultCameraPosition.distanceTo(defaultCameraTarget) * 2);
  view.moveTo(defaultCameraPosition.clone(), defaultCameraTarget.clone());
});
document.getElementById('btn-detail-fit').addEventListener('click', () => {
  if (selectedPartMesh) view.focus(selectedPartMesh);
});
document.getElementById('btn-zoom-in').addEventListener('click', () => view.zoomBy(0.8));
document.getElementById('btn-zoom-out').addEventListener('click', () => view.zoomBy(1.25));
document.getElementById('btn-drag-mode').addEventListener('click', event => {
  const pan = controls.mouseButtons.LEFT !== THREE.MOUSE.PAN;
  controls.mouseButtons.LEFT = pan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  event.currentTarget.setAttribute('aria-pressed', String(pan));
  event.currentTarget.textContent = pan ? '↔ KÉO: DI CHUYỂN' : '⟳ KÉO: XOAY';
});
document.getElementById('btn-reset-parts').addEventListener('click', () => {
  handControls.reset();
  if (!explodedView || scan.running) return;
  if (!selectedPartMesh) objectRotation.restore(robotGroup);
  explodedView.restorePositions(selectedPartMesh ? [selectedPartMesh] : robotMeshes);
});

const btnToggleExplode = document.getElementById('btn-toggle-explode');
const btnToggleXRay = document.getElementById('btn-toggle-xray');
btnToggleExplode.disabled = true;
btnToggleXRay.disabled = true;
btnToggleExplode.addEventListener('click', toggleExplodedView);
btnToggleXRay.addEventListener('click', () => {
  if (!xrayEffect || scan.running) return;
  xrayEffect.toggle();
  btnToggleXRay.classList.toggle('active', xrayEffect.enabled);
  btnToggleXRay.setAttribute('aria-pressed', String(xrayEffect.enabled));
  btnToggleXRay.textContent = xrayEffect.enabled ? '◉ X-RAY: BẬT' : '◌ X-RAY';
  const message = xrayEffect.enabled
    ? 'X-RAY HOLOGRAM · VỎ TRONG MỜ, ĐƯỜNG VIỀN PHÁT SÁNG'
    : 'X-RAY ĐÃ TẮT · TRỞ VỀ VẬT LIỆU CAD';
  labelGesture.textContent = message;
  labelGesture.title = message;
});
document.getElementById('btn-replay-scan').addEventListener('click', () => {
  if (!robotMeshes.length || scan.running) return;
  // Finish existing moves before measuring world-space scan bounds.
  robotMeshes.forEach(mesh => gsap.getTweensOf(mesh.position).forEach(tween => tween.progress(1)));
  clearSelection();
  scan.start(robotGroup);
});

// ========================================================
// 5. AR CAMERA PASSTHROUGH & MEDIAPIPE GESTURE TRACKING
// ========================================================
const videoElement = document.getElementById('ar-camera-feed');
const handCanvas = document.getElementById('hand-skeleton-canvas');
handCanvas.width = window.innerWidth;
handCanvas.height = window.innerHeight;

let handTracker = null;
let isCameraRunning = false;
const FAST_HAND_TRACKING_KEY = 'dtx-ar-fast-hand-tracking';
let fastHandTracking = (() => {
  try {
    const saved = localStorage.getItem(FAST_HAND_TRACKING_KEY);
    return saved === null ? isEmbeddedGpu : saved === '1';
  } catch {
    return isEmbeddedGpu;
  }
})();

const pillCamera = document.getElementById('pill-camera');
const labelCamera = document.getElementById('label-camera');
const labelGesture = document.getElementById('label-gesture');
const btnToggleCam = document.getElementById('btn-toggle-cam');
const btnToggleFastHand = document.getElementById('btn-toggle-fast-hand');

function syncFastHandButton() {
  if (!btnToggleFastHand) return;
  btnToggleFastHand.setAttribute('aria-pressed', String(fastHandTracking));
  btnToggleFastHand.textContent = fastHandTracking ? '⚡ TAY NHANH: BẬT' : '◌ TAY CHÍNH XÁC';
  btnToggleFastHand.title = fastHandTracking
    ? 'FAST: ưu tiên bám cử chỉ nhanh, vẫn theo dõi 2 tay'
    : 'PRECISION: ngưỡng nhận diện chặt hơn, có thể chậm hơn';
}
syncFastHandButton();

btnToggleFastHand?.addEventListener('click', () => {
  fastHandTracking = !fastHandTracking;
  try { localStorage.setItem(FAST_HAND_TRACKING_KEY, fastHandTracking ? '1' : '0'); } catch {}
  syncFastHandButton();
  showActionFeedback(fastHandTracking ? 'FAST HAND TRACKING' : 'PRECISION HAND TRACKING', 'ĐANG ÁP DỤNG CẤU HÌNH', 1050);
  labelGesture.textContent = 'ĐANG KHỞI ĐỘNG LẠI TRACKER TAY...';
  // Model options are immutable after MediaPipe starts.  Reload keeps the
  // camera URL state and reopens it automatically, avoiding a stale worker.
  setTimeout(() => window.location.reload(), 420);
});

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))
  ]);
}

btnToggleCam.addEventListener('click', async () => {
  btnToggleCam.disabled = true;
  if (!isCameraRunning) {
    try {
      labelCamera.innerText = 'CAMERA: ĐANG BẬT...';
      const stream = await withTimeout(
        navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 24, max: 30 },
            facingMode: 'user'
          },
          audio: false
        }),
        10000,
        'Hết thời gian chờ kết nối camera USB/WebRTC.'
      );
      videoElement.srcObject = stream;
      await videoElement.play();
      videoElement.classList.add('active');

      // Initialize HandTracker (offline local WASM + CPU fallback for Raspberry Pi)
      if (!handTracker) {
        labelCamera.innerText = 'CAMERA: NẠP AI BÀN TAY...';
        const { ARHandTracker } = await import('./hands.js?v=14');
        handTracker = new ARHandTracker(videoElement, handCanvas, {
          embeddedGpu: isEmbeddedGpu,
          fastMode: fastHandTracking,
          numHands: 2,
        });
        window.__datkHandTracker = handTracker;
        await withTimeout(handTracker.initialize(), 20000, 'Hết thời gian nạp mô hình nhận diện tay.');
      }

      handTracker.start(onHandTrackingResults);

      isCameraRunning = true;
      pillCamera.querySelector('.pill-dot').className = 'pill-dot on';
      labelCamera.innerText = 'CAMERA: AR PASSTHROUGH';
      btnToggleCam.innerHTML = '<span class="btn-icon">🛑</span> TẮT CAMERA';
      btnToggleCam.classList.remove('primary');
      btnToggleCam.classList.add('ghost');

    } catch (err) {
      if (videoElement.srcObject) videoElement.srcObject.getTracks().forEach(track => track.stop());
      videoElement.srcObject = null;
      videoElement.classList.remove('active');
      handTracker?.stop();
      handTracker = null;
      console.error('Không thể truy cập camera:', err);
      labelCamera.innerText = 'CAMERA: LỖI';
      labelGesture.textContent = err?.message || 'Kiểm tra quyền camera rồi thử lại.';
    } finally {
      btnToggleCam.disabled = false;
    }
  } else {
    // Stop camera
    if (videoElement.srcObject) {
      videoElement.srcObject.getTracks().forEach(track => track.stop());
      videoElement.srcObject = null;
    }
    videoElement.classList.remove('active');
    if (handTracker) handTracker.stop();

    const ctx = handCanvas.getContext('2d');
    ctx.clearRect(0, 0, handCanvas.width, handCanvas.height);

    isCameraRunning = false;
    pillCamera.querySelector('.pill-dot').className = 'pill-dot off';
    labelCamera.innerText = 'CAMERA: TẮT';
    labelGesture.innerText = 'CỬ CHỈ: CHỜ BÀN TAY';
    btnToggleCam.innerHTML = '<span class="btn-icon">📷</span> BẬT CAMERA KÍNH';
    btnToggleCam.classList.add('primary');
    btnToggleCam.classList.remove('ghost');
    spatialCursor.classList.add('hidden');
    clearHoverHighlight();
    handControls.reset();
    spatialCursor.classList.remove('pinching');
    btnToggleCam.disabled = false;
  }
});

if (new URLSearchParams(window.location.search).get('cam') === '1') {
  setTimeout(() => { if (!isCameraRunning && !btnToggleCam.disabled) btnToggleCam.click(); }, 700);
}

// The same gesture controller drives the full assembly and an inspected part.
const spatialCursor = document.getElementById('spatial-cursor');
const cursorLabel = document.getElementById('cursor-label');
const spatialCursorRight = document.getElementById('spatial-cursor-right');
const cursorLabelRight = spatialCursorRight?.querySelector('.cursor-label');
const PART_DWELL_MS = 850;
let partDwellMesh = null;
let partDwellStart = 0;
let partDwellTriggered = false;

function updateSpatialCursors({
  visible = false,
  x = 0,
  y = 0,
  pinching = false,
  targeting = false,
  overUi = false,
  grabbing = false,
  dwell = 0,
  label = '',
} = {}) {
  const cursors = [
    { el: spatialCursor, lbl: cursorLabel, cx: x, cy: y },
    { el: spatialCursorRight, lbl: cursorLabelRight, cx: x, cy: y },
  ];
  if (!visible) {
    for (const c of cursors) {
      if (!c.el) continue;
      c.el.classList.add('hidden');
      c.el.classList.remove('pinching', 'targeting', 'over-ui', 'dwelling', 'grabbing');
      c.el.style.setProperty('--dwell', '0');
    }
    return;
  }

  let leftX = x;
  let rightX = x;
  const showTwin = stereoMode && Boolean(spatialCursorRight);
  if (showTwin) {
    const m = handTracker?.getStereoMetrics?.();
    const delta = m?.stereoDeltaX || (window.innerWidth * 0.42);
    const half = window.innerWidth / 2;
    leftX = Math.max(20, Math.min(half - 20, x >= half ? x - delta : x));
    rightX = leftX + delta;
  }

  const coords = [leftX, rightX];
  cursors.forEach((c, idx) => {
    if (!c.el) return;
    if (idx === 1 && !showTwin) {
      c.el.classList.add('hidden');
      return;
    }
    c.el.classList.remove('hidden');
    c.el.classList.toggle('pinching', Boolean(pinching));
    c.el.classList.toggle('targeting', Boolean(targeting));
    c.el.classList.toggle('over-ui', Boolean(overUi));
    c.el.classList.toggle('grabbing', Boolean(grabbing));
    const dwelling = dwell > 0 && dwell < 1;
    c.el.classList.toggle('dwelling', dwelling);
    c.el.style.setProperty('--dwell', dwell.toFixed(3));
    c.el.style.left = `${coords[idx].toFixed(1)}px`;
    c.el.style.top = `${y.toFixed(1)}px`;
    if (c.lbl && label) c.lbl.textContent = label;
  });
}

const audioFeedback = createAudioFeedback();
let handDockDragOffset = null;
let handPanelDrag = null;
const handUI = createHandUI(renderer.domElement, {
  snapMargin: 16,
  dwellMs: 750,
  onHoverChange: () => audioFeedback.hover(),
  onPress: (element) => {
    audioFeedback.click();
    const label = element?.getAttribute('aria-label') || element?.title || element?.textContent?.trim();
    if (label) showActionFeedback(label, 'ĐÃ NHẬN TỪ CỬ CHỈ');
  },
  onDragStart: (element, point) => {
    if (element === dockDragHandle && !isStereoMode()) {
      const rect = actionDock.getBoundingClientRect();
      placeDock(rect.left, rect.top);
      handDockDragOffset = { x: point.x - rect.left, y: point.y - rect.top };
      actionDock.classList.add('is-dragging');
      audioFeedback.click();
      return true;
    }
    const name = element.dataset.stereoPanel;
    if (name && (isStereoMode() || (name !== 'top-bar' && name !== 'bottom-bar' && element !== dockDragHandle))) {
      const sourceEl = panelSources.get(name);
      if (!sourceEl) return false;
      const map = getPanelOffsetMap();
      handPanelDrag = {
        name,
        sourceEl,
        startX: point.x,
        startY: point.y,
        offset: { ...(map[name] || { x: 0, y: 0 }) },
      };
      document.body.classList.add('is-dragging-stereo-panel');
      audioFeedback.click();
      return true;
    }
    return false;
  },
  onDragMove: (_element, point) => {
    if (handPanelDrag) {
      movePanelDrag(handPanelDrag, point.x, point.y);
      return;
    }
    if (!handDockDragOffset) return;
    placeDock(point.x - handDockDragOffset.x, point.y - handDockDragOffset.y);
  },
  onDragEnd: () => {
    if (handPanelDrag) {
      const { name } = handPanelDrag;
      const cur = getPanelOffsetMap()[name] || { x: 0, y: 0 };
      setPanelOffset(name, cur.x, cur.y, true);
      document.body.classList.remove('is-dragging-stereo-panel');
      handPanelDrag = null;
      return;
    }
    if (!handDockDragOffset) return;
    const rect = actionDock.getBoundingClientRect();
    placeDock(rect.left, rect.top, true);
    actionDock.classList.remove('is-dragging');
    handDockDragOffset = null;
  },
});
const btnToggleArGlasses = document.getElementById('btn-toggle-ar-glasses');
const btnTogglePalmLauncher = document.getElementById('btn-toggle-palm-launcher');
let palmMenu = null;
const stereoHudMirrors = [];
let palmLauncherMode = false;
let palmLauncherManualPref = (() => {
  try { return localStorage.getItem('dtx-ar-palm-launcher'); } catch { return null; }
})();

function setClassicDockVisible(visible) {
  const allow = !document.body.classList.contains('ar-stereo-mode') && Boolean(visible);
  document.body.classList.toggle('palm-dock-visible', allow);
  stereoHudMirrors?.forEach(fn => fn());
  palmMenu?.refresh();
}

function setPalmLauncherMode(enabled, { persist = true } = {}) {
  palmLauncherMode = Boolean(enabled);
  document.body.classList.toggle('palm-launcher-mode', palmLauncherMode);
  if (btnTogglePalmLauncher) {
    btnTogglePalmLauncher.setAttribute('aria-pressed', String(palmLauncherMode));
    btnTogglePalmLauncher.classList.toggle('active', palmLauncherMode);
    btnTogglePalmLauncher.textContent = palmLauncherMode ? '🖐 MENU VÒNG TAY: BẬT' : '🖐 MENU VÒNG TAY';
  }
  if (persist) {
    palmLauncherManualPref = palmLauncherMode ? '1' : '0';
    try { localStorage.setItem('dtx-ar-palm-launcher', palmLauncherManualPref); } catch {}
  }
  palmMenu?.setEnabled(palmLauncherMode);
  stereoHudMirrors?.forEach(fn => fn());
}

btnTogglePalmLauncher?.addEventListener('click', () => {
  audioFeedback.click();
  setPalmLauncherMode(!palmLauncherMode, { persist: true });
});

function syncAutoPalmLauncher() {
  const inAr = document.body.classList.contains('ar-stereo-mode') || document.body.classList.contains('ar-glasses-mode');
  if (palmLauncherManualPref === '0') setPalmLauncherMode(false, { persist: false });
  else if (palmLauncherManualPref === '1' || inAr) setPalmLauncherMode(true, { persist: false });
  else setPalmLauncherMode(false, { persist: false });
}

function setArGlassesMode(enabled) {
  const active = Boolean(enabled);
  document.body.classList.toggle('ar-glasses-mode', active);
  if (btnToggleArGlasses) {
    btnToggleArGlasses.setAttribute('aria-pressed', String(active));
    btnToggleArGlasses.classList.toggle('active', active);
    btnToggleArGlasses.textContent = active ? '🕶 AR GLASSES: BẬT' : '🕶 AR GLASSES';
  }
  try { localStorage.setItem('dtx-ar-glasses-mode', active ? '1' : '0'); } catch {}
  syncAutoPalmLauncher();
}
btnToggleArGlasses?.addEventListener('click', () => {
  audioFeedback.click();
  setArGlassesMode(!document.body.classList.contains('ar-glasses-mode'));
});
if (new URLSearchParams(window.location.search).get('glasses') === '1' ||
    (() => { try { return localStorage.getItem('dtx-ar-glasses-mode') === '1'; } catch { return false; } })()) {
  setArGlassesMode(true);
}

const btnToggleCalGrid = document.getElementById('btn-toggle-cal-grid');
const arCalGrid = document.getElementById('ar-cal-grid');
function setCalGrid(active) {
  if (!arCalGrid) return;
  arCalGrid.hidden = !active;
  btnToggleCalGrid?.setAttribute('aria-pressed', String(active));
  btnToggleCalGrid?.classList.toggle('active', active);
  if (btnToggleCalGrid) {
    btnToggleCalGrid.textContent = active ? '⊞ LƯỚI CĂN KÍNH: BẬT' : '⊞ LƯỚI CĂN KÍNH';
  }
  stereoWarp?.setParams({ showGrid: active });
  const btnOptGrid = document.getElementById('btn-optics-grid');
  if (btnOptGrid) {
    btnOptGrid.setAttribute('aria-pressed', String(active));
    btnOptGrid.classList.toggle('active', active);
  }
}
btnToggleCalGrid?.addEventListener('click', () => {
  audioFeedback.click();
  if (!arCalGrid) return;
  setCalGrid(arCalGrid.hidden);
});

// Wide fusion-first preset for the 2560x1440 panel:
// - each eye occupies exactly 1280px, with optical centres at x=640/1920;
// - eyeSep=0 duplicates the same world image to both eyes so the wearer first
//   obtains one clean fused object (no diplopia); physical depth can later be
//   introduced in small calibrated steps;
// - the 6-inch 2K panel gives each eye 1280px = about 66.4mm.  Reducing
//   zoom from 0.78 to 0.75 is a 0.75/0.78 scale factor; keep the same fusion
//   geometry by scaling the 58.1mm inter-eye image-centre spacing to 55.9mm.
//   offset -0.0793 moves each view 101.5px (about 5.27mm) toward the nose.
// - this preserves the wide no-crop calibration while making both the view
//   scale and eye-to-eye placement change together.
const OPTICS_DEFAULTS = { k1: 0.10, k2: 0.015, keystone: -0.015, zoom: 0.75, centerOffset: -0.0793, eyeSep: 0, swapEyes: false, topOffset: 0 };
function loadOpticsProfile() {
  try {
    const raw = localStorage.getItem('dtx-ar-optics');
    return raw ? { ...OPTICS_DEFAULTS, ...JSON.parse(raw) } : { ...OPTICS_DEFAULTS };
  } catch {
    return { ...OPTICS_DEFAULTS };
  }
}
function saveOpticsProfile(profile) {
  try { localStorage.setItem('dtx-ar-optics', JSON.stringify(profile)); } catch {}
}

const opticsProfile = loadOpticsProfile();
const opticsUrlParams = new URLSearchParams(window.location.search);
// The kiosk explicitly requests this profile so a stale local calibration can
// never bring back the small, clipped goggles-shaped viewport after reboot.
if (opticsUrlParams.get('optics') === 'wide') {
  Object.assign(opticsProfile, OPTICS_DEFAULTS);
  saveOpticsProfile(opticsProfile);
}
const urlTopParam = opticsUrlParams.get('top');
if (urlTopParam !== null && !Number.isNaN(Number(urlTopParam))) {
  opticsProfile.topOffset = Math.max(0, Math.min(65, Number(urlTopParam)));
}

const stereoWarp = createStereoWarp(renderer, scene, camera, opticsProfile);
const btnToggleStereo = document.getElementById('btn-toggle-stereo');
const btnToggleStereoHud = document.getElementById('btn-toggle-stereo-hud');
let stereoMode = false;
let stereoReadoutsVisible = false;

// The WebGL scene is rendered once per eye, so the operational HUD must follow
// the same two-eye layout. A single full-width DOM HUD sits across the prism
// seam and each eye receives a different half of it, which looks like layers
// are colliding in the combiner. Keep the live surface in the left eye and
// provide an event-forwarding visual twin in the right eye.
const panelSources = new Map();
const STEREO_PANEL_POSITION_KEY = 'dtx-ar-stereo-panel-offsets-v1';
const DESKTOP_PANEL_POSITION_KEY = 'dtx-ar-desktop-panel-offsets-v1';
let activePanelDrag = null;
let stereoPanelOffsets = {};
let desktopPanelOffsets = {};
try {
  stereoPanelOffsets = JSON.parse(localStorage.getItem(STEREO_PANEL_POSITION_KEY) || '{}') || {};
} catch {
  stereoPanelOffsets = {};
}
try {
  desktopPanelOffsets = JSON.parse(localStorage.getItem(DESKTOP_PANEL_POSITION_KEY) || '{}') || {};
} catch {
  desktopPanelOffsets = {};
}

const isStereoMode = () => document.body.classList.contains('ar-stereo-mode');
const getPanelOffsetMap = (stereo = isStereoMode()) => (stereo ? stereoPanelOffsets : desktopPanelOffsets);

function applyPanelCssOffset(name, next, stereo) {
  const prefix = stereo ? '--stereo' : '--panel';
  document.documentElement.style.setProperty(`${prefix}-${name}-x`, `${next.x}px`);
  document.documentElement.style.setProperty(`${prefix}-${name}-y`, `${next.y}px`);
}

function setPanelOffset(name, x = 0, y = 0, persist = false, stereo = isStereoMode()) {
  const next = { x: Math.round(Number(x) || 0), y: Math.round(Number(y) || 0) };
  const map = getPanelOffsetMap(stereo);
  map[name] = next;
  applyPanelCssOffset(name, next, stereo);
  if (persist) {
    const key = stereo ? STEREO_PANEL_POSITION_KEY : DESKTOP_PANEL_POSITION_KEY;
    try { localStorage.setItem(key, JSON.stringify(map)); } catch {}
  }
}

function resetSpatialPanelPositions() {
  const names = ['top-bar', 'telemetry', 'bottom-bar', 'detail-tools', 'inspection', 'optics', 'dock'];
  for (const [stereo, key] of [[true, STEREO_PANEL_POSITION_KEY], [false, DESKTOP_PANEL_POSITION_KEY]]) {
    for (const name of names) applyPanelCssOffset(name, { x: 0, y: 0 }, stereo);
    if (stereo) stereoPanelOffsets = {};
    else desktopPanelOffsets = {};
    try { localStorage.removeItem(key); } catch {}
  }
}

function addStereoPanelDragHandle(selector, name) {
  const sourceEl = document.querySelector(selector);
  if (!sourceEl) return;
  sourceEl.dataset.stereoPanel = name;
  panelSources.set(name, sourceEl);
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'stereo-panel-drag-handle';
  handle.dataset.stereoPanel = name;
  handle.dataset.handDrag = name;
  handle.setAttribute('aria-label', 'Kéo để di chuyển bảng thông tin');
  handle.title = 'Kéo để di chuyển · nhấn đúp để trả về mặc định';
  handle.textContent = '⋮⋮ KÉO';
  sourceEl.appendChild(handle);
  setPanelOffset(name, stereoPanelOffsets[name]?.x || 0, stereoPanelOffsets[name]?.y || 0, false, true);
  if (name !== 'top-bar' && name !== 'bottom-bar') {
    setPanelOffset(name, desktopPanelOffsets[name]?.x || 0, desktopPanelOffsets[name]?.y || 0, false, false);
  }
}

addStereoPanelDragHandle('.ar-top-bar', 'top-bar');
addStereoPanelDragHandle('.telemetry-rail', 'telemetry');
addStereoPanelDragHandle('.ar-bottom-bar', 'bottom-bar');
addStereoPanelDragHandle('#detail-tools', 'detail-tools');
addStereoPanelDragHandle('#cad-spec-panel', 'inspection');
addStereoPanelDragHandle('#ar-optics-panel', 'optics');
if (dockDragHandle) {
  dockDragHandle.dataset.stereoPanel = 'dock';
  panelSources.set('dock', actionDock);
  setPanelOffset('dock', stereoPanelOffsets.dock?.x || 0, stereoPanelOffsets.dock?.y || 0, false, true);
}

function movePanelDrag(drag, clientX, clientY) {
  const { name, sourceEl, startX, startY, offset } = drag;
  const stereo = isStereoMode();
  const cur = getPanelOffsetMap(stereo)[name] || { x: 0, y: 0 };
  const active = getDockBounds();
  const rect = sourceEl.getBoundingClientRect();
  const maxRight = stereo ? active.left + active.width / 2 : active.right;
  const minX = cur.x + active.left + 8 - rect.left;
  const maxX = cur.x + maxRight - 8 - rect.right;
  const minY = cur.y + active.top + 8 - rect.top;
  const maxY = cur.y + active.bottom - 8 - rect.bottom;
  const x = Math.min(Math.max(offset.x + clientX - startX, minX), maxX);
  const y = Math.min(Math.max(offset.y + clientY - startY, minY), maxY);
  setPanelOffset(name, x, y, false, stereo);
}

document.addEventListener('pointerdown', event => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  const handle = event.target.closest('.stereo-panel-drag-handle, .dock-drag-handle');
  const headerDrag = !handle && !event.target.closest('button, input, a, summary')
    ? event.target.closest('.cad-header, .optics-header, .telemetry-rail__head')?.closest('[data-stereo-panel]')
    : null;
  const dragTrigger = handle || headerDrag;
  const name = dragTrigger?.dataset.stereoPanel;
  if (!dragTrigger || !name) return;
  if (!isStereoMode() && (dragTrigger === dockDragHandle || name === 'top-bar' || name === 'bottom-bar')) return;
  const sourceEl = panelSources.get(name);
  if (!sourceEl) return;
  event.preventDefault();
  event.stopPropagation();
  const offset = { ...(getPanelOffsetMap()[name] || { x: 0, y: 0 }) };
  activePanelDrag = { pointerId: event.pointerId, name, sourceEl, startX: event.clientX, startY: event.clientY, offset };
  dragTrigger.setPointerCapture?.(event.pointerId);
  document.body.classList.add('is-dragging-stereo-panel');
}, true);
document.addEventListener('pointermove', event => {
  if (!activePanelDrag || event.pointerId !== activePanelDrag.pointerId) return;
  movePanelDrag(activePanelDrag, event.clientX, event.clientY);
});
const endPanelDrag = event => {
  if (!activePanelDrag || event.pointerId !== activePanelDrag.pointerId) return;
  const { name } = activePanelDrag;
  const stereo = isStereoMode();
  const offset = getPanelOffsetMap(stereo)[name] || { x: 0, y: 0 };
  setPanelOffset(name, offset.x, offset.y, true, stereo);
  activePanelDrag = null;
  document.body.classList.remove('is-dragging-stereo-panel');
};
document.addEventListener('pointerup', endPanelDrag, true);
document.addEventListener('pointercancel', endPanelDrag, true);
document.addEventListener('dblclick', event => {
  const handle = event.target.closest('.stereo-panel-drag-handle');
  const name = handle?.dataset.stereoPanel;
  if (!name || name === 'dock') return;
  if (!isStereoMode() && (name === 'top-bar' || name === 'bottom-bar')) return;
  setPanelOffset(name, 0, 0, true, isStereoMode());
});

function attachStereoHudMirror(selector, name) {
  const sourceEl = document.querySelector(selector);
  if (!sourceEl) return () => {};

  const mirrorHost = document.createElement('div');
  mirrorHost.className = `stereo-hud-mirror stereo-hud-mirror--${name}`;
  mirrorHost.setAttribute('aria-hidden', 'true');
  mirrorHost.hidden = true;
  spatialRightStage.appendChild(mirrorHost);

  const interactiveSel = 'button, input, summary, [role="button"], .device-card, .guide-dot';
  let rafId = 0;
  const sourceIsVisible = () => !sourceEl.hidden && !sourceEl.classList.contains('hidden');
  const sync = () => {
    rafId = 0;
    const active = document.body.classList.contains('ar-stereo-mode') && sourceIsVisible();
    mirrorHost.hidden = !active;
    if (!active) {
      if (mirrorHost.firstChild) mirrorHost.replaceChildren();
      return;
    }

    const clone = sourceEl.cloneNode(true);
    clone.removeAttribute('id');
    if (name === 'dock') {
      // A drag location is stored in full-screen coordinates. It is invalid
      // once the HUD becomes two compact eye cells, so never copy it.
      clone.classList.remove('is-user-positioned', 'is-dragging', 'dock-left-side', 'dock-right-side', 'dock-top-side', 'dock-bottom-side');
      clone.style.removeProperty('--dock-x');
      clone.style.removeProperty('--dock-y');
    }
    clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    clone.querySelectorAll('label[for]').forEach(el => el.removeAttribute('for'));
    clone.querySelectorAll(interactiveSel).forEach((el, index) => { el.dataset.stereoMirrorIndex = String(index); });

    // cloneNode does not copy a canvas bitmap, so preserve the current
    // diagnostic waveform in the eye-paired inspection panel.
    const sourceCanvases = sourceEl.querySelectorAll('canvas');
    clone.querySelectorAll('canvas').forEach((canvas, index) => {
      const original = sourceCanvases[index];
      if (!original) return;
      const context = canvas.getContext('2d');
      context?.drawImage(original, 0, 0, canvas.width, canvas.height);
    });
    mirrorHost.replaceChildren(clone);
  };
  const scheduleSync = () => { if (!rafId) rafId = requestAnimationFrame(sync); };

  const originalControl = index => sourceEl.querySelectorAll(interactiveSel)[Number(index)];
  mirrorHost.addEventListener('click', event => {
    const target = event.target.closest('[data-stereo-mirror-index]');
    if (!target) return;
    const original = originalControl(target.dataset.stereoMirrorIndex);
    if (!original || original.disabled) return;
    event.preventDefault();
    original.click();
  });
  mirrorHost.addEventListener('input', event => {
    const target = event.target.closest('[data-stereo-mirror-index]');
    const original = target && originalControl(target.dataset.stereoMirrorIndex);
    if (!original || !('value' in original)) return;
    original.value = target.value;
    original.dispatchEvent(new Event('input', { bubbles: true }));
  });
  new MutationObserver(scheduleSync).observe(sourceEl, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
  });
  stereoHudMirrors.push(scheduleSync);
  return scheduleSync;
}

attachStereoHudMirror('.ar-top-bar', 'top-bar');
attachStereoHudMirror('.telemetry-rail', 'telemetry');
attachStereoHudMirror('.action-buttons', 'dock');
attachStereoHudMirror('.ar-bottom-bar', 'bottom-bar');
attachStereoHudMirror('#detail-tools', 'detail-tools');
attachStereoHudMirror('#cad-spec-panel', 'inspection');
attachStereoHudMirror('#ar-optics-panel', 'optics');

const stereoModalMirrors = [];
function attachStereoModalMirror(modalEl, contentSelector) {
  if (!modalEl) return () => {};
  const sourceEl = modalEl.querySelector(contentSelector);
  if (!sourceEl) return () => {};
  const mirrorHost = document.createElement('div');
  mirrorHost.className = 'stereo-modal-mirror';
  mirrorHost.setAttribute('aria-hidden', 'true');
  mirrorHost.hidden = true;
  modalEl.appendChild(mirrorHost);

  const interactiveSel = 'button, input, summary, .device-card, .guide-dot';
  let rafId = 0;
  const sync = () => {
    rafId = 0;
    const active = document.body.classList.contains('ar-stereo-mode') && !modalEl.hidden;
    mirrorHost.hidden = !active;
    if (!active) {
      if (mirrorHost.firstChild) mirrorHost.replaceChildren();
      return;
    }
    const clone = sourceEl.cloneNode(true);
    clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    clone.querySelectorAll(interactiveSel).forEach((el, idx) => { el.dataset.mirrorIdx = String(idx); });
    const srcInputs = sourceEl.querySelectorAll('input');
    const dstInputs = clone.querySelectorAll('input');
    srcInputs.forEach((inp, idx) => { if (dstInputs[idx]) dstInputs[idx].value = inp.value; });
    mirrorHost.replaceChildren(clone);
    const srcGrid = sourceEl.querySelector('.library-grid, .guide-body');
    const dstGrid = clone.querySelector('.library-grid, .guide-body');
    if (srcGrid && dstGrid) dstGrid.scrollTop = srcGrid.scrollTop;
  };
  const scheduleSync = () => { if (!rafId) rafId = requestAnimationFrame(sync); };

  mirrorHost.addEventListener('click', event => {
    const target = event.target.closest('[data-mirror-idx]');
    if (!target) return;
    const orig = sourceEl.querySelectorAll(interactiveSel)[Number(target.dataset.mirrorIdx)];
    if (!orig) return;
    if (orig.tagName === 'INPUT') orig.focus();
    else orig.click();
  });
  sourceEl.addEventListener('input', scheduleSync);
  sourceEl.addEventListener('scroll', () => {
    const srcGrid = sourceEl.querySelector('.library-grid, .guide-body');
    const dstGrid = mirrorHost.querySelector('.library-grid, .guide-body');
    if (srcGrid && dstGrid) dstGrid.scrollTop = srcGrid.scrollTop;
  }, true);
  new MutationObserver(scheduleSync).observe(modalEl, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(scheduleSync).observe(sourceEl, { childList: true, subtree: true, attributes: true, characterData: true });
  stereoModalMirrors.push(scheduleSync);
  return scheduleSync;
}

attachStereoModalMirror(document.getElementById('device-library'), '.library-panel');
attachStereoModalMirror(document.getElementById('guide-modal'), '.guide-card');

function setStereoReadoutsVisible(visible) {
  stereoReadoutsVisible = Boolean(visible);
  document.body.classList.toggle('stereo-readouts-visible', stereoReadoutsVisible);
  btnToggleStereoHud?.setAttribute('aria-pressed', String(stereoReadoutsVisible));
  btnToggleStereoHud?.classList.toggle('active', stereoReadoutsVisible);
  if (btnToggleStereoHud) {
    btnToggleStereoHud.textContent = stereoReadoutsVisible ? 'ⓘ HUD THÔNG SỐ: BẬT' : 'ⓘ HUD THÔNG SỐ: ẨN';
  }
}
btnToggleStereoHud?.addEventListener('click', () => {
  audioFeedback.click();
  setStereoReadoutsVisible(!stereoReadoutsVisible);
});

function setStereoMode(enabled) {
  stereoMode = Boolean(enabled);
  if (stereoMode && actionDock.classList.contains('is-user-positioned')) {
    // Full-screen dock coordinates can place the two-eye copies below the
    // optical window. Start stereo from a predictable, in-window position.
    resetDockPosition();
  }
  document.body.classList.toggle('ar-stereo-mode', stereoMode);
  if (stereoMode) document.body.classList.remove('palm-dock-visible');
  btnToggleStereo?.setAttribute('aria-pressed', String(stereoMode));
  btnToggleStereo?.classList.toggle('active', stereoMode);
  if (btnToggleStereo) {
    btnToggleStereo.textContent = stereoMode ? '👓 CHIA 2 MẮT: BẬT' : '👓 CHIA 2 MẮT';
  }
  if (!stereoMode) {
    const rect = container.getBoundingClientRect();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, Math.max(1, rect.width), Math.max(1, rect.height));
  }
  stereoHudMirrors.forEach(fn => fn());
  stereoModalMirrors.forEach(fn => fn());
  syncAutoPalmLauncher();
  palmMenu?.refresh();
}
btnToggleStereo?.addEventListener('click', () => {
  audioFeedback.click();
  setStereoMode(!stereoMode);
});

const opticsPanel = document.getElementById('ar-optics-panel');
const btnToggleOptics = document.getElementById('btn-toggle-optics');
const btnCloseOptics = document.getElementById('btn-close-optics');
const optK1 = document.getElementById('opt-k1');
const optKeystone = document.getElementById('opt-keystone');
const optOffset = document.getElementById('opt-offset');
const optZoom = document.getElementById('opt-zoom');
const optTop = document.getElementById('opt-top');

function applyOpticsUI() {
  if (optK1) optK1.value = String(opticsProfile.k1);
  if (optKeystone) optKeystone.value = String(opticsProfile.keystone);
  if (optOffset) optOffset.value = String(opticsProfile.centerOffset);
  if (optZoom) optZoom.value = String(opticsProfile.zoom);
  if (optTop) optTop.value = String(opticsProfile.topOffset);
  const vK1 = document.getElementById('val-optics-k1');
  const vKey = document.getElementById('val-optics-keystone');
  const vOff = document.getElementById('val-optics-offset');
  const vZoom = document.getElementById('val-optics-zoom');
  const vTop = document.getElementById('val-optics-top');
  if (vK1) vK1.textContent = Number(opticsProfile.k1).toFixed(2);
  if (vKey) vKey.textContent = Number(opticsProfile.keystone).toFixed(2);
  if (vOff) vOff.textContent = Number(opticsProfile.centerOffset).toFixed(2);
  if (vZoom) vZoom.textContent = Number(opticsProfile.zoom).toFixed(2);
  if (vTop) vTop.textContent = `${Math.round(opticsProfile.topOffset)}%`;

  stereoWarp.setParams(opticsProfile);
  const btnOptSwap = document.getElementById('btn-optics-swap');
  if (btnOptSwap) {
    btnOptSwap.setAttribute('aria-pressed', String(Boolean(opticsProfile.swapEyes)));
    btnOptSwap.classList.toggle('active', Boolean(opticsProfile.swapEyes));
  }
  document.documentElement.style.setProperty('--ar-top-offset', `${opticsProfile.topOffset}vh`);
  const eyeOffsetPct = Number(opticsProfile.centerOffset || 0) * 50;
  document.documentElement.style.setProperty('--ar-eye-left', `${25 - eyeOffsetPct}vw`);
  document.documentElement.style.setProperty('--ar-eye-right', `${75 + eyeOffsetPct}vw`);
  document.body.classList.toggle('has-top-offset', opticsProfile.topOffset > 0);
  handCanvas.width = window.innerWidth;
  handCanvas.height = Math.max(1, Math.round(window.innerHeight * (1 - opticsProfile.topOffset / 100)));
}
applyOpticsUI();

function setOpticsOpen(open) {
  if (!opticsPanel) return;
  if (open) {
    closeGuide();
    closeLibrary();
  }
  opticsPanel.hidden = !open;
  btnToggleOptics?.setAttribute('aria-pressed', String(open));
  btnToggleOptics?.classList.toggle('active', open);
}
opticsPanel?.querySelectorAll('[data-opt-step]').forEach(btn => {
  btn.addEventListener('click', () => {
    const [inputId, deltaStr] = (btn.dataset.optStep || '').split(':');
    const inp = inputId ? document.getElementById(inputId) : null;
    const delta = Number(deltaStr);
    if (!inp || !Number.isFinite(delta)) return;
    const min = Number(inp.min ?? -Infinity);
    const max = Number(inp.max ?? Infinity);
    const next = Math.max(min, Math.min(max, Number(inp.value) + delta));
    inp.value = String(Number(next.toFixed(3)));
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    audioFeedback.click();
  });
});
btnToggleOptics?.addEventListener('click', () => {
  audioFeedback.click();
  setOpticsOpen(opticsPanel?.hidden);
});
btnCloseOptics?.addEventListener('click', () => {
  audioFeedback.click();
  setOpticsOpen(false);
});
[
  [optK1, 'k1'],
  [optKeystone, 'keystone'],
  [optOffset, 'centerOffset'],
  [optZoom, 'zoom'],
  [optTop, 'topOffset'],
].forEach(([input, key]) => {
  input?.addEventListener('input', () => {
    opticsProfile[key] = Number(input.value);
    applyOpticsUI();
    saveOpticsProfile(opticsProfile);
  });
});
document.getElementById('btn-optics-grid')?.addEventListener('click', () => {
  audioFeedback.click();
  setCalGrid(Boolean(arCalGrid?.hidden));
});
document.getElementById('btn-optics-swap')?.addEventListener('click', () => {
  audioFeedback.click();
  opticsProfile.swapEyes = !opticsProfile.swapEyes;
  applyOpticsUI();
  saveOpticsProfile(opticsProfile);
});
document.getElementById('btn-optics-reset')?.addEventListener('click', () => {
  audioFeedback.click();
  Object.assign(opticsProfile, OPTICS_DEFAULTS);
  applyOpticsUI();
  saveOpticsProfile(opticsProfile);
});
const initUrlParams = new URLSearchParams(window.location.search);
setStereoReadoutsVisible(initUrlParams.get('hud') === '1');
if (initUrlParams.get('stereo') === '1') {
  setStereoMode(true);
}
// The calibration grid is part of the default AR reference frame.  Keep an
// explicit `grid=0` escape hatch for optical tuning, but enable it whenever
// the app is opened directly in either AR-glasses or stereo mode.
const arModeRequested = initUrlParams.get('stereo') === '1' || initUrlParams.get('glasses') === '1';
if (initUrlParams.get('grid') === '1' || (initUrlParams.get('grid') !== '0' && arModeRequested && opticsProfile.showGrid !== false)) {
  setCalGrid(true);
}

const btnToggleVoice = document.getElementById('btn-toggle-voice');
const voiceControls = createVoiceControls({
  onStatus: text => {
    labelGesture.textContent = text;
    labelGesture.title = text;
    if (/CHƯA CẤP QUYỀN|CHƯA HỖ TRỢ/.test(text)) {
      setTimeout(() => {
        if (labelGesture.textContent !== text) return;
        labelGesture.textContent = 'CỬ CHỈ: CHỜ BÀN TAY';
        labelGesture.title = labelGesture.textContent;
      }, 2800);
    }
  },
  onStateChange: isActive => {
    if (!btnToggleVoice) return;
    btnToggleVoice.setAttribute('aria-pressed', String(isActive));
    btnToggleVoice.classList.toggle('active', isActive);
    btnToggleVoice.textContent = isActive ? '🎙 GIỌNG NÓI: BẬT' : '🎙 GIỌNG NÓI';
  },
  onCommand: cmd => {
    audioFeedback.click();
    if (cmd === 'ar-glasses') btnToggleArGlasses?.click();
    else if (cmd === 'cal-grid') btnToggleCalGrid?.click();
    else if (cmd === 'stereo') btnToggleStereo?.click();
    else if (cmd === 'explode') document.getElementById('btn-toggle-explode')?.click();
    else if (cmd === 'xray') document.getElementById('btn-toggle-xray')?.click();
    else if (cmd === 'scan') document.getElementById('btn-replay-scan')?.click();
    else if (cmd === 'reset-parts') document.getElementById('btn-reset-parts')?.click();
    else if (cmd === 'reset-view') document.getElementById('btn-reset-view')?.click();
    else if (cmd === 'library') document.getElementById('btn-open-library')?.click();
    else if (cmd === 'close') {
      const lib = document.getElementById('device-library');
      if (lib && !lib.hidden) document.getElementById('btn-close-library')?.click();
      else document.getElementById('btn-close-panel')?.click();
    } else if (cmd.startsWith('part:')) {
      const partName = cmd.slice(5);
      document.querySelector(`.pill-btn[data-part="${partName}"]`)?.click();
    }
  },
});
btnToggleVoice?.addEventListener('click', () => voiceControls.toggle());

// Step-by-Step Interactive Walkthrough Modal
const guideModal = document.getElementById('guide-modal');
const btnOpenGuide = document.getElementById('btn-open-guide');
const btnCloseGuide = document.getElementById('btn-close-guide');
const btnGuideSkip = document.getElementById('btn-guide-skip');
const btnGuidePrev = document.getElementById('btn-guide-prev');
const btnGuideNext = document.getElementById('btn-guide-next');
const guideSteps = [
  {
    svg: `<svg viewBox="0 0 420 130" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="28" y="24" width="130" height="82" rx="12" fill="#1e293b" stroke="#60a5fa" stroke-width="2"/>
      <circle cx="93" cy="65" r="22" fill="#0f172a" stroke="#93c5fd" stroke-width="2.5"/>
      <circle cx="93" cy="65" r="9" fill="#3b82f6"/>
      <circle cx="138" cy="38" r="5" fill="#34d399"/>
      <path d="M174 65 H226" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 4"/>
      <polygon points="224,59 236,65 224,71" fill="#60a5fa"/>
      <rect x="248" y="22" width="144" height="86" rx="14" fill="#0b1220" stroke="#94a3b8" stroke-width="2"/>
      <path d="M268 78 L296 48 L330 48 L352 78 Z" fill="#64748b" stroke="#e2e8f0" stroke-width="1.8"/>
      <text x="320" y="96" text-anchor="middle" fill="#93c5fd" font-size="11" font-family="Segoe UI, sans-serif" font-weight="600">AR CAMERA + 3D</text>
    </svg>`,
    title: 'Bước 1: Bật Camera & Chọn góc nhìn',
    desc: 'Bấm nút AR CAMERA (lần đầu dùng chuột hoặc chạm màn hình để cấp quyền camera). Nếu chưa dùng tay, bạn vẫn có thể xoay, zoom mô hình thoải mái bằng chuột hoặc cảm ứng.',
    tip: 'Mẹo: Khi đeo kính Triton thực tế, hãy bật chế độ AR GLASSES trong mục Công cụ để chuyển nền đen trong suốt.',
  },
  {
    svg: `<svg viewBox="0 0 420 130" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(36,4)">
        <path d="M46 95 V64 C46 58 54 58 54 64 V46 C54 40 62 40 62 46 V60 C62 54 70 54 70 60 V64 C70 59 78 59 78 65 V88 C78 100 68 108 56 108 H44 C32 108 26 98 28 86 L34 62 C36 56 44 58 42 64 L39 78" fill="#1e293b" stroke="#93c5fd" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M54 44 V18 C54 12 63 12 63 18 V48" fill="#1e293b" stroke="#60a5fa" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="58.5" cy="14" r="6" fill="#60a5fa"/>
        <text x="58" y="120" text-anchor="middle" fill="#cbd5e1" font-size="11" font-family="Segoe UI, sans-serif">1. Trỏ ngón trỏ</text>
      </g>
      <path d="M155 58 H205" stroke="#64748b" stroke-width="2" stroke-dasharray="4 4"/>
      <polygon points="203,52 215,58 203,64" fill="#fbbf24"/>
      <g transform="translate(230,4)">
        <circle cx="56" cy="36" r="18" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 3"/>
        <path d="M36 86 C36 66 44 52 54 40" stroke="#93c5fd" stroke-width="3" stroke-linecap="round"/>
        <path d="M74 86 C76 62 68 48 57 38" stroke="#60a5fa" stroke-width="3" stroke-linecap="round"/>
        <path d="M42 84 H74 C80 84 82 96 72 104 H44 C34 104 34 88 42 84 Z" fill="#1e293b" stroke="#93c5fd" stroke-width="2"/>
        <circle cx="56" cy="36" r="6" fill="#fbbf24"/>
        <text x="58" y="120" text-anchor="middle" fill="#fde68a" font-size="11" font-family="Segoe UI, sans-serif" font-weight="600">2. Chụm cái + trỏ rồi thả</text>
      </g>
    </svg>`,
    title: 'Bước 2: Trỏ & Chụm ngón để Chọn (Point & Pinch)',
    desc: 'Đưa ngón trỏ trước camera để di chuyển con trỏ ảo. Chạm nhẹ đầu ngón cái + ngón trỏ rồi thả ra để bấm nút HUD hoặc mở thông số riêng của một khối linh kiện.',
    tip: 'Menu vòng tay chỉ hiện icon: ⊞ Bung · ◌ X-Ray · ▦ Thư viện · 🎯 Reset · ⚙ Công cụ. Tầng 2: ⌁ Scan · 🔭 Quang học · ⊞ Lưới · 🎙 Giọng nói · ✋ Hướng dẫn · 🧭 Neo AR.',
  },
  {
    layout: 'catalog',
    svg: `<svg viewBox="0 0 520 180" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="504" height="164" stroke="#1a5263" stroke-width="1"/>
      <line x1="258" y1="18" x2="258" y2="162" stroke="#1a5263" stroke-width="1"/>
      <g font-family="monospace" font-weight="700" font-size="15" fill="#e8fcff">
        <text x="28" y="38" fill="#00e6ff" font-size="21">⊞</text><text x="62" y="38">BUNG MÔ HÌNH</text>
        <text x="28" y="68" fill="#00e6ff" font-size="21">◌</text><text x="62" y="68">X-RAY</text>
        <text x="28" y="98" fill="#00e6ff" font-size="21">▦</text><text x="62" y="98">THƯ VIỆN</text>
        <text x="28" y="128" fill="#00e6ff" font-size="21">🎯</text><text x="62" y="128">RESET GÓC</text>
        <text x="28" y="158" fill="#00e6ff" font-size="21">⚙</text><text x="62" y="158">CÔNG CỤ</text>
        <text x="280" y="38" fill="#00e6ff" font-size="21">⌁</text><text x="314" y="38">AI SCAN</text>
        <text x="280" y="68" fill="#00e6ff" font-size="21">🔭</text><text x="314" y="68">QUANG HỌC</text>
        <text x="280" y="98" fill="#00e6ff" font-size="21">⊞</text><text x="314" y="98">LƯỚI CĂN</text>
        <text x="280" y="128" fill="#00e6ff" font-size="21">🎙</text><text x="314" y="128">GIỌNG NÓI</text>
        <text x="280" y="158" fill="#00e6ff" font-size="21">🧭</text><text x="314" y="158">NEO AR</text>
      </g>
    </svg>`,
    title: 'Bước 3: Danh mục menu vòng tay',
    desc: 'Menu vòng tay dùng icon-only để không che mô hình. Tầng đầu có Bung mô hình, X-Ray, Thư viện, Reset và Công cụ. Chọn ⚙ để mở tầng hai: AI Scan, Quang học, Lưới, Giọng nói, Hướng dẫn và Neo AR.',
    tip: 'Mẹo: Giữ ngón trỏ trên icon hoặc chụm cái + trỏ để chọn. Biểu tượng sáng xanh là tác vụ đang bật.',
  },
  {
    svg: `<svg viewBox="0 0 420 130" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="115" y="34" width="56" height="44" rx="8" fill="#64748b" stroke="#f8fafc" stroke-width="2"/>
      <circle cx="143" cy="56" r="7" fill="#fbbf24"/>
      <path d="M126 98 C126 78 134 66 141 58" stroke="#93c5fd" stroke-width="3" stroke-linecap="round"/>
      <path d="M160 98 C162 76 154 64 145 58" stroke="#60a5fa" stroke-width="3" stroke-linecap="round"/>
      <path d="M188 56 H266" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>
      <polygon points="262,48 278,56 262,64" fill="#34d399"/>
      <rect x="290" y="34" width="56" height="44" rx="8" fill="#94a3b8" stroke="#34d399" stroke-width="2.2" stroke-dasharray="5 3"/>
      <text x="225" y="114" text-anchor="middle" fill="#6ee7b7" font-size="11.5" font-family="Segoe UI, sans-serif" font-weight="600">CHỤM GIỮ NGÓN → KÉO DI CHUYỂN → THẢ ĐỂ ĐẶT</text>
    </svg>`,
    title: 'Bước 4: Cầm & Kéo linh kiện (Grab)',
    desc: 'Trỏ lên một khối trên mô hình 3D, chụm giữ hai ngón rồi di chuyển tay để nhấc khối đó ra quan sát. Thả ngón tay ra để đặt khối tại vị trí mới.',
    tip: 'Mẹo: Nếu muốn đưa tất cả khối về vị trí ban đầu, mở Công cụ → bấm ĐẶT LẠI LINH KIỆN.',
  },
  {
    svg: `<svg viewBox="0 0 420 130" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(22,8)">
        <path d="M36 90 V54 M46 88 V36 M56 88 V32 M66 88 V38 M76 88 V52" stroke="#60a5fa" stroke-width="4" stroke-linecap="round"/>
        <path d="M34 84 C34 72 78 72 78 84 V98 C78 106 34 106 34 98 Z" fill="#1e293b" stroke="#93c5fd" stroke-width="2"/>
        <path d="M18 52 C10 38 18 22 34 18" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="32,13 42,18 32,23" fill="#fbbf24"/>
        <path d="M94 52 C102 38 94 22 78 18" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>
        <text x="56" y="118" text-anchor="middle" fill="#cbd5e1" font-size="11" font-family="Segoe UI, sans-serif">Xòe 1 tay: Xoay · Nắm: Dừng</text>
      </g>
      <line x1="205" y1="18" x2="205" y2="112" stroke="#334155" stroke-width="1.5"/>
      <g transform="translate(220,8)">
        <path d="M26 84 V44 M34 84 V38 M42 84 V42 M22 76 H48 V98 H22 Z" fill="#1e293b" stroke="#60a5fa" stroke-width="2" stroke-linecap="round"/>
        <path d="M134 84 V44 M142 84 V38 M150 84 V42 M130 76 H156 V98 H130 Z" fill="#1e293b" stroke="#60a5fa" stroke-width="2" stroke-linecap="round"/>
        <path d="M62 66 H118" stroke="#34d399" stroke-width="2.5"/>
        <polygon points="64,60 54,66 64,72" fill="#34d399"/>
        <polygon points="116,60 126,66 116,72" fill="#34d399"/>
        <text x="90" y="118" text-anchor="middle" fill="#6ee7b7" font-size="11" font-family="Segoe UI, sans-serif">2 tay tách/khép: Zoom ±</text>
      </g>
    </svg>`,
    title: 'Bước 5: Xoay & Phóng to bằng bàn tay',
    desc: 'Xòe 1 bàn tay vẫy trái/phải/lên/xuống để xoay cả mô hình 3D; nắm tay lại để phanh dừng ngay lập tức. Đưa 2 bàn tay ra xa nhau để phóng to, kéo lại gần để thu nhỏ.',
    tip: 'Mẹo: Bạn không cần trỏ trúng mô hình khi xòe tay xoay.',
  },
  {
    svg: `<svg viewBox="0 0 420 130" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="28" y="26" width="84" height="64" rx="10" fill="#475569" stroke="#f8fafc" stroke-width="2"/>
      <line x1="112" y1="58" x2="176" y2="58" stroke="#fbbf24" stroke-width="2" stroke-dasharray="5 4"/>
      <rect x="176" y="22" width="110" height="74" rx="10" fill="#1e293b" stroke="#60a5fa" stroke-width="2"/>
      <path d="M188 64 Q202 44 216 64 T244 64 T274 64" stroke="#f43f5e" stroke-width="2.2" fill="none"/>
      <text x="231" y="40" text-anchor="middle" fill="#f8fafc" font-size="10" font-family="Segoe UI, sans-serif" font-weight="700">CHỈ HIỆN 1 KHỐI</text>
      <g transform="translate(316,24)">
        <rect x="18" y="10" width="20" height="34" rx="10" fill="#1e293b" stroke="#34d399" stroke-width="2"/>
        <path d="M10 34 C10 48 46 48 46 34 M28 48 V60 M18 60 H38" stroke="#34d399" stroke-width="2" stroke-linecap="round"/>
        <path d="M4 24 C0 28 0 36 4 40 M52 24 C56 28 56 36 52 40" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/>
        <text x="28" y="82" text-anchor="middle" fill="#6ee7b7" font-size="10.5" font-family="Segoe UI, sans-serif" font-weight="600">GIỌNG NÓI</text>
      </g>
    </svg>`,
    title: 'Bước 6: Xem riêng từng khối & Điều khiển giọng nói',
    desc: 'Khi bấm vào một khối, hệ thống sẽ cô lập chỉ hiện khối đó cùng thông số CAD và biểu đồ chẩn đoán. Ngoài ra bạn có thể dùng EXPLODE VIEW, X-RAY hoặc bật GIỌNG NÓI để ra lệnh rảnh tay.',
    tip: 'Ví dụ lệnh giọng nói: "Explode", "X-Ray", "Kính AR", "Lưới căn", "Khớp 1", "Đóng".',
  },
];
let guideIndex = 0;

function renderGuideStep() {
  const step = guideSteps[guideIndex];
  const guideBody = document.querySelector('.guide-body');
  guideBody?.classList.toggle('guide-catalog-layout', step.layout === 'catalog');
  document.getElementById('guide-step-badge').textContent = `BƯỚC ${guideIndex + 1} / ${guideSteps.length}`;
  document.getElementById('guide-step-visual').innerHTML = step.svg;
  document.getElementById('guide-step-title').textContent = step.title;
  document.getElementById('guide-step-desc').textContent = step.desc;
  document.getElementById('guide-step-tip').textContent = step.tip;
  btnGuidePrev.disabled = guideIndex === 0;
  btnGuideNext.textContent = guideIndex === guideSteps.length - 1 ? 'Hoàn tất ✓' : 'Tiếp tục →';

  const dots = document.getElementById('guide-dots');
  dots.replaceChildren();
  guideSteps.forEach((_, idx) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `guide-dot${idx === guideIndex ? ' active' : ''}`;
    dot.setAttribute('aria-label', `Đi tới bước ${idx + 1}`);
    dot.addEventListener('click', () => {
      audioFeedback.hover();
      guideIndex = idx;
      renderGuideStep();
    });
    dots.appendChild(dot);
  });
}

function openGuide(startAt = 0) {
  if (!guideModal) return;
  closeLibrary();
  if (opticsPanel && !opticsPanel.hidden) setOpticsOpen(false);
  const tools = document.querySelector('details.hud-tools');
  if (tools) tools.open = false;
  guideIndex = Math.max(0, Math.min(guideSteps.length - 1, startAt));
  renderGuideStep();
  guideModal.hidden = false;
  btnGuideNext?.focus({ preventScroll: true });
}

function closeGuide() {
  if (!guideModal || guideModal.hidden) return;
  guideModal.hidden = true;
}

btnOpenGuide?.addEventListener('click', () => {
  audioFeedback.click();
  openGuide(0);
});
btnCloseGuide?.addEventListener('click', () => { audioFeedback.click(); closeGuide(); });
btnGuideSkip?.addEventListener('click', () => { audioFeedback.click(); closeGuide(); });
document.querySelector('[data-close-guide]')?.addEventListener('click', closeGuide);
btnGuidePrev?.addEventListener('click', () => {
  if (guideIndex > 0) {
    audioFeedback.click();
    guideIndex -= 1;
    renderGuideStep();
  }
});
btnGuideNext?.addEventListener('click', () => {
  audioFeedback.click();
  if (guideIndex < guideSteps.length - 1) {
    guideIndex += 1;
    renderGuideStep();
  } else {
    closeGuide();
  }
});

function clearHoverHighlight() { picker.clear(); }

const partGrab = createPartGrab({
  camera, controls, canvas: renderer.domElement, picker,
  mapPointer: mapStereoPointer,
  canBegin: () => !scan.running && !view.animating &&
    !robotMeshes.some(mesh => gsap.isTweening(mesh.position)),
  beforeBegin: () => view.freezeOrbit(),
  onChange: (mesh, moved) => {
    spatialCursor.classList.toggle('grabbing', Boolean(mesh && moved));
    if (mesh) cursorLabel.textContent = `${moved ? 'ĐANG CẦM' : 'GIỮ ĐỂ CẦM'}: ${mesh.userData.metadata?.name_vi || mesh.name}`;
  },
});

const objectRotation = createObjectRotation({
  camera, canvas: renderer.domElement,
  subject: () => selectedPartMesh || (robotMeshes.length ? robotGroup : null),
  canRotate: () => !scan.running && !view.animating && !partGrab.mesh && !pointerDown &&
    !robotMeshes.some(mesh => gsap.isTweening(mesh.position)),
  beforeRotate: () => view.freezeOrbit(),
});

const projectHandLandmark = landmark => {
  const topOffsetPx = handCanvas ? handCanvas.getBoundingClientRect().top : 0;
  const isStereo = document.body.classList.contains('ar-stereo-mode');
  const isGlassesPov = document.body.classList.contains('ar-glasses-mode');
  if (handTracker) {
    const point = handTracker.projectLandmark(landmark);
    return {
      x: (isStereo || isGlassesPov) ? point.x : window.innerWidth - point.x,
      y: point.y + topOffsetPx,
    };
  }
  const px = isGlassesPov ? landmark.x * window.innerWidth : (1 - landmark.x) * window.innerWidth;
  return { x: px, y: landmark.y * window.innerHeight + topOffsetPx };
};

palmMenu = createPalmRadialMenu({
  project: projectHandLandmark,
  getBounds: getDockBounds,
  getState: () => ({
    inspecting: Boolean(selectedPartMesh),
    exploded: Boolean(explodedView?.isExploded),
    xray: Boolean(xrayEffect?.enabled),
    canXRay: Boolean(xrayEffect && !scan.running),
    canScan: Boolean(robotMeshes.length && !scan.running),
    grid: Boolean(arCalGrid && !arCalGrid.hidden),
    voice: btnToggleVoice?.getAttribute('aria-pressed') === 'true',
    markerHeading: Boolean(markerHeading?.enabled),
    dockVisible: document.body.classList.contains('palm-dock-visible'),
  }),
  onAction: action => {
    showActionFeedback(action.toUpperCase(), 'ĐÃ NHẬN TỪ MENU LÒNG BÀN TAY');
    if (action === 'explode') btnToggleExplode?.click();
    else if (action === 'xray') btnToggleXRay?.click();
    else if (action === 'library') openLibrary();
    else if (action === 'reset') document.getElementById('btn-reset-view')?.click();
    else if (action === 'marker-heading') document.getElementById('btn-marker-heading')?.click();
    else if (action === 'scan') document.getElementById('btn-replay-scan')?.click();
    else if (action === 'optics') setOpticsOpen(Boolean(opticsPanel?.hidden));
    else if (action === 'grid') setCalGrid(Boolean(arCalGrid?.hidden));
    else if (action === 'voice') voiceControls.toggle();
    else if (action === 'guide') openGuide(0);
    else if (action === 'zoom-in') document.getElementById('btn-zoom-in')?.click();
    else if (action === 'zoom-out') document.getElementById('btn-zoom-out')?.click();
    else if (action === 'detail-fit') document.getElementById('btn-detail-fit')?.click();
    else if (action === 'close-spec') clearSelection();
    else if (action === 'dock-toggle') {
      setClassicDockVisible(!document.body.classList.contains('palm-dock-visible'));
    }
  },
  onHoverAudio: () => audioFeedback.hover(),
  onClickAudio: () => audioFeedback.click(),
  onStatus: text => {
    labelGesture.textContent = text;
    labelGesture.title = text;
  },
});
palmMenu.setEnabled(palmLauncherMode);

const autoImuAnchor = initUrlParams.get('imu') === '1';
let imuAutoTried = false;
let lastImuUiAt = 0;
const imuStatusLabel = document.getElementById('val-imu-status');
const markerButton = document.getElementById('btn-marker-heading');
const markerStatusEl = document.getElementById('marker-heading-status');

function syncMarkerButtonUI() {
  if (!markerButton) return;
  const active = Boolean(markerHeading?.enabled);
  markerButton.setAttribute('aria-pressed', String(active));
  markerButton.classList.toggle('active', active);
  markerButton.textContent = active ? '🧭 NEO AR: BẬT' : '🧭 NEO AR: TẮT';
  palmMenu?.refresh();
}

const markerHeading = createMarkerHeading({
  video: videoElement,
  camera,
  controls,
  onStatus: text => {
    if (markerStatusEl) markerStatusEl.textContent = text;
    labelGesture.textContent = text;
    labelGesture.title = text;
  },
  onModeChange: () => syncMarkerButtonUI(),
  onImuTelemetry: state => {
    const now = performance.now();
    if (autoImuAnchor && !imuAutoTried && robotMeshes.length && state.connected && !markerHeading.enabled) {
      imuAutoTried = true;
      markerHeading.setEnabled(true);
      syncMarkerButtonUI();
    }
    if (imuStatusLabel && now - lastImuUiAt > 180) {
      lastImuUiAt = now;
      if (!state.connected) {
        imuStatusLabel.textContent = state.available ? 'MẤT TÍN HIỆU I2C' : 'CHƯA CÓ MPU-6050';
      } else {
        const [p, y, r] = state.euler_deg || [0, 0, 0];
        imuStatusLabel.textContent = `${Math.round(state.hz || 0)}Hz · P:${p}° Y:${y}° R:${r}°`;
      }
    }
  },
});

markerButton?.addEventListener('click', () => {
  view.stop();
  handControls.reset();
  recenterGesture.cancel();
  markerHeading.setEnabled(!markerHeading.enabled);
  syncMarkerButtonUI();
  if (markerHeading.enabled && !markerHeading.imuFresh && !isCameraRunning && !btnToggleCam.disabled) {
    btnToggleCam.click();
  }
});

let nodCalTimer = null;
document.getElementById('btn-imu-level')?.addEventListener('click', async () => {
  audioFeedback.click();
  const res = await markerHeading.calibrate('level');
  if (markerStatusEl) markerStatusEl.textContent = res.message || '';
  labelGesture.textContent = res.message || 'Đã cân bằng ngang MPU';
});
document.getElementById('btn-imu-nod')?.addEventListener('click', async () => {
  audioFeedback.click();
  if (nodCalTimer) { clearTimeout(nodCalTimer); nodCalTimer = null; }
  const btn = document.getElementById('btn-imu-nod');
  const res = await markerHeading.calibrate('nod_start');
  labelGesture.textContent = res.message || 'Hãy ngước đầu LÊN nhẹ (~15°)...';
  if (res.status !== 'success') return;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ NGƯỚC LÊN…'; }
  nodCalTimer = setTimeout(async () => {
    nodCalTimer = null;
    const done = await markerHeading.calibrate('nod_commit');
    if (btn) { btn.disabled = false; btn.textContent = '↕ CÂN GẬT LÊN'; }
    if (markerStatusEl) markerStatusEl.textContent = done.message || '';
    labelGesture.textContent = done.message || '';
  }, 1600);
});
document.getElementById('btn-imu-yaw90')?.addEventListener('click', async () => {
  audioFeedback.click();
  const res = await markerHeading.calibrate('yaw_step', { deg: 90 });
  labelGesture.textContent = res.message || 'Đã xoay trục MPU 90°';
});
document.getElementById('btn-imu-bias')?.addEventListener('click', async () => {
  audioFeedback.click();
  const res = await markerHeading.calibrate('bias');
  labelGesture.textContent = res.message || 'Đã đặt lại bias gyro';
});
function recenterFront(){
  // A missing sensor/marker cannot define a new physical origin when anchor mode is active.
  if(markerHeading.enabled&&!markerHeading.fresh)return false;
  view.stop();handControls.reset();palmMenu.close();
  actionDock.querySelector('details.hud-tools')?.removeAttribute('open');
  if (opticsPanel && !opticsPanel.hidden) setOpticsOpen(false);
  if (libraryDialog && !libraryDialog.hidden) closeLibrary();
  if (guideModal && !guideModal.hidden) closeGuide();
  if (selectedPartMesh) clearSelection();
  objectRotation.restore(robotGroup);
  resetSpatialPanelPositions();
  resetDockPosition();
  camera.position.copy(defaultCameraPosition);controls.target.copy(defaultCameraTarget);
  camera.up.set(0,1,0);camera.lookAt(controls.target);camera.updateMatrixWorld();
  markerHeading.recenter();
  updateSpatialWorkspace();
  audioFeedback.click();return true;
}
const recenterBadge=createRecenterBadge(()=>{
  const m=handTracker?.getStereoMetrics();const b=getDockBounds();
  return {stereo:!!m?.isStereo,delta:m?.stereoDeltaX||0,top:b.top,bottom:b.bottom,width:innerWidth};
});
const recenterGesture=createHandRecenter({project:projectHandLandmark,
  isGlasses:()=>document.body.classList.contains('ar-glasses-mode'),
  render:recenterBadge,onReset:()=>{
    const ok=recenterFront();
    labelGesture.textContent=ok?'ĐÃ ĐẶT HƯỚNG TRƯỚC MẶT':'ĐƯA MARKER VÀO CAMERA ĐỂ ĐẶT GỐC';
    return ok;
  }});

const handControls = createHandControls({
  project: projectHandLandmark,
  palmMenu,
  point: (point, pinching) => {
    const now = performance.now();
    if (partGrab.mesh) handUI.clear();
    const uiHit = partGrab.mesh ? null : handUI.hover(point, now);
    const cursorPos = uiHit?.snapPoint
      ? { x: point.x + (uiHit.snapPoint.x - point.x) * 0.55, y: point.y + (uiHit.snapPoint.y - point.y) * 0.55 }
      : point;
    if (uiHit?.blocked) {
      partDwellMesh = null;
      partDwellStart = 0;
      partDwellTriggered = false;
      picker.clear();
      const dwellVal = uiHit?.dwellProgress || 0;
      const lbl = uiHit.element
        ? `${uiHit.enabled ? 'GIỮ/CHẠM' : 'KHÓA'}: ${uiHit.label}`
        : 'TRỎ VÀO NÚT ĐỂ CLICK';
      updateSpatialCursors({
        visible: true,
        x: cursorPos.x,
        y: cursorPos.y,
        pinching,
        overUi: Boolean(uiHit?.element),
        dwell: dwellVal,
        label: lbl,
      });
      return uiHit;
    }

    picker.move(point.x, point.y);
    const hit = picker.update();
    let partDwell = 0;
    if (hit && !partGrab.mesh && !pinching && hit !== selectedPartMesh) {
      if (partDwellMesh !== hit) {
        partDwellMesh = hit;
        partDwellStart = now;
        partDwellTriggered = false;
      } else if (!partDwellTriggered && partDwellStart > 0) {
        partDwell = Math.min(1, Math.max(0, (now - partDwellStart) / PART_DWELL_MS));
        if (partDwell >= 1) {
          partDwellTriggered = true;
          audioFeedback.click();
          selectPart(hit);
        }
      }
    } else {
      partDwellMesh = null;
      partDwellStart = 0;
      partDwellTriggered = false;
    }

    const lbl = partGrab.mesh
      ? `${partGrab.moved ? 'ĐANG CẦM' : 'GIỮ CẦM'}: ${partGrab.mesh.userData.metadata?.name_vi || partGrab.mesh.name}`
      : hit
        ? `LOCK: ${hit.userData.metadata?.name_vi || hit.name}${partDwell > 0.05 ? ` · ${Math.round(partDwell * 100)}%` : ' · GIỮ/NHÉO XEM'}`
        : 'TRỎ LINH KIỆN · GIỮ HOẶC NHÉO ĐỂ XEM';

    updateSpatialCursors({
      visible: true,
      x: cursorPos.x,
      y: cursorPos.y,
      pinching,
      targeting: Boolean(hit) && !partGrab.mesh,
      grabbing: Boolean(partGrab.mesh && partGrab.moved),
      dwell: partDwell,
      label: lbl,
    });
    if (stereoMode) {
      labelGesture.textContent = lbl;
      labelGesture.title = lbl;
    }
  },
  grab: partGrab,
  ui: handUI,
  rotation: objectRotation,
  inspect: mesh => selectPart(mesh),
  // In AR Anchor mode, head IMU steers the camera while hand SWIPE rotates the
  // anchored robot in place and two-hand pinch changes inspection distance.
  rotate: (dx, dy) => {
    if (markerHeading.enabled) {
      if (!view.animating && !scan.running && !partGrab.mesh && !robotMeshes.some(mesh => gsap.isTweening(mesh.position))) {
        objectRotation.swipe(dx, dy);
      }
      return;
    }
    if (!view.animating && !scan.running && !robotMeshes.some(mesh => gsap.isTweening(mesh.position))) view.rotateByPixels(dx, dy);
  },
  zoom: factor => {
    if (view.animating) return;
    if (markerHeading.enabled) {
      const offset = camera.position.clone().sub(controls.target);
      const len = offset.length();
      if (len > 1e-6) {
        const dist = THREE.MathUtils.clamp(len * factor, controls.minDistance, controls.maxDistance);
        camera.position.copy(controls.target).add(offset.setLength(dist));
        camera.updateMatrixWorld();
      }
      return;
    }
    view.zoomBy(factor);
  },
  status: text => { labelGesture.textContent = text; labelGesture.title = text; },
  clear: () => {
    handUI.clear();
    partDwellMesh = null;
    partDwellStart = 0;
    partDwellTriggered = false;
    picker.clear();
    updateSpatialCursors({ visible: false });
  },
});

function onHandTrackingResults(results, now) {
  // UI remains usable while the model loads, scans, restores or explodes.
  if (pointerDown) {
    recenterGesture.cancel();
    handControls.reset();
    return;
  }
  if (palmLauncherMode && recenterGesture.update(results, now,
    palmMenu.isOpen() || Boolean(partGrab.mesh) || scan.running || view.animating)) {
    handControls.reset({ preservePalmMenu: true });
    return;
  }
  if(!palmLauncherMode)recenterGesture.cancel();
  handControls.update(results, now);
}
window.addEventListener('blur', () => {handControls.reset();recenterGesture.cancel();});
window.addEventListener('pointerdown', () => handControls.reset(), { capture: true });
window.addEventListener('pointerup', () => {
  // The click handler runs before this deferred cleanup.
  setTimeout(() => { pointerDown = null; }, 0);
});

// ========================================================
// 6. MAIN ANIMATION LOOP
// ========================================================
const _monoProjVec = new THREE.Vector3();
function updateSpatialWorkspace() {
  const active = Boolean(markerHeading?.enabled && robotMeshes.length);
  document.body.classList.toggle('ar-spatial-anchored', active);
  if (!active) {
    document.body.classList.remove('ar-spatial-away');
    const rootStyle = document.documentElement.style;
    rootStyle.removeProperty('--ar-eye-shift-l-x');
    rootStyle.removeProperty('--ar-eye-shift-l-y');
    rootStyle.removeProperty('--ar-eye-shift-r-x');
    rootStyle.removeProperty('--ar-eye-shift-r-y');
    rootStyle.removeProperty('--ar-space-opacity');
    return;
  }

  const rect = container.getBoundingClientRect();
  const anchor = markerHeading.anchorTarget;
  let lx = 0, ly = 0, rx = 0, ry = 0, cosAngle = 1;
  if (stereoMode) {
    const proj = stereoWarp.projectWorldPoint(anchor, rect.width, rect.height);
    lx = proj.left.dx; ly = proj.left.dy;
    rx = proj.right.dx; ry = proj.right.dy;
    cosAngle = proj.cosAngle;
  } else {
    camera.updateMatrixWorld();
    _monoProjVec.copy(anchor).applyMatrix4(camera.matrixWorldInverse);
    const len = _monoProjVec.length();
    cosAngle = len > 1e-6 ? (-_monoProjVec.z / len) : 1;
    const denom = Math.max(0.25, -_monoProjVec.z);
    const tanHalfY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanHalfX = tanHalfY * (camera.aspect || 1);
    const wx = (_monoProjVec.x / denom) / Math.max(1e-4, tanHalfX);
    const wy = (_monoProjVec.y / denom) / Math.max(1e-4, tanHalfY);
    lx = rx = (rect.width / 2) * wx;
    ly = ry = -(rect.height / 2) * wy;
  }

  // Smoothly fade spatial panels once the user turns > ~52° away from the anchored station.
  const opacity = THREE.MathUtils.clamp((cosAngle - 0.28) / 0.34, 0, 1);
  const away = opacity < 0.03;
  document.body.classList.toggle('ar-spatial-away', away);
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--ar-eye-shift-l-x', `${lx.toFixed(1)}px`);
  rootStyle.setProperty('--ar-eye-shift-l-y', `${ly.toFixed(1)}px`);
  rootStyle.setProperty('--ar-eye-shift-r-x', `${rx.toFixed(1)}px`);
  rootStyle.setProperty('--ar-eye-shift-r-y', `${ry.toFixed(1)}px`);
  rootStyle.setProperty('--ar-space-opacity', opacity.toFixed(3));
}

let lastRenderTime = null;
let lastTelemetryUpdate = 0;
function animate(time = performance.now()) {
  requestAnimationFrame(animate);

  const frameDelta = lastRenderTime === null ? 0 : time - lastRenderTime;
  handControls.tick(frameDelta / 1000);
  lastRenderTime = time;

  if (!partGrab.mesh && !markerHeading.enabled) controls.update();
  markerHeading.update(time);
  updateSpatialWorkspace();
  if(!isCameraRunning)recenterGesture.cancel();
  picker.update();

  // Slowly rotate holographic floor ring for visual life
  floorRing.rotation.z += 0.004;
  floorRing2.rotation.z -= 0.002;

  // Update AR leader lines and labels
  updateSpatialHUD(time);
  updateGridReticleAvoidance(time);
  drawVibrationScope(time);
  if (time - lastTelemetryUpdate > 400) {
    document.getElementById('telemetry-fps').textContent = String(Math.min(60, Math.max(1, Math.round(1000 / Math.max(1, frameDelta)))));
    document.getElementById('telemetry-mqtt').textContent = `${18 + Math.round((Math.sin(time / 1150) + 1) * 8)} ms`;
    const point = selectedPartMesh ? selectedPartMesh.getWorldPosition(_telemetryPoint) : robotGroup.position;
    document.getElementById('telemetry-position').textContent = `${point.x.toFixed(2)} / ${point.y.toFixed(2)} / ${point.z.toFixed(2)}`;
    lastTelemetryUpdate = time;
  }

  if (stereoMode) {
    const rect = container.getBoundingClientRect();
    stereoWarp.render(rect.width, rect.height, camera.position.distanceTo(controls.target));
  } else {
    renderer.render(scene, camera);
  }
}

// Resize the actual 3D viewport: in detail mode the panel gets its own space.
let lastViewport = '';
const viewportObserver = new ResizeObserver(() => {
  const rect = container.getBoundingClientRect();
  const key = `${rect.width}:${rect.height}`;
  if (lastViewport === key) return;
  lastViewport = key;
  if (partGrab.mesh) handControls.reset();
  resizeViewport();
  if (robotMeshes.length) {
    const nextFitScale = Math.max(1, 1 / camera.aspect);
    const ratio = nextFitScale / cameraFitScale;
    camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target);
    defaultCameraPosition.sub(defaultCameraTarget).multiplyScalar(ratio).add(defaultCameraTarget);
    controls.maxDistance = Math.max(5, defaultCameraPosition.distanceTo(defaultCameraTarget) * 2);
    cameraFitScale = nextFitScale;
  }
});
viewportObserver.observe(container);
window.addEventListener('resize', () => {
  handCanvas.width = window.innerWidth;
  handCanvas.height = Math.max(1, Math.round(window.innerHeight * (1 - opticsProfile.topOffset / 100)));
  handControls.reset();
});

const hudResizeObserver = new ResizeObserver(() => {
  const header = document.querySelector('.ar-top-bar').getBoundingClientRect();
  const footer = document.querySelector('.ar-bottom-bar').getBoundingClientRect();
  document.documentElement.style.setProperty('--hud-bottom', `${header.bottom + 14}px`);
  document.documentElement.style.setProperty('--footer-space', `${window.innerHeight - footer.top + 12}px`);
});
hudResizeObserver.observe(document.querySelector('.ar-top-bar'));
hudResizeObserver.observe(document.querySelector('.ar-bottom-bar'));

// Start App: the selected library manifest owns all CAD files and metadata.
async function refreshNetworkStatus() {
  const pill = document.getElementById('pill-wifi');
  const dot = document.getElementById('wifi-dot');
  const label = document.getElementById('label-wifi');
  const tel = document.getElementById('telemetry-wifi');
  if (!pill || !dot || !label) return;

  const applyState = (state, pillText, telText, titleText) => {
    pill.classList.remove('is-online', 'is-lan', 'is-offline');
    pill.classList.add(state);
    dot.classList.remove('on', 'warn', 'off');
    dot.classList.add(state === 'is-online' ? 'on' : state === 'is-lan' ? 'warn' : 'off');
    label.textContent = pillText;
    if (titleText) pill.title = titleText;
    if (tel) {
      tel.classList.remove('is-online', 'is-lan', 'is-offline');
      tel.classList.add(state);
      tel.textContent = telText;
    }
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch('/api/network/status', { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const ssid = data.ssid ? String(data.ssid).trim() : '';
    const dbm = typeof data.signal_dbm === 'number' ? ` ${data.signal_dbm}dBm` : '';
    const ip = data.ip || '';
    if (data.internet) {
      applyState(
        'is-online',
        ssid ? `WIFI: ONL · ${ssid}` : 'WIFI: ONLINE',
        ssid ? `ONL · ${ssid}` : 'ONLINE',
        `Online (${ssid || 'NET'} · ${ip}${dbm})`
      );
    } else if (data.wifi_connected) {
      applyState(
        'is-lan',
        ssid ? `WIFI: LAN · ${ssid}` : 'WIFI: LAN ONLY',
        ssid ? `LAN · ${ssid}` : 'LAN ONLY',
        `Chỉ có Wi-Fi nội bộ (${ssid || 'LAN'} · ${ip}${dbm})`
      );
    } else {
      applyState('is-offline', 'WIFI: OFFLINE', 'OFFLINE', 'Mất kết nối Wi-Fi');
    }
  } catch {
    if (navigator.onLine) {
      applyState('is-lan', 'WIFI: LOCAL', 'LOCAL', 'Đang chạy trên máy cục bộ');
    } else {
      applyState('is-offline', 'WIFI: OFFLINE', 'OFFLINE', 'Không có kết nối mạng');
    }
  }
}

refreshNetworkStatus();
setInterval(refreshNetworkStatus, 5000);
window.addEventListener('online', refreshNetworkStatus);
window.addEventListener('offline', refreshNetworkStatus);

loadLibrary().catch(error => {
  console.error('Không thể nạp thư viện thiết bị:', error);
  loadStatus.dataset.state = 'error';
  loadStatus.textContent = `Không thể nạp thư viện: ${error.message}`;
});
animate();

function setHandTrackingPaused(paused) {
  handTracker?.setPaused?.(paused);
}

export { robotMeshes as modelParts, camera, renderer, controls, robotGroup, picker, explodedView, toggleExplodedView, scan, view, handControls, onHandTrackingResults, selectedPartMesh, partGrab, objectRotation, xrayEffect, loadDevice, libraryDevices, activeDevice, palmMenu, setHandTrackingPaused, showActionFeedback };
export {recenterGesture, markerHeading, recenterFront};

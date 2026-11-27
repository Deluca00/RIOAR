import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uK1;
  uniform float uK2;
  uniform float uKeystone;
  uniform float uZoom;
  uniform float uCenterOffsetX;
  uniform float uShowGrid;
  varying vec2 vUv;

  void main() {
    // Normalized Brown-Conrady coordinates in [-1, 1] per eye so r=1 at edges.
    vec2 center = vec2(0.5 + uCenterOffsetX, 0.5);
    vec2 d = (vUv - center) * 2.0 * uZoom;
    // Compensate 45-degree overhead Triton combiner trapezoidal tilt.
    d.x *= 1.0 + uKeystone * d.y;
    float r2 = dot(d, d);
    float factor = 1.0 + uK1 * r2 + uK2 * r2 * r2;
    vec2 warped = d * factor * 0.5 + vec2(0.5);

    if (warped.x < 0.0 || warped.x > 1.0 || warped.y < 0.0 || warped.y > 1.0) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }

    vec4 col = texture2D(tDiffuse, warped);

    if (uShowGrid > 0.5) {
      float gx = abs(fract(warped.x * 10.0) - 0.5);
      float gy = abs(fract(warped.y * 8.0) - 0.5);
      float gridLine = max(1.0 - smoothstep(0.0, 0.035, gx), 1.0 - smoothstep(0.0, 0.035, gy));
      float edgeDist = min(min(warped.x, 1.0 - warped.x), min(warped.y, 1.0 - warped.y));
      float borderLine = 1.0 - smoothstep(0.0, 0.012, edgeDist);
      vec2 cp = warped - vec2(0.5);
      float crossLine = max(
        (1.0 - smoothstep(0.0, 0.006, abs(cp.x))) * step(abs(cp.y), 0.06),
        (1.0 - smoothstep(0.0, 0.006, abs(cp.y))) * step(abs(cp.x), 0.06)
      );
      float ring = 1.0 - smoothstep(0.0, 0.006, abs(length(cp) - 0.08));
      float mask = max(max(gridLine * 0.35, borderLine * 0.9), max(crossLine, ring));
      vec3 guideColor = max(crossLine, ring) > 0.2 ? vec3(1.0, 0.85, 0.2) : vec3(0.0, 0.94, 1.0);
      col.rgb = mix(col.rgb, guideColor, mask);
      col.a = max(col.a, mask * 0.9);
    }

    gl_FragColor = col;
  }
`;

/**
 * Renders side-by-side stereo eyes through a radial optical warp shader
 * to compensate for curved Triton / HRBOX2 free-space combiner optics.
 */
export function createStereoWarp(renderer, scene, camera, initial = {}) {
  const stereoCamera = new THREE.StereoCamera();
  stereoCamera.eyeSep = initial.eyeSep ?? 0.064;

  const params = {
    k1: initial.k1 ?? 0.45,
    k2: initial.k2 ?? 0.18,
    keystone: initial.keystone ?? -0.10,
    zoom: initial.zoom ?? 2.55,
    eyeSep: initial.eyeSep ?? 0.064,
    centerOffset: initial.centerOffset ?? -0.08,
    swapEyes: initial.swapEyes ?? false,
    showGrid: initial.showGrid ?? false,
  };

  let rtL = null;
  let rtR = null;
  let rtW = 0;
  let rtH = 0;

  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadMaterial = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uK1: { value: params.k1 },
      uK2: { value: params.k2 },
      uKeystone: { value: params.keystone },
      uZoom: { value: params.zoom },
      uCenterOffsetX: { value: 0 },
      uShowGrid: { value: params.showGrid ? 1 : 0 },
    },
  });
  const quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMaterial);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  function ensureTargets(w, h) {
    const dpr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    // Supersample stereo render targets to match 2K panel density and reduce edge warp blur.
    const ss = Math.max(1.5, Math.min(2, dpr));
    const targetW = Math.max(64, Math.floor(w * ss));
    const targetH = Math.max(64, Math.floor(h * ss));
    if (rtL && rtW === targetW && rtH === targetH) return;
    if (rtL) rtL.dispose();
    if (rtR) rtR.dispose();
    const opts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    };
    rtL = new THREE.WebGLRenderTarget(targetW, targetH, opts);
    rtR = new THREE.WebGLRenderTarget(targetW, targetH, opts);
    rtW = targetW;
    rtH = targetH;
  }

  function renderEye(eyeCam, target, viewportX, viewportW, viewportH, offsetSign) {
    renderer.setScissorTest(false);
    renderer.setRenderTarget(target);
    renderer.setViewport(0, 0, target.width, target.height);
    renderer.clear();
    renderer.render(scene, eyeCam);

    renderer.setRenderTarget(null);
    renderer.setScissorTest(true);
    renderer.setScissor(viewportX, 0, viewportW, viewportH);
    renderer.setViewport(viewportX, 0, viewportW, viewportH);
    renderer.clear();
    quadMaterial.uniforms.tDiffuse.value = target.texture;
    quadMaterial.uniforms.uK1.value = params.k1;
    quadMaterial.uniforms.uK2.value = params.k2;
    quadMaterial.uniforms.uKeystone.value = params.keystone;
    quadMaterial.uniforms.uZoom.value = params.zoom;
    quadMaterial.uniforms.uCenterOffsetX.value = offsetSign * params.centerOffset;
    quadMaterial.uniforms.uShowGrid.value = params.showGrid ? 1 : 0;
    renderer.render(quadScene, quadCamera);
  }

  function render(width, height, focusDist) {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    const halfW = Math.floor(w / 2);
    ensureTargets(halfW, h);

    if (typeof focusDist === 'number' && focusDist > 0.2) {
      camera.focus = focusDist;
    }
    stereoCamera.eyeSep = params.eyeSep;
    // StereoCamera multiplies camera.aspect * stereoCamera.aspect internally.
    stereoCamera.aspect = 0.5;
    stereoCamera.update(camera);

    const leftCam = params.swapEyes ? stereoCamera.cameraR : stereoCamera.cameraL;
    const rightCam = params.swapEyes ? stereoCamera.cameraL : stereoCamera.cameraR;

    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderEye(leftCam, rtL, 0, halfW, h, -1);
    renderEye(rightCam, rtR, halfW, w - halfW, h, 1);
    renderer.setScissorTest(false);
    renderer.autoClear = prevAutoClear;
  }

  function setParams(next = {}) {
    Object.assign(params, next);
  }

  function getParams() {
    return { ...params };
  }

  function dispose() {
    if (rtL) rtL.dispose();
    if (rtR) rtR.dispose();
    quadMesh.geometry.dispose();
    quadMaterial.dispose();
  }

  function screenToEyeRayInput(clientX, clientY, rect) {
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    stereoCamera.aspect = 0.5;
    stereoCamera.eyeSep = params.eyeSep;
    camera.updateMatrixWorld();
    stereoCamera.update(camera);

    const halfW = rect.width / 2;
    const isRight = (clientX - rect.left) >= halfW;
    const eyeX = (clientX - rect.left) - (isRight ? halfW : 0);
    const vUvX = eyeX / Math.max(1, halfW);
    const vUvY = 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const offsetSign = isRight ? 1 : -1;
    const cx = 0.5 + offsetSign * params.centerOffset;
    const dx = (vUvX - cx) * 2 * params.zoom;
    const dy = (vUvY - 0.5) * 2 * params.zoom;
    const dkx = dx * (1 + params.keystone * dy);
    const r2 = dkx * dkx + dy * dy;
    const factor = 1 + params.k1 * r2 + params.k2 * r2 * r2;
    const wx = dkx * factor * 0.5 + 0.5;
    const wy = dy * factor * 0.5 + 0.5;
    const eyeCam = isRight
      ? (params.swapEyes ? stereoCamera.cameraL : stereoCamera.cameraR)
      : (params.swapEyes ? stereoCamera.cameraR : stereoCamera.cameraL);
    return {
      ndcX: wx * 2 - 1,
      ndcY: wy * 2 - 1,
      inBounds: wx >= 0 && wx <= 1 && wy >= 0 && wy <= 1,
      camera: eyeCam,
    };
  }

  return { render, setParams, getParams, screenToEyeRayInput, dispose };
}

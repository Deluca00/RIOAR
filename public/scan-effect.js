import * as THREE from 'three';

// Pipeline 3: all materials share uniform objects, including shaders compiled
// after the animation starts. This works with MeshStandardMaterial from STL
// or from GLTFLoader (clone shared materials before attaching interactions).
export function createSpawnScan(onStateChange = () => {}) {
  const uniforms = {
    u_ScanHeight: { value: -1e6 },
    u_ScanEnabled: { value: 1 },
    u_ScanWidth: { value: 0.02 },
  };
  let running = false;
  let tween = null;

  function applyToMaterial(material) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `varying float v_ScanWorldY;\n${shader.vertexShader}`
        .replace('#include <worldpos_vertex>', `
          #include <worldpos_vertex>
          vec4 scanPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            scanPosition = instanceMatrix * scanPosition;
          #endif
          v_ScanWorldY = (modelMatrix * scanPosition).y;
        `);
      shader.fragmentShader = `
        uniform float u_ScanHeight;
        uniform float u_ScanEnabled;
        uniform float u_ScanWidth;
        varying float v_ScanWorldY;
        ${shader.fragmentShader}
      `.replace('#include <clipping_planes_fragment>', `
          #include <clipping_planes_fragment>
          if (u_ScanEnabled > 0.5 && v_ScanWorldY > u_ScanHeight) discard;
        `).replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          if (u_ScanEnabled > 0.5) {
            float scanEdge = 1.0 - smoothstep(0.0, u_ScanWidth, u_ScanHeight - v_ScanWorldY);
            totalEmissiveRadiance += vec3(0.0, 0.85, 1.0) * scanEdge * 1.8;
          }
        `);
    };
    material.customProgramCacheKey = () => 'world-y-spawn-scan-v1';
    material.needsUpdate = true;
  }

  function start(model) {
    tween?.kill();
    model.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(model);
    const margin = Math.max((bounds.max.y - bounds.min.y) * 0.025, 0.001);
    uniforms.u_ScanHeight.value = bounds.min.y - margin;
    uniforms.u_ScanWidth.value = margin;
    uniforms.u_ScanEnabled.value = 1;
    running = true;
    onStateChange(true);
    tween = gsap.to(uniforms.u_ScanHeight, {
      value: bounds.max.y + margin,
      duration: 3, ease: 'none', overwrite: true,
      onComplete: () => {
        uniforms.u_ScanEnabled.value = 0; // No clipping when parts later move.
        running = false;
        onStateChange(false);
      },
    });
    return tween;
  }

  function canPick(hit) {
    return !running || hit.point.y <= uniforms.u_ScanHeight.value;
  }

  function cancel() {
    tween?.kill();
    tween = null;
    uniforms.u_ScanEnabled.value = 0;
    if (running) {
      running = false;
      onStateChange(false);
    }
  }

  return { applyToMaterial, start, cancel, canPick, uniforms, get running() { return running; } };
}

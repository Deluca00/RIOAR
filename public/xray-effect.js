import * as THREE from 'three';

// A lightweight holographic X-ray layer. The original CAD material is kept so
// hover, scan, selection and ordinary rendering can return exactly to normal.
export function createXRayEffect(parts) {
  let enabled = false;
  const saved = new WeakMap();

  function materials(mesh) {
    return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  }

  function prepare(mesh) {
    if (!mesh.userData.xrayEdges) {
      const geometry = new THREE.EdgesGeometry(mesh.geometry, 22);
      const material = new THREE.LineBasicMaterial({
        color: 0x55f6ff, transparent: true, opacity: 0.95,
        depthTest: true, depthWrite: false,
      });
      const edges = new THREE.LineSegments(geometry, material);
      edges.name = `${mesh.name}-xray-edges`;
      edges.visible = false;
      edges.renderOrder = 3;
      mesh.add(edges);
      mesh.userData.xrayEdges = edges;
    }
    materials(mesh).forEach(material => {
      if (!saved.has(material)) saved.set(material, {
        color: material.color.clone(), emissive: material.emissive?.clone(),
        emissiveIntensity: material.emissiveIntensity, metalness: material.metalness,
        roughness: material.roughness, transparent: material.transparent,
        opacity: material.opacity, depthWrite: material.depthWrite, side: material.side,
      });
    });
  }

  function set(next) {
    enabled = Boolean(next);
    parts.forEach(mesh => {
      prepare(mesh);
      mesh.userData.xrayEdges.visible = enabled;
      mesh.renderOrder = enabled ? 1 : 0;
      materials(mesh).forEach(material => {
        const original = saved.get(material);
        if (enabled) {
          material.color.setHex(0x0b86a5);
          material.emissive?.setHex(0x007c99);
          material.emissiveIntensity = 1.1;
          material.userData.interactionBaseEmissive = {
            color: material.emissive?.clone(), intensity: material.emissiveIntensity,
          };
          material.metalness = 0.15;
          material.roughness = 0.18;
          material.transparent = true;
          material.opacity = 0.28;
          material.depthWrite = false;
          material.side = THREE.DoubleSide;
        } else {
          material.color.copy(original.color);
          material.emissive?.copy(original.emissive);
          material.emissiveIntensity = original.emissiveIntensity;
          material.metalness = original.metalness;
          material.roughness = original.roughness;
          material.transparent = original.transparent;
          material.opacity = original.opacity;
          material.depthWrite = original.depthWrite;
          material.side = original.side;
          delete material.userData.interactionBaseEmissive;
        }
        material.needsUpdate = true;
      });
    });
  }

  function toggle() { set(!enabled); }
  return { set, toggle, get enabled() { return enabled; } };
}

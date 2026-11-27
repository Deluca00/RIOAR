import * as THREE from 'three';

// Pipeline 1: one ray and one highlighted mesh for both mouse and hand input.
export function createPartPicker(camera, canvas, modelParts, canPick = () => true, mapPointer = null) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let activeCamera = camera;
  let active = false;
  let hovered = null;
  let locked = null;
  let intersection = null;
  const originalEmissive = new WeakMap();

  function highlight(mesh) {
    if (mesh === hovered) return;
    if (hovered) {
      const materials = Array.isArray(hovered.material) ? hovered.material : [hovered.material];
      materials.forEach(material => {
        const original = originalEmissive.get(material);
        if (original) {
          const base = material.userData?.interactionBaseEmissive || original;
          material.emissive.copy(base.color);
          material.emissiveIntensity = base.intensity;
        }
      });
    }
    hovered = mesh;
    if (hovered) {
      const materials = Array.isArray(hovered.material) ? hovered.material : [hovered.material];
      materials.forEach(material => {
        if (!material.emissive) return;
        if (!originalEmissive.has(material)) {
          originalEmissive.set(material, {
            color: material.emissive.clone(), intensity: material.emissiveIntensity,
          });
        }
        material.emissive.setHex(locked === hovered ? 0x38e6aa : 0xffd700);
        material.emissiveIntensity = 0.65;
      });
    }
    canvas.style.cursor = locked ? 'grabbing' : hovered ? 'pointer' : 'grab';
  }

  function move(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const mapped = mapPointer?.(clientX, clientY, rect);
    if (mapped) {
      pointer.set(mapped.ndcX, mapped.ndcY);
      activeCamera = mapped.camera || camera;
      active = Boolean(mapped.inBounds);
      return;
    }
    activeCamera = camera;
    pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    active = Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
  }

  function clear() {
    active = false;
    intersection = null;
    if (!locked) highlight(null);
  }

  function update() {
    if (locked) { highlight(locked); return locked; }
    if (!active) {
      highlight(null);
      return null;
    }
    // Camera/mesh matrices must be current even before the next render.
    activeCamera.updateMatrixWorld();
    modelParts.forEach(mesh => mesh.updateWorldMatrix(true, false));
    raycaster.setFromCamera(pointer, activeCamera);
    const hit = raycaster.intersectObjects(modelParts, false)
      .find(intersection => intersection.object.visible && canPick(intersection));
    intersection = hit ?? null;
    highlight(hit?.object ?? null);
    return hovered;
  }

  canvas.addEventListener('pointermove', event => move(event.clientX, event.clientY));
  canvas.addEventListener('pointerleave', clear);
  canvas.addEventListener('pointercancel', clear);
  window.addEventListener('blur', clear);
  function lock(mesh) {
    highlight(null);
    locked = mesh;
    highlight(mesh);
  }
  function unlock() {
    locked = null;
    clear();
    highlight(null);
  }
  return { move, clear, update, lock, unlock,
    get hovered() { return hovered; }, get intersection() { return intersection; } };
}

// Pipeline 2: targets come from geometry centres, including CAD parts whose
// mesh.position is zero. Always return to the saved local transform.
export function createExplodedView(modelParts, onProgress = () => {}) {
  let isExploded = false;
  const progress = { value: 0 };
  const bounds = new THREE.Box3();
  modelParts.forEach(mesh => bounds.union(new THREE.Box3().setFromObject(mesh)));
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3()).length();
  modelParts.forEach((mesh, index) => {
    mesh.userData.originalPosition = mesh.position.clone();
    mesh.userData.originalQuaternion = mesh.quaternion.clone();
    const meshCenter = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    const offset = meshCenter.sub(center).multiplyScalar(0.5); // 1.5x spread
    if (offset.lengthSq() < 1e-10 && modelParts.length > 1) {
      const angle = index * Math.PI * 2 / modelParts.length;
      offset.set(Math.cos(angle), 0.5, Math.sin(angle)).multiplyScalar(size * 0.15);
    }
    const target = mesh.getWorldPosition(new THREE.Vector3()).add(offset);
    mesh.userData.explodedPosition = mesh.parent.worldToLocal(target);
  });

  function toggleExplodedView() {
    isExploded = !isExploded;
    modelParts.forEach(mesh => {
      mesh.quaternion.copy(mesh.userData.originalQuaternion);
      const target = isExploded ? mesh.userData.explodedPosition : mesh.userData.originalPosition;
      gsap.to(mesh.position, {
        x: target.x, y: target.y, z: target.z,
        duration: 1, ease: 'power2.out', overwrite: true,
        // Explicit copy avoids rounding drift after repeated toggles.
        onComplete: () => mesh.position.copy(target),
      });
    });
    gsap.to(progress, {
      value: isExploded ? 1 : 0, duration: 1, ease: 'power2.out', overwrite: true,
      onUpdate: () => onProgress(progress.value, isExploded),
    });
    onProgress(progress.value, isExploded);
  }

  function restorePositions(parts = modelParts) {
    parts.forEach(mesh => {
      mesh.quaternion.copy(mesh.userData.originalQuaternion);
      const target = isExploded ? mesh.userData.explodedPosition : mesh.userData.originalPosition;
      gsap.to(mesh.position, {
        x: target.x, y: target.y, z: target.z, duration: 0.6,
        ease: 'power2.out', overwrite: true, onComplete: () => mesh.position.copy(target),
      });
    });
  }

  return { toggleExplodedView, restorePositions, get isExploded() { return isExploded; } };
}

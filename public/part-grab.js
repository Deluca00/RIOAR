import * as THREE from 'three';

// Keep the grabbed surface point under the finger. The drag plane is frozen
// at pickup depth, parallel to the camera: no camera pan, snap or depth guesses.
export function createPartGrab({ camera, controls, canvas, picker, canBegin, beforeBegin, onChange, mapPointer = null }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane();
  const intersection = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let activeCamera = camera;
  let mesh = null;
  let moved = false;
  let controlsEnabled = true;

  function release() {
    const result = mesh;
    if (mesh) {
      mesh = null;
      moved = false;
      controls.enabled = controlsEnabled;
      picker.unlock();
      onChange?.(null, false);
    }
    return result;
  }

  function begin(point) {
    release();
    if (!canBegin()) return null;
    beforeBegin?.();
    picker.move(point.x, point.y);
    const hit = picker.update();
    if (!hit || !picker.intersection) return null;
    mesh = hit;
    const mapped = mapPointer?.(point.x, point.y, canvas.getBoundingClientRect());
    activeCamera = mapped?.camera || camera;
    // Stop a previous restore/explosion tween so it cannot fight the hand.
    gsap.killTweensOf(mesh.position);
    plane.setFromNormalAndCoplanarPoint(activeCamera.getWorldDirection(new THREE.Vector3()), picker.intersection.point);
    offset.copy(mesh.getWorldPosition(new THREE.Vector3())).sub(picker.intersection.point);
    controlsEnabled = controls.enabled;
    controls.enabled = false;
    picker.lock(mesh);
    onChange?.(mesh, false);
    return mesh;
  }

  function move(point) {
    if (!mesh) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const mapped = mapPointer?.(point.x, point.y, rect);
    if (mapped) {
      pointer.set(THREE.MathUtils.clamp(mapped.ndcX, -1, 1), THREE.MathUtils.clamp(mapped.ndcY, -1, 1));
      activeCamera = mapped.camera || camera;
    } else {
      activeCamera = camera;
      // Hold at the edge of the 3D area rather than dragging behind a HUD panel.
      pointer.set(
        THREE.MathUtils.clamp((point.x - rect.left) / rect.width * 2 - 1, -1, 1),
        THREE.MathUtils.clamp(1 - (point.y - rect.top) / rect.height * 2, -1, 1),
      );
    }
    activeCamera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, activeCamera);
    if (!raycaster.ray.intersectPlane(plane, intersection)) return;
    const worldPosition = intersection.clone().add(offset);
    mesh.parent.updateWorldMatrix(true, false);
    mesh.position.copy(mesh.parent.worldToLocal(worldPosition));
    mesh.updateMatrixWorld(true);
    moved = true;
    onChange?.(mesh, true);
  }

  return { begin, move, release, get mesh() { return mesh; }, get moved() { return moved; } };
}

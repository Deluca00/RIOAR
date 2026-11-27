import * as THREE from 'three';

// Rotate the actual subject around its geometry centre, keeping the camera still.
export function createObjectRotation({ camera, canvas, subject, canRotate, beforeRotate }) {
  let active = null;
  const pivot = new THREE.Vector3();
  const saved = new WeakMap();
  function remember(object, overwrite = false) {
    if (overwrite || !saved.has(object)) saved.set(object, {
      position: object.position.clone(), quaternion: object.quaternion.clone(),
    });
  }
  function begin() {
    const object = subject();
    if (!object || !canRotate()) { active = null; return null; }
    if (object !== active) {
      remember(object);
      beforeRotate?.();
      object.updateWorldMatrix(true, true);
      const centre = object.isMesh
        ? object.localToWorld(object.geometry.boundingBox.getCenter(new THREE.Vector3()))
        : new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());
      pivot.copy(object.worldToLocal(centre));
      active = object;
    }
    return object;
  }
  function apply(delta) {
    const object = begin();
    if (!object) return;
    const centre = object.localToWorld(pivot.clone());
    const parentRotation = object.parent?.getWorldQuaternion(new THREE.Quaternion()) || new THREE.Quaternion();
    // Input axes are camera right/up/towards the viewer.
    const worldDelta = camera.getWorldQuaternion(new THREE.Quaternion()).multiply(delta)
      .multiply(camera.quaternion.clone().invert());
    object.quaternion.copy(parentRotation.clone().invert().multiply(worldDelta)
      .multiply(parentRotation).multiply(object.quaternion)).normalize();
    object.updateWorldMatrix(true, false);
    const shiftedCentre = object.localToWorld(pivot.clone());
    const origin = object.getWorldPosition(new THREE.Vector3()).add(centre.sub(shiftedCentre));
    object.position.copy(object.parent ? object.parent.worldToLocal(origin) : origin);
    object.updateWorldMatrix(true, true);
  }
  function swipe(dx, dy) {
    const scale = Math.PI * 1.5 / Math.max(canvas.getBoundingClientRect().height, 1);
    apply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * scale, dx * scale, 0, 'YXZ')));
  }
  function bounds() {
    const object = subject();
    if (!object) return null;
    object.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object);
    const centre = box.getCenter(new THREE.Vector3()).project(camera);
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + (centre.x + 1) * rect.width / 2,
      y: rect.top + (1 - centre.y) * rect.height / 2, width: rect.width };
  }
  function restore(object) {
    active = null;
    const pose = saved.get(object);
    if (pose) { object.position.copy(pose.position); object.quaternion.copy(pose.quaternion); }
  }
  return { swipe, apply, bounds, remember, restore, end: () => { active = null; } };
}

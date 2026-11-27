import * as THREE from 'three';

// Shared by mouse UI and camera gestures, in the canvas's visible viewport.
export function createViewControls(camera, controls, canvas) {
  let transition = null;

  function stop() {
    transition?.kill();
    transition = null;
  }

  function settleOrbit() {
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update(); // Flush residual mouse deltas before a camera flight.
    controls.enableDamping = damping;
  }

  function freezeOrbit() {
    // Clear mouse inertia without moving the camera at the moment of pickup.
    const position = camera.position.clone();
    const target = controls.target.clone();
    const quaternion = camera.quaternion.clone();
    settleOrbit();
    camera.position.copy(position);
    camera.quaternion.copy(quaternion);
    controls.target.copy(target);
    camera.updateMatrixWorld();
  }

  function moveTo(position, target, duration = 0.65) {
    stop();
    settleOrbit();
    const startPosition = camera.position.clone();
    const startTarget = controls.target.clone();
    const progress = { value: 0 };
    transition = gsap.to(progress, {
      value: 1, duration, ease: 'power2.out',
      onUpdate: () => {
        camera.position.lerpVectors(startPosition, position, progress.value);
        controls.target.lerpVectors(startTarget, target, progress.value);
        controls.update();
      },
      onComplete: () => { transition = null; },
    });
  }

  function focus(object, duration = 0.65) {
    object.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, 0.005);
    const halfVertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
    // Bounding sphere stays inside the viewport at any orbit angle.
    const distance = radius / Math.sin(Math.min(halfVertical, halfHorizontal)) * 1.15;
    const direction = camera.position.clone().sub(controls.target).normalize();
    if (!direction.lengthSq()) direction.set(0.7, 0.5, 1).normalize();
    controls.minDistance = Math.max(radius * 0.2, 0.01);
    controls.maxDistance = Math.max(distance * 8, 5);
    camera.near = Math.min(0.05, radius / 30);
    camera.updateProjectionMatrix();
    moveTo(sphere.center.clone().addScaledVector(direction, distance), sphere.center, duration);
  }

  function panByPixels(dx, dy) {
    stop();
    settleOrbit();
    camera.updateMatrixWorld();
    const height = Math.max(canvas.getBoundingClientRect().height, 1);
    const metresPerPixel = 2 * camera.position.distanceTo(controls.target)
      * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / height;
    const shift = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
      .multiplyScalar(-dx * metresPerPixel)
      .addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * metresPerPixel);
    camera.position.add(shift);
    controls.target.add(shift);
    controls.update();
  }

  function rotateByPixels(dx, dy) {
    stop();
    settleOrbit();
    const height = Math.max(canvas.getBoundingClientRect().height, 1);
    const orbit = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    orbit.theta -= dx * 2 * Math.PI / height;
    orbit.phi = THREE.MathUtils.clamp(orbit.phi - dy * 2 * Math.PI / height,
      0.02, Math.PI - 0.02);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(orbit));
    controls.update();
  }

  function zoomBy(scale) {
    stop();
    settleOrbit();
    const offset = camera.position.clone().sub(controls.target);
    const distance = THREE.MathUtils.clamp(offset.length() * scale, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
  }

  controls.addEventListener('start', stop); // Manual input interrupts auto zoom immediately.
  return { focus, moveTo, stop, freezeOrbit, panByPixels, rotateByPixels, zoomBy,
    get animating() { return transition !== null; } };
}

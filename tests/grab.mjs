import assert from 'node:assert/strict';

export async function testGrab(page) {
  await page.evaluate(() => {
    // Reuse the synthetic 21-point hand fixture from inspection.mjs.
    window.handAt = (x, y, pinching = true) => {
      const hand = makeHand(0, 0, 'pinch');
      hand[8] = { x: 1 - x / innerWidth, y: y / innerHeight };
      hand[4] = { x: hand[8].x + (pinching ? 0 : 0.15), y: hand[8].y };
      return hand;
    };
    window.grabPoint = mesh => {
      const point = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
      mesh.localToWorld(point).project(app.camera);
      const rect = app.renderer.domElement.getBoundingClientRect();
      return { x: rect.left + (point.x + 1) * rect.width / 2, y: rect.top + (1 - point.y) * rect.height / 2 };
    };
    window.rearm = () => {
      frameHands([]);
      for (let i = 0; i < 4; i++) frameHands([makeHand()]);
    };
    rearm();
  });
  const drag = await page.evaluate(() => {
    const mesh = app.modelParts.find(m => m.name === 'Base');
    const from = grabPoint(mesh);
    const originals = app.modelParts.map(m => m.position.toArray());
    const camera = app.camera.position.toArray();
    const target = app.controls.target.toArray();
    for (let i = 0; i < 4; i++) frameHands([handAt(from.x, from.y)]);
    const pickup = mesh.position.toArray();
    const disabled = !app.controls.enabled;
    for (let i = 1; i <= 15; i++) frameHands([handAt(from.x + i * 8, from.y - i * 4)]);
    const moved = app.modelParts.map(m => m.position.toArray());
    const to = grabPoint(mesh);
    return { from, to, pickup, originals, moved, camera, target, disabled,
      cameraAfter: app.camera.position.toArray(), targetAfter: app.controls.target.toArray(),
      grabbed: app.partGrab.mesh?.name, dragging: app.handControls.dragging,
      selected: app.selectedPartMesh?.name,
      originalPose: mesh.userData.originalPosition.toArray() };
  });
  assert(drag.disabled && drag.dragging);
  assert.equal(drag.grabbed, 'Base');
  assert.equal(drag.selected, undefined, 'Holding must not open or zoom the detail panel');
  assert.deepEqual(drag.pickup, drag.originals[0], 'Pickup must preserve the exact point/offset');
  assert.deepEqual(drag.originalPose, drag.originals[0], 'Saved CAD transforms must be immutable');
  assert.notDeepEqual(drag.moved[0], drag.originals[0], 'The mesh itself must move');
  assert.deepEqual(drag.moved.slice(1), drag.originals.slice(1), 'Other parts must stay still');
  assert.deepEqual(drag.cameraAfter, drag.camera, 'Dragging a part must not pan the camera');
  assert.deepEqual(drag.targetAfter, drag.target);
  assert(drag.to.x > drag.from.x + 80 && drag.to.y < drag.from.y - 35, 'Follow the finger in screen space');
  const stableGrip = await page.evaluate(() => {
    const point = grabPoint(app.partGrab.mesh);
    const hand = handAt(point.x, point.y);
    // 0.33 palm lengths: above the pickup threshold, below the release threshold.
    hand[4].x += 0.066;
    for (let i = 0; i < 5; i++) frameHands([hand]);
    return { held: app.partGrab.mesh?.name, lit: app.modelParts.filter(m => m.material.emissive.getHex() !== 0).length };
  });
  assert.equal(stableGrip.held, 'Base', 'Pinch hysteresis should tolerate a slightly relaxed grip');
  assert.equal(stableGrip.lit, 1);
  await page.screenshot({ path: 'test-results/hand-grab.png' });

  const drop = await page.evaluate(() => {
    const point = grabPoint(app.partGrab.mesh);
    const before = app.modelParts.map(m => m.position.toArray());
    const camera = app.camera.position.toArray();
    for (let i = 0; i < 3; i++) frameHands([handAt(point.x, point.y, false)]);
    // Moving the opened hand after drop must not move the object or pan the view.
    for (let i = 0; i < 8; i++) frameHands([makeHand(-i * 0.01)]);
    return { before, after: app.modelParts.map(m => m.position.toArray()),
      enabled: app.controls.enabled, held: app.partGrab.mesh?.name,
      selected: app.selectedPartMesh?.name, camera, afterCamera: app.camera.position.toArray() };
  });
  assert.deepEqual(drop.after, drop.before);
  assert.deepEqual(drop.afterCamera, drop.camera);
  assert(drop.enabled);
  assert.equal(drop.held, undefined);
  assert.equal(drop.selected, undefined, 'Drop must not trigger a detail click');

  const loss = await page.evaluate(() => {
    rearm();
    const mesh = app.modelParts[0];
    const point = grabPoint(mesh);
    for (let i = 0; i < 4; i++) frameHands([handAt(point.x, point.y)]);
    for (let i = 1; i < 8; i++) frameHands([handAt(point.x + i * 4, point.y)]);
    const before = mesh.position.toArray();
    frameHands([]);
    for (let i = 0; i < 7; i++) frameHands([handAt(point.x - 200, point.y - 100)]);
    return { before, after: mesh.position.toArray(), enabled: app.controls.enabled,
      held: app.partGrab.mesh?.name, selected: app.selectedPartMesh?.name };
  });
  assert.deepEqual(loss.after, loss.before, 'Tracking loss and reacquisition while pinched must freeze the part');
  assert(loss.enabled);
  assert.equal(loss.held, undefined);
  assert.equal(loss.selected, undefined);
  if (!(await page.isVisible('#btn-reset-parts'))) await page.click('details.hud-tools > summary');
  await page.click('#btn-reset-parts');
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForTimeout(700);
  assert(await page.evaluate(() => app.modelParts.every(m => m.position.equals(m.userData.originalPosition))));

  // Grabbing is also available while inspecting one part, with an offset canvas.
  await page.click('.pill-btn[data-part="Base"]');
  await page.waitForFunction(() => !app.view.animating);
  const detail = await page.evaluate(() => {
    rearm();
    const mesh = app.selectedPartMesh;
    const point = grabPoint(mesh);
    const before = mesh.position.toArray();
    const camera = app.camera.position.toArray();
    for (let i = 0; i < 4; i++) frameHands([handAt(point.x, point.y)]);
    for (let i = 1; i <= 10; i++) frameHands([handAt(point.x + i * 5, point.y + i * 3)]);
    const held = app.partGrab.mesh?.name;
    frameHands([]);
    return { before, after: mesh.position.toArray(), held, camera, afterCamera: app.camera.position.toArray() };
  });
  assert.equal(detail.held, 'Base');
  assert.notDeepEqual(detail.after, detail.before);
  assert.deepEqual(detail.afterCamera, detail.camera);
  if (!(await page.isVisible('#btn-reset-parts'))) await page.click('details.hud-tools > summary');
  await page.click('#btn-reset-parts');
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !app.view.animating);

  // Verify world-to-local conversion with a rotated, nonuniformly scaled parent.
  const transformed = await page.evaluate(async () => {
    const THREE = await import('three');
    const { createPartGrab } = await import('/part-grab.js');
    const camera = new THREE.PerspectiveCamera(45, 1.5, 0.01, 100);
    camera.position.set(0, 0, 5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const parent = new THREE.Group();
    parent.position.set(0.4, 0.2, 0);
    parent.rotation.set(0.2, 0.5, -0.3);
    parent.scale.set(1.5, 0.7, 1.2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    parent.add(mesh);
    parent.updateMatrixWorld(true);
    const worldBefore = mesh.getWorldPosition(new THREE.Vector3());
    const surface = worldBefore.clone().add(new THREE.Vector3(0.1, 0.2, 0));
    const projected = surface.clone().project(camera);
    const canvas = { getBoundingClientRect: () => ({ left: 20, top: 60, width: 900, height: 600 }) };
    const start = { x: 20 + (projected.x + 1) * 450, y: 60 + (1 - projected.y) * 300 };
    const controls = { enabled: true };
    const picker = { move() {}, update: () => mesh, intersection: { point: surface }, lock() {}, unlock() {} };
    const grab = createPartGrab({ camera, controls, canvas, picker, canBegin: () => true });
    grab.begin(start);
    grab.move(start);
    const pickupError = mesh.getWorldPosition(new THREE.Vector3()).distanceTo(worldBefore);
    grab.move({ x: start.x + 90, y: start.y - 45 });
    const delta = mesh.getWorldPosition(new THREE.Vector3()).sub(worldBefore);
    grab.release();
    mesh.geometry.dispose();
    mesh.material.dispose();
    return { pickupError, delta: delta.toArray(), enabled: controls.enabled };
  });
  assert(transformed.pickupError < 1e-8);
  assert(transformed.delta[0] > 0 && transformed.delta[1] > 0 && Math.abs(transformed.delta[2]) < 1e-8);
  assert(transformed.enabled);
  console.log('PASS Grab: mesh-only motion, fixed camera, no pickup snap, release/loss, re-grab, detail viewport, restore and transformed parent.');
}

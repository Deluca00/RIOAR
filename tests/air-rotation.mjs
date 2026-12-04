import assert from 'node:assert/strict';

export async function testAirRotation(page) {
  await page.evaluate(() => {
    window.fist = () => {
      const hand = makeHand();
      for (const i of [4, 8, 12, 16, 20]) hand[i] = { x: 0.5, y: 0.63, z: 0 };
      return hand;
    };
    window.brake = () => { for (let i = 0; i < 4; i++) frameHands([fist()]); };
    window.startSwipe = () => {
      brake();
      for (let i = 0; i < 4; i++) frameHands([makeHand()]);
    };
  });
  const swipes = await page.evaluate(() => {
    const results = [];
    for (const [dx, dy] of [[0.009, 0], [-0.009, 0], [0, 0.009], [0, -0.009]]) {
      startSwipe();
      const before = app.robotGroup.quaternion.clone();
      const camera = app.camera.position.toArray();
      for (let i = 1; i <= 12; i++) frameHands([makeHand(dx * i, dy * i)]);
      const angle = before.angleTo(app.robotGroup.quaternion);
      const moving = app.robotGroup.quaternion.toArray();
      for (let i = 0; i < 12; i++) frameHands([makeHand(dx * 12, dy * 12)]);
      const stopped = app.robotGroup.quaternion.toArray();
      frameHands([]);
      for (let i = 0; i < 100; i++) app.handControls.tick(1 / 60);
      results.push({ angle, camera, afterCamera: app.camera.position.toArray(), moving, stopped,
        afterLoss: app.robotGroup.quaternion.toArray(), coasting: app.handControls.coasting });
    }
    return results;
  });
  for (const sample of swipes) {
    assert(sample.angle > 0.15, `All four swipe directions rotate the subject: ${sample.angle}`);
    assert.deepEqual(sample.camera, sample.afterCamera);
    assert.deepEqual(sample.moving, sample.stopped, 'A stationary hand brakes without a smoothing tail');
    assert.deepEqual(sample.stopped, sample.afterLoss, 'A stopped hand must not launch inertia on loss');
    assert(!sample.coasting);
  }
  const inertia = await page.evaluate(() => {
    startSwipe();
    for (let i = 1; i <= 10; i++) frameHands([makeHand(-i * 0.016)]);
    frameHands([]);
    const launched = app.handControls.coasting;
    const before = app.robotGroup.quaternion.clone();
    for (let i = 0; i < 6; i++) app.handControls.tick(1 / 60);
    const first = before.angleTo(app.robotGroup.quaternion);
    const middle = app.robotGroup.quaternion.clone();
    for (let i = 0; i < 6; i++) app.handControls.tick(1 / 60);
    const second = middle.angleTo(app.robotGroup.quaternion);
    for (let i = 0; i < 100; i++) app.handControls.tick(1 / 60);
    const end = app.robotGroup.quaternion.toArray();
    for (let i = 0; i < 60; i++) app.handControls.tick(1 / 60);
    return { launched, first, second, end, final: app.robotGroup.quaternion.toArray(), coasting: app.handControls.coasting };
  });
  assert(inertia.launched && inertia.first > inertia.second && inertia.second > 0);
  assert(!inertia.coasting);
  assert.deepEqual(inertia.end, inertia.final, 'Fling must decay to a complete stop');
  const brakes = await page.evaluate(() => {
    const results = [];
    for (const how of ['fist', 'reset', 'tracker-stall']) {
      startSwipe();
      for (let i = 1; i <= 10; i++) frameHands([makeHand(-i * 0.016)]);
      if (how === 'tracker-stall') for (let i = 0; i < 20; i++) app.handControls.tick(1 / 60);
      else {
        frameHands([]);
        app.handControls.tick(1 / 60);
        if (how === 'fist') frameHands([fist()]);
        else app.handControls.reset();
      }
      const before = app.robotGroup.quaternion.toArray();
      for (let i = 0; i < 100; i++) app.handControls.tick(1 / 60);
      results.push({ how, before, after: app.robotGroup.quaternion.toArray(), coasting: app.handControls.coasting });
    }
    return results;
  });
  for (const result of brakes) {
    assert.deepEqual(result.before, result.after, result.how);
    assert(!result.coasting);
  }
  const dual = await page.evaluate(() => {
    brake();
    const camera = app.camera.position.toArray();
    const before = app.robotGroup.quaternion.clone();
    for (let i = 0; i < 4; i++) frameHands([makeHand(-0.16), makeHand(0.16)]);
    for (let i = 1; i <= 10; i++) {
      const hands = [makeHand(-0.16 - i * 0.007), makeHand(0.16 - i * 0.007)];
      frameHands(i % 2 ? hands : hands.reverse());
    }
    const turned = before.angleTo(app.robotGroup.quaternion);
    const orientation = app.robotGroup.quaternion.toArray();
    // A different hand count must re-anchor without introducing a jump.
    for (let i = 0; i < 4; i++) frameHands([makeHand(0.3)]);
    return { turned, camera, afterCamera: app.camera.position.toArray(), orientation,
      afterSwitch: app.robotGroup.quaternion.toArray() };
  });
  assert(dual.turned > 0.1, 'Both hands translating together rotate');
  assert.deepEqual(dual.camera, dual.afterCamera, 'Common motion should not zoom');
  assert.deepEqual(dual.orientation, dual.afterSwitch, 'Hand-count change must not jump');
  if (!(await page.isVisible('#btn-reset-parts'))) await page.click('details.hud-tools > summary');
  await page.click('#btn-reset-parts');
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForTimeout(700);
  assert(await page.evaluate(() => app.robotGroup.quaternion.equals(new app.robotGroup.quaternion.constructor())));
  await page.click('.pill-btn[data-part="Base"]');
  await page.waitForFunction(() => !app.view.animating);
  const wrist = await page.evaluate(async () => {
    const THREE = await import('three');
    window.cup = (angle = 0, dx = 0) => {
      const hand = makeHand();
      for (const i of [8, 12, 16, 20]) hand[i].y = 0.45;
      const bound = app.objectRotation.bounds();
      const cx = 0.516, cy = 0.59;
      return hand.map(p => {
        const x = p.x - cx, y = p.y - cy;
        return { x: 1 - (bound.x + dx) / innerWidth + x * Math.cos(angle) - y * Math.sin(angle),
          y: (bound.y + 100) / innerHeight + x * Math.sin(angle) + y * Math.cos(angle), z: 0 };
      });
    };
    brake();
    const mesh = app.selectedPartMesh;
    const centre = () => mesh.localToWorld(mesh.geometry.boundingBox.getCenter(new THREE.Vector3()));
    const beforeCentre = centre();
    const before = mesh.quaternion.clone();
    const others = app.modelParts.slice(1).map(m => ({ p: m.position.toArray(), q: m.quaternion.toArray() }));
    const camera = app.camera.position.toArray();
    for (let i = 0; i < 5; i++) frameHands([cup()]);
    const mode = app.handControls.mode;
    for (let i = 1; i <= 12; i++) frameHands([cup(i * 0.025)]);
    const turn = before.angleTo(mesh.quaternion);
    const still = mesh.quaternion.toArray();
    for (let i = 0; i < 10; i++) frameHands([cup(0.3)]);
    const stopped = mesh.quaternion.toArray();
    const centreError = beforeCentre.distanceTo(centre());
    brake();
    // Two cupped hands use wrist rotation rather than interpreting it as zoom.
    const distance = app.camera.position.distanceTo(app.controls.target);
    for (let i = 0; i < 5; i++) frameHands([cup(0, -70), cup(0, 70)]);
    const twoMode = app.handControls.mode;
    const beforeTwo = mesh.quaternion.clone();
    for (let i = 1; i <= 12; i++) frameHands([cup(-i * 0.02, -70), cup(-i * 0.02, 70)]);
    const twoTurn = beforeTwo.angleTo(mesh.quaternion);
    frameHands([]);
    return { mode, turn, still, stopped, centreError, others, twoMode, twoTurn, distance,
      afterDistance: app.camera.position.distanceTo(app.controls.target),
      afterOthers: app.modelParts.slice(1).map(m => ({ p: m.position.toArray(), q: m.quaternion.toArray() })),
      camera, afterCamera: app.camera.position.toArray(), held: app.partGrab.mesh?.name };
  });
  assert.equal(wrist.mode, 'SUPPORT');
  assert(wrist.turn > 0.15, 'Cupped wrist must rotate the selected mesh in place');
  assert(wrist.centreError < 1e-8, 'Rotation uses the geometry centre, not the CAD origin');
  assert.deepEqual(wrist.still, wrist.stopped);
  assert.deepEqual(wrist.others, wrist.afterOthers);
  assert.deepEqual(wrist.camera, wrist.afterCamera);
  assert.equal(wrist.held, undefined, 'Support must not become a pinch-grab');
  assert.equal(wrist.twoMode, 'SUPPORT');
  assert(wrist.twoTurn > 0.1);
  assert.equal(wrist.distance, wrist.afterDistance);
  await page.screenshot({ path: 'test-results/air-wrist-rotation.png' });
  if (!(await page.isVisible('#btn-reset-parts'))) await page.click('details.hud-tools > summary');
  await page.click('#btn-reset-parts');
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForTimeout(700);
  assert(await page.evaluate(() => app.modelParts.every(m => m.position.equals(m.userData.originalPosition) &&
    m.quaternion.equals(m.userData.originalQuaternion))));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !app.view.animating);
  console.log('PASS Air rotation: four directions, two hands, braking, finite inertia, tracking gaps, one/two cupped wrists, fixed pivot/camera, isolated subject and full reset.');
}

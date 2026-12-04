// Called by the browser suite while its server and page are already available.
import assert from 'node:assert/strict';

export async function testInspection(page) {
  const overviewDistance = await page.evaluate(() => app.camera.position.distanceTo(app.controls.target));
  for (const name of ['Base', 'Base1', 'Base2', 'Base3', 'Base4']) {
    await page.click(`.pill-btn[data-part="${name}"]`);
    await page.waitForFunction(() => !app.view.animating);
    const state = await page.evaluate(() => {
      const { selectedPartMesh: mesh, camera, controls, renderer } = app;
      const center = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
      mesh.localToWorld(center);
      const centerScreen = center.clone().project(camera);
      return {
        selected: mesh.name,
        visible: app.modelParts.filter(m => m.visible).map(m => m.name),
        targetError: center.distanceTo(controls.target),
        distance: camera.position.toArray ? camera.position.distanceTo(controls.target) : 0,
        partScreenX: (centerScreen.x + 1) * innerWidth / 2,
        viewport: renderer.domElement.getBoundingClientRect().toJSON(),
        panel: document.querySelector('#cad-spec-panel').getBoundingClientRect().toJSON(),
        innerW: innerWidth,
        innerH: innerHeight,
        title: document.querySelector('#spec-part-title').textContent,
      };
    });
    assert.equal(state.selected, name);
    assert.deepEqual(state.visible, [name]);
    assert(state.targetError < 1e-5, 'Orbit centre must be the selected part');
    assert(state.distance < overviewDistance, 'Selecting a part zooms in');
    assert(
      state.panel.left > state.innerW * 0.55 && state.panel.right <= state.innerW &&
      state.panel.top >= 60 && state.panel.bottom <= state.innerH &&
      state.partScreenX < state.panel.left,
      'Floating CAD panel must stay beside the inspected part inside the viewport',
    );
    assert(state.title.length > 0);
  }
  await page.screenshot({ path: 'test-results/part-detail.png' });
  const initial = await page.evaluate(() => ({ camera: app.camera.position.toArray(), target: app.controls.target.toArray() }));
  await page.mouse.move(380, 460);
  await page.mouse.wheel(0, -240);
  await page.waitForTimeout(250);
  const zoomed = await page.evaluate(() => app.camera.position.distanceTo(app.controls.target));
  const oldDistance = Math.hypot(...initial.camera.map((v, i) => v - initial.target[i]));
  assert(zoomed < oldDistance, 'Wheel zoom must work in detail');
  await page.mouse.move(380, 460);
  await page.mouse.down();
  await page.mouse.move(460, 505, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  assert.notDeepEqual(await page.evaluate(() => app.camera.position.toArray()), initial.camera, 'Drag rotates');
  const beforePan = await page.evaluate(() => app.controls.target.toArray());
  await page.mouse.move(380, 460);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(460, 490, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(250);
  assert.notDeepEqual(await page.evaluate(() => app.controls.target.toArray()), beforePan, 'Right drag pans');
  assert.equal(await page.evaluate(() => app.selectedPartMesh.name), 'Base4', 'Dragging must preserve selection');

  await page.click('#btn-detail-fit');
  await page.waitForFunction(() => !app.view.animating);
  await page.click('#btn-drag-mode');
  const beforeLeftPan = await page.evaluate(() => app.controls.target.toArray());
  await page.mouse.move(350, 470);
  await page.mouse.down();
  await page.mouse.move(420, 470, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  assert.notDeepEqual(await page.evaluate(() => app.controls.target.toArray()), beforeLeftPan);
  await page.click('#btn-drag-mode');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !app.view.animating);
  await page.waitForTimeout(700);
  const mobile = await page.evaluate(() => ({
    canvas: app.renderer.domElement.getBoundingClientRect().toJSON(),
    panel: document.querySelector('#cad-spec-panel').getBoundingClientRect().toJSON(),
    innerW: innerWidth,
    innerH: innerHeight,
  }));
  assert(
    mobile.panel.left >= 0 && mobile.panel.right <= mobile.innerW &&
    mobile.panel.top >= 60 && mobile.panel.bottom <= mobile.innerH,
    'On phones, the floating CAD panel must fit cleanly inside the viewport',
  );
  await page.screenshot({ path: 'test-results/part-detail-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(750);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !app.view.animating);
  assert.equal(await page.evaluate(() => app.modelParts.filter(m => m.visible).length), 5);
  assert.equal(await page.isDisabled('#btn-toggle-explode'), false);
  const clickPoint = await page.evaluate(() => {
    const mesh = app.modelParts.find(part => part.name === 'Base');
    const center = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
    mesh.localToWorld(center).project(app.camera);
    const rect = app.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (center.x + 1) * rect.width / 2, y: rect.top + (1 - center.y) * rect.height / 2 };
  });
  await page.mouse.click(clickPoint.x, clickPoint.y);
  await page.waitForFunction(() => app.selectedPartMesh?.name === 'Base' && !app.view.animating);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !app.view.animating);
  // Inspection during an explosion must preserve that assembly state on return.
  await page.click('#btn-toggle-explode');
  await page.click('.pill-btn[data-part="Base4"]');
  await page.waitForFunction(() => !app.view.animating);
  await page.click('#btn-isolate-part');
  await page.waitForFunction(() => !app.view.animating);
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), true);
  assert(await page.evaluate(() => app.modelParts.every(mesh => mesh.position.equals(mesh.userData.explodedPosition))));
  await page.click('#btn-toggle-explode');
  await page.waitForTimeout(1100);
  assert(await page.evaluate(() => app.modelParts.every(mesh => mesh.position.equals(mesh.userData.originalPosition))));
  console.log('PASS Inspection: 5 parts auto-focus, adjacent metadata, wheel/rotate/pan, touch layout, return to assembly.');

  await page.evaluate(() => {
    window.handTime = performance.now();
    window.frameHands = hands => app.onHandTrackingResults({ landmarks: hands }, handTime += 33);
    window.makeHand = (dx = 0, dy = 0, mode = 'open') => {
      const hand = Array.from({ length: 21 }, () => ({ x: 0.5 + dx, y: 0.63 + dy, z: 0 }));
      hand[0] = { x: 0.5 + dx, y: 0.75 + dy };
      for (const [index, x] of [[5, 0.46], [9, 0.5], [13, 0.54], [17, 0.58]]) hand[index] = { x: x + dx, y: 0.55 + dy };
      for (const [index, x] of [[8, 0.46], [12, 0.5], [16, 0.54], [20, 0.58]]) hand[index] = { x: x + dx, y: 0.28 + dy };
      hand[4] = { x: 0.32 + dx, y: 0.56 + dy };
      if (mode === 'pinch') hand[4] = { ...hand[8] };
      return hand;
    };
    window.projectPart = () => {
      const mesh = app.modelParts[0];
      const center = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
      return mesh.localToWorld(center).project(app.camera).toArray();
    };
  });
  const handMotion = await page.evaluate(() => {
    frameHands([]);
    const start = app.robotGroup.quaternion.toArray();
    const camera = app.camera.position.toArray();
    for (let i = 0; i < 4; i++) frameHands([makeHand()]);
    for (let i = 1; i <= 12; i++) frameHands([makeHand(-i * 0.004, -i * 0.002)]);
    const moved = app.robotGroup.quaternion.toArray();
    frameHands([]);
    const stopped = app.camera.position.toArray();
    // A far-away reacquired hand must anchor without a positional jump.
    for (let i = 0; i < 4; i++) frameHands([makeHand(0.2, 0.1)]);
    return { start, moved, camera, stopped, resumed: app.camera.position.toArray() };
  });
  assert.notDeepEqual(handMotion.moved, handMotion.start, 'Open palm rotates the actual model');
  assert.deepEqual(handMotion.stopped, handMotion.camera, 'Air rotation keeps the camera fixed');
  assert.deepEqual(handMotion.resumed, handMotion.stopped, 'No jump when tracking returns');
  if (!(await page.isVisible('#btn-reset-parts'))) await page.click('details.hud-tools > summary');
  await page.click('#btn-reset-parts');
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForTimeout(700);
  await page.click('.pill-btn[data-part="Base"]');
  await page.evaluate(() => {
    for (let i = 0; i < 8; i++) frameHands([makeHand(0.2, 0.1)]);
  });
  await page.waitForFunction(() => !app.view.animating);
  assert(await page.evaluate(() => {
    const mesh = app.selectedPartMesh;
    const centre = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
    mesh.localToWorld(centre);
    return centre.distanceTo(app.controls.target) < 1e-5;
  }), 'A resting open hand must not interrupt automatic focus');
  await page.evaluate(() => frameHands([]));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !app.view.animating);

  const zoom = await page.evaluate(() => {
    frameHands([]);
    const before = app.camera.position.distanceTo(app.controls.target);
    for (let i = 0; i < 4; i++) frameHands([makeHand(-0.12), makeHand(0.12)]);
    for (let i = 1; i <= 8; i++) frameHands([makeHand(-0.12 - i * 0.01), makeHand(0.12 + i * 0.01)]);
    const expanded = app.camera.position.distanceTo(app.controls.target);
    for (let i = 7; i >= 0; i--) frameHands([makeHand(-0.12 - i * 0.01), makeHand(0.12 + i * 0.01)]);
    const contracted = app.camera.position.distanceTo(app.controls.target);
    frameHands([]);
    return { before, expanded, contracted };
  });
  assert(zoom.expanded < zoom.before && zoom.contracted > zoom.expanded, 'Two hands zoom both directions');
  await page.click('#btn-reset-view');
  await page.waitForFunction(() => !app.view.animating);
  const rotation = await page.evaluate(() => {
    const before = app.camera.position.toArray();
    // Place pinch pointer in blank space, then drag it.
    for (let i = 0; i < 4; i++) frameHands([makeHand(0.4, 0, 'pinch')]);
    for (let i = 1; i <= 8; i++) frameHands([makeHand(0.4 - i * 0.004, i * 0.002, 'pinch')]);
    frameHands([]);
    return { before, after: app.camera.position.toArray(), selected: app.selectedPartMesh?.name };
  });
  assert.notDeepEqual(rotation.after, rotation.before, 'Pinch drag rotates');
  assert.equal(rotation.selected, undefined);
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), false);
  await page.click('#btn-reset-view');
  await page.waitForFunction(() => !app.view.animating);
  // Select the base by a synthetic tracked pinch on its visible surface.
  await page.evaluate(() => {
    // A pinch held during tracking loss must first be released to re-arm.
    for (let i = 0; i < 4; i++) frameHands([makeHand()]);
    const centre = projectPart();
    const hand = makeHand(0, 0, 'pinch');
    hand[8] = { x: 1 - (centre[0] + 1) / 2, y: (1 - centre[1]) / 2 };
    hand[4] = { ...hand[8] };
    for (let i = 0; i < 6; i++) frameHands([hand]);
    hand[4] = { x: hand[8].x + 0.15, y: hand[8].y };
    for (let i = 0; i < 3; i++) frameHands([hand]);
  });
  await page.waitForFunction(() => !app.view.animating);
  assert.equal(await page.evaluate(() => app.selectedPartMesh?.name), 'Base');
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), false, 'Pinch selects without exploding');
  await page.evaluate(() => frameHands([]));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !app.view.animating);
  console.log('PASS Hand gestures: air rotation, lost/reacquired tracking, two-hand zoom, pinch rotation and part selection.');
}

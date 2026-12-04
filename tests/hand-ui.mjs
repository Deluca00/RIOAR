import assert from 'node:assert/strict';

export async function testHandUI(page) {
  await page.evaluate(() => {
    window.uiCounts = {};
    document.addEventListener('click', event => {
      const el = event.target.closest('button, summary, [role="button"]');
      if (el) uiCounts[el.id || 'guide'] = (uiCounts[el.id || 'guide'] || 0) + 1;
    }, true);
    window.aimButton = selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      for (let i = 0; i < 8; i++) frameHands([handAt(point.x, point.y, false)]);
      return point;
    };
    window.pressAt = point => {
      for (let i = 0; i < 5; i++) frameHands([handAt(point.x, point.y)]);
    };
    window.clickByHand = selector => pressAt(aimButton(selector));
  });
  const first = await page.evaluate(() => {
    const p = aimButton('#btn-toggle-explode');
    const hovered = document.querySelector('#btn-toggle-explode').classList.contains('hand-hover');
    const camera = app.camera.position.toArray();
    pressAt(p);
    for (let i = 0; i < 25; i++) frameHands([handAt(p.x, p.y)]);
    // Carry the held pinch over another button: do not activate it.
    const rect = document.querySelector('#btn-reset-view').getBoundingClientRect();
    for (let i = 0; i < 8; i++) frameHands([handAt(rect.x + rect.width / 2, rect.y + rect.height / 2)]);
    frameHands([]);
    for (let i = 0; i < 8; i++) frameHands([handAt(p.x, p.y)]);
    return { hovered, exploded: app.explodedView.isExploded, count: uiCounts['btn-toggle-explode'],
      otherCount: uiCounts['btn-reset-view'] || 0, camera, afterCamera: app.camera.position.toArray(),
      grabbed: app.partGrab.mesh?.name };
  });
  assert(first.hovered && first.exploded);
  assert.equal(first.count, 1, 'Pinch down should click immediately, once');
  assert.equal(first.otherCount, 0, 'Held pinch cannot click a second button or repeat after tracking loss');
  assert.deepEqual(first.camera, first.afterCamera);
  assert.equal(first.grabbed, undefined);
  await page.evaluate(() => clickByHand('#btn-toggle-explode'));
  assert.equal(await page.evaluate(() => app.explodedView.isExploded), false);
  await page.waitForTimeout(1100);

  if (!(await page.isVisible('#btn-replay-scan'))) await page.click('details.hud-tools > summary');
  await page.evaluate(() => clickByHand('#btn-replay-scan'));
  assert(await page.evaluate(() => app.scan.running));
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  const scanning = await page.evaluate(() => {
    clickByHand('details.hud-tools > summary');
    const opened = document.querySelector('details.hud-tools').open;
    clickByHand('#btn-toggle-explode');
    const count = uiCounts['btn-toggle-explode'];
    clickByHand('details.hud-tools > summary');
    return { opened, closed: !document.querySelector('details.hud-tools').open, count, held: app.partGrab.mesh?.name };
  });
  assert(scanning.opened && scanning.closed, 'Tools menu remains clickable during scan');
  assert.equal(scanning.count, 2, 'Disabled buttons must not fire');
  assert.equal(scanning.held, undefined);
  await page.waitForFunction(() => !app.scan.running);
  // Enabling a disabled button while the fingers stay closed must not click it.
  if (!(await page.isVisible('#btn-replay-scan'))) await page.click('details.hud-tools > summary');
  await page.evaluate(() => {
    clickByHand('#btn-replay-scan');
    clickByHand('#btn-toggle-explode');
  });
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForFunction(() => !app.scan.running);
  assert.equal(await page.evaluate(() => {
    const r = document.querySelector('#btn-toggle-explode').getBoundingClientRect();
    for (let i = 0; i < 8; i++) frameHands([handAt(r.x + r.width / 2, r.y + r.height / 2)]);
    return uiCounts['btn-toggle-explode'];
  }), 2);

  for (const name of ['Base', 'Base1', 'Base2', 'Base3', 'Base4']) {
    await page.evaluate(name => clickByHand(`.pill-btn[data-part="${name}"]`), name);
    assert.equal(await page.evaluate(() => app.selectedPartMesh?.name), name);
    await page.waitForFunction(() => !app.view.animating);
  }
  const zoom = await page.evaluate(() => {
    const before = app.camera.position.distanceTo(app.controls.target);
    clickByHand('#btn-zoom-in');
    const closer = app.camera.position.distanceTo(app.controls.target);
    // This button resets view state synchronously: the latch must survive it.
    clickByHand('#btn-reset-view');
    const p = document.querySelector('#btn-reset-view').getBoundingClientRect();
    for (let i = 0; i < 20; i++) frameHands([handAt(p.x + p.width / 2, p.y + p.height / 2)]);
    return { before, closer, resetCount: uiCounts['btn-reset-view'] };
  });
  assert(zoom.closer < zoom.before);
  assert.equal(zoom.resetCount, 1, 'A button that calls reset must still activate once per pinch');
  await page.waitForFunction(() => !app.view.animating);
  const zoomOut = await page.evaluate(() => {
    const before = app.camera.position.distanceTo(app.controls.target);
    clickByHand('#btn-zoom-out');
    const after = app.camera.position.distanceTo(app.controls.target);
    clickByHand('#btn-drag-mode');
    return { before, after, pan: document.querySelector('#btn-drag-mode').getAttribute('aria-pressed') };
  });
  assert(zoomOut.after > zoomOut.before);
  assert.equal(zoomOut.pan, 'true');
  await page.evaluate(() => clickByHand('#btn-detail-fit'));
  await page.waitForFunction(() => !app.view.animating);
  if (!(await page.isVisible('#btn-reset-parts'))) await page.click('details.hud-tools > summary');
  await page.evaluate(() => clickByHand('#btn-reset-parts'));
  await page.evaluate(() => { const d = document.querySelector('details.hud-tools'); if (d) d.open = false; });
  await page.waitForTimeout(700);
  await page.evaluate(() => clickByHand('#btn-isolate-part'));
  assert.equal(await page.evaluate(() => app.selectedPartMesh), null);
  await page.waitForFunction(() => !app.view.animating);
  // Tapping a floating tag selects the underlying part via quick pinch + release.
  const tagName = await page.evaluate(() => {
    const tag = [...document.querySelectorAll('.ar-tag-item')].find(el => el.getClientRects().length && el.style.display !== 'none');
    const name = tag.id.slice(4);
    const p = aimButton('#' + tag.id);
    pressAt(p);
    for (let i = 0; i < 3; i++) frameHands([handAt(p.x, p.y, false)]);
    return name;
  });
  assert.equal(await page.evaluate(() => app.selectedPartMesh?.name), tagName);
  await page.waitForFunction(() => !app.view.animating);
  await page.evaluate(() => clickByHand('#btn-close-spec'));
  await page.waitForFunction(() => !app.view.animating);
  assert.equal(await page.evaluate(() => app.selectedPartMesh), null);

  // A small shift while thumb/index close should preserve the aimed button.
  await page.evaluate(() => {
    const p = aimButton('details.hud-tools > summary');
    pressAt({ x: p.x, y: p.y + 24 });
  });
  assert(await page.evaluate(() => document.querySelector('details.hud-tools').open));
  await page.screenshot({ path: 'test-results/hand-ui-click.png' });
  await page.evaluate(() => clickByHand('details.hud-tools > summary'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.evaluate(() => clickByHand('.pill-btn[data-part="Base"]'));
  await page.waitForFunction(() => !app.view.animating);
  assert.equal(await page.evaluate(() => app.selectedPartMesh?.name), 'Base');
  await page.evaluate(() => clickByHand('#btn-close-spec'));
  await page.waitForFunction(() => !app.view.animating);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(250);
  console.log('PASS Hand UI: pinch-down click, one activation per pinch, re-arm/loss/reset, all controls, disabled/scan handling, tags, aim stability and mobile.');
}

import assert from 'node:assert/strict';

export async function testLibrary(page) {
  const library = await page.evaluate(async () => {
    const index = await fetch('/library/index.json').then(response => response.json());
    const manifest = await fetch('/library/robot-arm-4dof/manifest.json').then(response => response.json());
    return { index, manifest, active: app.activeDevice?.id, parts: app.modelParts.length };
  });
  assert.equal(library.index.schema_version, 1);
  assert.equal(library.index.devices.length, 2);
  assert.equal(library.manifest.id, 'robot-arm-4dof');
  assert.equal(library.manifest.parts.length, 5);
  assert.equal(library.active, 'robot-arm-4dof');
  assert.equal(library.parts, 5);

  await page.click('#btn-open-library');
  await page.waitForSelector('#device-library:not([hidden])');
  assert.equal(await page.locator('.device-card').count(), 2);
  assert.equal(await page.locator('.device-card.active').count(), 1);
  await page.fill('#library-search', 'không có thiết bị');
  assert.equal(await page.locator('.device-card').count(), 0);
  assert.match(await page.locator('.library-empty').textContent(), /Không tìm thấy/);
  await page.fill('#library-search', 'robot');
  assert.equal(await page.locator('.device-card').count(), 2);
  await page.screenshot({ path: 'test-results/device-library.png' });
  // Selecting the already-loaded card only closes the library; it never reloads
  // or loses the active camera/device state.
  const before = await page.evaluate(() => ({
    active: app.activeDevice.id, parts: app.modelParts.length, camera: app.camera.position.toArray(),
  }));
  await page.click('.device-card.active');
  await page.waitForFunction(() => document.querySelector('#device-library').hidden);
  const after = await page.evaluate(() => ({
    active: app.activeDevice.id, parts: app.modelParts.length, camera: app.camera.position.toArray(),
  }));
  assert.deepEqual(after, before);

  // A large STEP assembly is still selectable from the library.  The HUD
  // deliberately keeps only the major parts as labels/pills so 171 fasteners
  // do not cover the viewport; every STL remains available to the raycaster.
  await page.click('#btn-open-library');
  await page.locator('.device-card[data-device-id="community-robot-arm"]').click();
  await page.waitForFunction(
    () => app.activeDevice?.id === 'community-robot-arm' && app.modelParts.length === 171 && !app.scan.running,
    null,
    { timeout: 60000 },
  );
  assert.equal(await page.locator('.pill-btn').count(), 12);
  assert.equal(await page.locator('.ar-tag-item').count(), 12);

  // Restore the small reference device because the remaining interaction
  // tests address its named Base part.
  await page.click('#btn-open-library');
  await page.locator('.device-card[data-device-id="robot-arm-4dof"]').click();
  await page.waitForFunction(
    () => app.activeDevice?.id === 'robot-arm-4dof' && app.modelParts.length === 5 && !app.scan.running,
    null,
    { timeout: 30000 },
  );

  await page.click('#btn-open-library');
  await page.keyboard.press('Escape');
  assert(await page.locator('#device-library').evaluate(node => node.hidden));
  console.log('PASS Device library: manifest index, active device, search, selected card and close behavior.');
}

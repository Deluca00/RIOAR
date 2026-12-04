import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.connectOverCDP(process.env.CDP_URL || 'http://127.0.0.1:9223');
const page = browser.contexts().flatMap(context => context.pages())
  .find(candidate => /localhost:8000|127\.0\.0\.1:8000/.test(candidate.url()));
if (!page) throw new Error('AR kiosk page not found');

const video = page.locator('#ar-camera-feed').first();
await video.screenshot({ path: 'test-results/live-camera-feed.png' });
await page.screenshot({ path: 'test-results/live-ar-kiosk.png' });
const rawFrame = await video.evaluate(element => {
  const canvas = document.createElement('canvas');
  canvas.width = element.videoWidth;
  canvas.height = element.videoHeight;
  canvas.getContext('2d').drawImage(element, 0, 0);
  return canvas.toDataURL('image/png');
});
await writeFile('test-results/live-camera-raw.png', Buffer.from(rawFrame.split(',')[1], 'base64'));
console.log(JSON.stringify(await video.evaluate(element => {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return {
    readyState: element.readyState, currentTime: element.currentTime,
    video: [element.videoWidth, element.videoHeight],
    visibleRect: [rect.left, rect.top, rect.width, rect.height],
    objectFit: style.objectFit, objectPosition: style.objectPosition,
    transform: style.transform,
  };
}), null, 2));
await browser.close();

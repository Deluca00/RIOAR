import { chromium } from 'playwright';

const cdpURL = process.env.CDP_URL || 'http://127.0.0.1:9223';
const browser = await chromium.connectOverCDP(cdpURL);
const pages = browser.contexts().flatMap(context => context.pages());
const page = pages.find(candidate => /localhost:8000|127\.0\.0\.1:8000/.test(candidate.url()));

if (!page) {
  throw new Error(`AR kiosk page not found. Open pages: ${pages.map(item => item.url()).join(', ')}`);
}

if (process.argv.includes('--reload')) {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForFunction(() => document.querySelector('#model-status')?.dataset.state === 'ready', null, { timeout: 30_000 });
  await page.waitForTimeout(800);
}
if (process.argv.includes('--select')) {
  const panel = page.locator('#cad-spec-panel');
  if (await panel.evaluate(element => element.classList.contains('hidden'))) {
    await page.locator('.pill-btn').first().click();
    await page.waitForTimeout(700);
  }
}

const selectors = [
  '#webgl-container', '#ar-camera-feed', '#hand-skeleton-canvas',
  '.ar-top-bar', '.telemetry-rail', '.action-buttons', '.ar-bottom-bar',
  '#cad-spec-panel', '#detail-tools', '#ar-optics-panel', '#ar-cal-grid',
];

const audit = await page.evaluate(selectorsToMeasure => {
  const measure = selector => {
    const element = document.querySelector(selector);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      hidden: element.hidden,
      display: style.display,
      visibility: style.visibility,
      position: style.position,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      transform: style.transform,
      cssTop: style.top,
      cssRight: style.right,
      cssBottom: style.bottom,
      cssLeft: style.left,
      cssWidth: style.width,
      cssHeight: style.height,
      maxHeight: style.maxHeight,
      flexDirection: style.flexDirection,
      flexWrap: style.flexWrap,
      overflow: style.overflow,
      zIndex: style.zIndex,
    };
  };

  return {
    url: location.href,
    title: document.title,
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
    bodyClasses: [...document.body.classList],
    rootTopOffset: getComputedStyle(document.documentElement).getPropertyValue('--ar-top-offset').trim(),
    panelInlineStyle: document.querySelector('#cad-spec-panel')?.getAttribute('style') || '',
    panelTopRules: [...document.styleSheets].flatMap(sheet => {
      try { return [...sheet.cssRules]; } catch { return []; }
    }).filter(rule => rule.selectorText?.includes('.cad-panel') && rule.style?.top)
      .map(rule => ({ selector: rule.selectorText, top: rule.style.top })),
    dockButtons: [...document.querySelectorAll('.action-buttons > .hud-btn, .action-buttons > details > summary')]
      .map(element => ({
        text: element.textContent.trim().replace(/\s+/g, ' '),
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        overflow: element.scrollWidth > element.clientWidth + 1,
      })),
    elements: Object.fromEntries(selectorsToMeasure.map(selector => [selector, measure(selector)])),
  };
}, selectors);

console.log(JSON.stringify(audit, null, 2));
await browser.close();

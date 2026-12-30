/* Screenshots of menu and gameplay on a phone-sized viewport; prints page errors. */
const { chromium } = require(process.env.PW || 'playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '../src/index.html'));
  await page.waitForTimeout(1800);
  const out = process.env.OUT || '/tmp';
  await page.screenshot({ path: out + '/menu.png' });
  for (const lv of (process.env.LEVELS || '0,3,6').split(',').map(Number)) {
    await page.evaluate(i => AD.app.startLevel(i), lv);
    await page.waitForTimeout(3800);
    await page.screenshot({ path: out + `/level${lv}.png` });
  }
  console.log(errors.slice(0, 10).join('\n') || 'no errors');
  await browser.close();
})();

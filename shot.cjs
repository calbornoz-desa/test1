const { chromium } = require('C:\\Users\\CristianAlbornoz\\AppData\\Local\\Programs\\nodejs\\node_modules\\@playwright\\mcp\\node_modules\\playwright');
(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('https://akzio.cl', { waitUntil: 'networkidle', timeout: 30000 });
  await page.screenshot({ path: 'C:\\Users\\CristianAlbornoz\\Desktop\\test\\akzio-screenshot.png', fullPage: true });
  console.log('Screenshot saved!');
  await browser.close();
})();

// Run with node scripts/icons.mjs after updating assets/mark.svg.
import { chromium } from 'playwright';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(new URL('../assets/mark.svg', import.meta.url).href);
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.screenshot({ path: `assets/icon-${size}.png` });
  }
} finally {
  await browser.close();
}

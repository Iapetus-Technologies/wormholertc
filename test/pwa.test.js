const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { fork } = require('node:child_process');
const { chromium } = require('playwright');

test('standalone manifest, static-only offline startup and online recovery', { timeout: 30000 }, async t => {
  const server = fork('server.js', [], { env: { ...process.env, PORT: '18093' }, silent: true });
  t.after(() => server.kill());
  await once(server.stdout, 'data');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ isMobile: true, viewport: { width: 360, height: 740 } });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const url = 'http://localhost:18093/';
  await page.goto(url);
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active);
  await page.reload();
  const cdp = await context.newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  assert.deepEqual(manifest.errors, []);
  assert.equal(JSON.parse(manifest.data).display, 'standalone');
  assert.equal(JSON.parse(manifest.data).start_url, '/');
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, []);
  await page.evaluate(async () => {
    await fetch('/api/status');
    await fetch('/?invitation=private');
  });
  await context.setOffline(true);
  await page.close();
  const offline = await context.newPage();
  await offline.goto(url);
  await offline.waitForSelector('#offline-message', { timeout: 5000 });
  assert(await offline.isDisabled('#invite-btn'));
  assert(await offline.isDisabled('#accept-btn'));
  assert(await offline.evaluate(async () => {
    await document.fonts.ready;
    return document.documentElement.scrollWidth <= innerWidth &&
      document.querySelector('img').naturalWidth > 0 &&
      !(await caches.match('/api/status')) && !(await caches.match('/?invitation=private'));
  }));
  await context.setOffline(false);
  await offline.click('#invite-btn');
  await offline.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
});

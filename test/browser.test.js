const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fork } = require('node:child_process');

test('desktop and mobile pairing, chat, file, video, audio, sharing, disconnect and unsupported calls', async (t) => {
  const server = fork('server.js', [], { env: { ...process.env, PORT: '18091' }, silent: true });
  t.after(() => server.kill());
  await require('node:events').once(server.stdout, 'data');
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  t.after(() => browser.close());
  const a = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const b = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const errors = [];
  for (const p of [a, b]) {
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('http://localhost:18091/');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  async function cacheEntries(page) {
    return page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const entries = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) entries.push(request.url);
      }
      return entries.sort();
    });
  }
  const shell = await cacheEntries(b);
  assert(shell.includes('http://localhost:18091/'));
  async function checkHelp(page, title, opener = '#help-btn') {
    await page.click(opener);
    const drawer = page.getByRole('dialog', {name:title,exact:true});
    await drawer.waitFor();
    assert(await drawer.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'help-close');
    await page.keyboard.press('Escape');
    await drawer.waitFor({state:'hidden'});
    assert(await page.locator(opener).evaluate(el => el === document.activeElement));
  }
  await checkHelp(a, 'Get connected');
  await b.click('#chat-menu-btn');
  assert.match(await b.innerText('#settings-panel-about'), /PQC[\s\S]*ML-KEM-768/);
  assert.match(await b.innerText('#settings-panel-about'), /© 2025–2026 Iapetus Technologies LLC/);
  async function checkLicense(page, selector) {
    const opener = page.locator(selector);
    const url = page.url();
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Wormhole RTC licensing' });
    await dialog.waitFor();
    assert.equal(page.context().pages().length, 1);
    const article = dialog.locator('article');
    assert(await article.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollTop === 0));
    await dialog.locator('select').selectOption('copyright-license');
    await article.locator('a[href="#distribution-license"]').click();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Distribution License');
    await dialog.locator('select').selectOption('definitions');
    assert(await article.evaluate(el => el.scrollTop > 0));
    assert.equal(page.url(), url);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert(await opener.evaluate(el => document.activeElement === el));
  }
  await checkLicense(b, '#settings-panel-about a');
  await checkLicense(a, '.site-footer a');
  const status = await browser.newPage({ viewport: { width: 320, height: 568 } });
  await status.goto('http://localhost:18091/status');
  await checkLicense(status, '.site-footer a');
  await status.click('.site-footer a');
  const [license] = await Promise.all([
    status.waitForEvent('download'),
    status.click('#license-reader a[download]'),
  ]);
  assert.equal(license.suggestedFilename(), 'LICENSE.md');
  const fs = require('node:fs');
  assert.equal(fs.readFileSync(await license.path(), 'utf8'), fs.readFileSync('LICENSE.md', 'utf8'));
  await status.click('#license-reader button');
  await status.close();
  await checkHelp(b, 'Private sessions', '#settings-help-btn');
  await b.click('#settings-tab-audio');
  await checkHelp(b, 'Audio settings', '#settings-help-btn');
  await b.click('#settings-tab-video');
  await checkHelp(b, 'Video settings', '#settings-help-btn');
  await b.click('#close-settings-btn');
  await b.click('#accept-btn');
  await checkHelp(b, 'Join a session');
  await b.fill('#accept-code-input', '123-one-two-three');
  await b.click('#accept-connect-btn');
  await b.waitForSelector('#choose-mode');
  await b.click('#invite-btn');
  await b.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
  assert(await b.evaluate(() => document.querySelector('#invite-ui').scrollWidth <= innerWidth));
  await checkHelp(b, 'Invite someone');
  await b.click('#invite-ui .back');
  await a.click('#invite-btn');
  await a.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
  const code = await a.textContent('#invite-code');
  await b.click('#accept-btn');
  await b.fill('#accept-code-input', code);
  await b.click('#accept-connect-btn');
  await b.waitForSelector('#chat-input');
  await checkHelp(b, 'Chat and share');
  await b.fill('#chat-input', '{"type":"disconnect"}');
  await b.press('#chat-input', 'Enter');
  await a.waitForSelector('#chat-messages > div');
  assert.equal(await a.textContent('#chat-messages > div'), '{"type":"disconnect"}');
  await a.setInputFiles('#transfer-file-input', {
    name: 'test.txt',
    mimeType: 'text/plain',
    buffer: Buffer.alloc(48000, 65),
  });
  await b.click('#transfer-list button:has-text("Accept")');
  await b.waitForSelector('#transfer-list a[download]');
  assert.match(await b.innerText('#transfer-list'), /Save it to keep a copy/);
  await a.getByText('Recipient saves separately').waitFor();
  await checkHelp(b, 'File transfers');
  b.once('dialog', dialog => dialog.dismiss());
  await b.getByRole('button', { name: 'Discard' }).click();
  const [download] = await Promise.all([
    b.waitForEvent('download'),
    b.getByRole('link', { name: 'Save to device' }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'test.txt');
  assert.deepEqual(require('node:fs').readFileSync(await download.path()), Buffer.alloc(48000, 65));
  assert(await b.isHidden('#transfer-list-panel'));
  const fileLink = b.locator('#chat-messages a[download]');
  assert.equal(await fileLink.textContent(), 'test.txt');
  const [again] = await Promise.all([b.waitForEvent('download'), fileLink.click()]);
  assert.deepEqual(require('node:fs').readFileSync(await again.path()), Buffer.alloc(48000, 65));
  assert.equal(await fileLink.count(), 1);
  await b.getByRole('button', { name: 'Remove download link for test.txt' }).click();
  assert.equal(await fileLink.count(), 0);
  await checkHelp(b, 'Chat and share');
  await b.click('#help-btn');
  await a.click('#header-video-call-btn');
  await b.click('#accept-call-btn');
  for (const p of [a, b]) {
    await p.waitForFunction(() => document.querySelector('#remote-video').videoWidth > 0);
  }
  assert.deepEqual(await cacheEntries(b), shell);
  await checkHelp(b, 'Call controls');
  await a.click('#hangup-btn');
  await b.waitForSelector('#audio-call-ui', { state: 'hidden' });
  await b.click('#header-audio-call-btn');
  await a.click('#accept-call-btn');
  await b.waitForFunction(() => document.querySelector('#remote-audio').currentTime > 0);
  await a.click('#share-screen-btn');
  await b.waitForFunction(() => document.querySelector('#remote-video').videoWidth > 0);
  await a.click('#share-screen-btn');
  await b.click('#hangup-btn');
  await a.waitForSelector('#audio-call-ui', { state: 'hidden' });
  await b.click('#disconnect-btn');
  await a.waitForSelector('#choose-mode');
  await b.addInitScript(() => {
    window.RTCRtpScriptTransform = undefined;
  });
  await b.reload();
  await a.click('#invite-btn');
  await a.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
  await b.click('#accept-btn');
  await b.fill('#accept-code-input', await a.textContent('#invite-code'));
  await b.click('#accept-connect-btn');
  await b.waitForSelector('#chat-input');
  assert(await b.isDisabled('#header-audio-call-btn'));
  await b.click('#help-btn');
  await b.getByText('Calls unavailable', {exact:true}).waitFor();
  await b.click('#help-close');
  await a.fill('#chat-input', 'second session');
  await a.press('#chat-input', 'Enter');
  await b.waitForSelector('#chat-messages > div');
  assert.equal(await b.textContent('#chat-messages > div'), 'second session');
  await b.setInputFiles('#transfer-file-input', {
    name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('keep me'),
  });
  await a.click('#transfer-list button:has-text("Accept")');
  await a.waitForSelector('#transfer-list a[download]');
  await b.click('#disconnect-btn');
  await a.waitForSelector('#pending-files[open]');
  a.once('dialog', dialog => dialog.dismiss());
  await a.keyboard.press('Escape');
  const [afterDisconnect] = await Promise.all([
    a.waitForEvent('download'),
    a.click('#pending-files a[download]'),
  ]);
  assert.equal(require('node:fs').readFileSync(await afterDisconnect.path(), 'utf8'), 'keep me');
  await a.click('#pending-files-done');
  await a.waitForSelector('#pending-files', { state: 'hidden' });
  assert.deepEqual(errors, []);
});

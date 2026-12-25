const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { fork } = require('node:child_process');
const { chromium } = require('playwright');

test('recover from host, guest and simultaneous refresh without reusing an invite', async (t) => {
  const server = fork('server.js', [], { env: { ...process.env, PORT: '18092' }, silent: true });
  t.after(() => server.kill());
  await once(server.stdout, 'data');
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  t.after(() => browser.close());
  const a = await browser.newPage();
  const b = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const errors = [];
  const bindings = [[], []];
  for (const [index, p] of [a, b].entries()) {
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('websocket', (socket) =>
      socket.on('framesent', ({ payload }) => {
        const message = JSON.parse(payload);
        if (message.bind) bindings[index].push(message.bind);
      }),
    );
    await p.goto('http://localhost:18092/');
  }
  await a.click('#invite-btn');
  await a.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
  await b.click('#accept-btn');
  await b.fill('#accept-code-input', await a.textContent('#invite-code'));
  await b.click('#accept-connect-btn');
  async function send(from, to, text) {
    await from.fill('#chat-input', text);
    await from.press('#chat-input', 'Enter');
    await to.getByText(text, { exact: true }).waitFor();
  }
  await send(a, b, 'before refresh');
  await send(b, a, 'reply');
  await a.setInputFiles('#transfer-file-input', {
    name: 'temporary.txt', mimeType: 'text/plain', buffer: Buffer.from('tab only'),
  });
  await b.click('#transfer-list button:has-text("Accept")');
  await Promise.all([b.waitForEvent('download'), b.click('#transfer-list a[download]')]);
  for (const [i, pages] of [[a], [b], [a, b]].entries()) {
    await Promise.all(pages.map((p) => p.reload()));
    for (const p of [a, b]) {
      await p.locator('#chat-waiting-overlay').waitFor({ state: 'hidden' });
      await p.getByText('before refresh', { exact: true }).waitFor();
      await p.getByText('reply', { exact: true }).waitFor();
      assert.equal(await p.evaluate(() => sessionStorage.getItem('wormhole-v2-reload')), null);
    }
    // The host's refresh preserves the guest's link. The guest's own refresh clears it.
    assert.equal(await b.locator('#chat-messages a[download]').count(), i === 0 ? 1 : 0);
    if (i > 0) assert.doesNotMatch(await b.innerText('#chat-messages'), /temporary.txt/);
    await send(a, b, 'host ' + i);
    await send(b, a, 'guest ' + i);
  }
  assert.deepEqual(bindings[0], bindings[1]);
  assert.equal(new Set(bindings[0]).size, 4);
  await a.click('#header-video-call-btn');
  await b.click('#accept-call-btn');
  await a.waitForFunction(() => document.querySelector('#remote-video').videoWidth > 0);
  await b.reload();
  await b.getByText('before refresh', { exact: true }).waitFor();
  await send(b, a, 'after the call');
  for (const p of [a, b]) {
    assert(await p.isHidden('#audio-call-ui'));
    assert(await p.evaluate(() => document.querySelector('#local-video').srcObject === null));
  }
  await a.click('#disconnect-btn');
  await b.waitForSelector('#choose-mode');
  await Promise.all([a.reload(), b.reload()]);
  for (const p of [a, b]) await p.waitForSelector('#choose-mode');
  assert.equal(bindings[0].length, 5);
  await a.click('#invite-btn');
  await a.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
  await b.click('#accept-btn');
  await b.fill('#accept-code-input', await a.textContent('#invite-code'));
  await b.click('#accept-connect-btn');
  await send(a, b, 'new session');
  assert.equal(await b.locator('#chat-messages > div').count(), 1);
  await b.close();
  await a.click('#cancel-reconnect', { timeout: 25000 });
  await a.waitForSelector('#choose-mode');
  await a.reload();
  await a.waitForSelector('#choose-mode');
  // A stale handoff is consumed without contacting a recovery room.
  await a.evaluate(() =>
    sessionStorage.setItem(
      'wormhole-v2-reload',
      JSON.stringify({
        host: true,
        id: 'A'.repeat(22),
        secret: 'A'.repeat(43),
        until: Date.now() - 1000,
      }),
    ),
  );
  const binds = bindings[0].length;
  await a.reload();
  await a.waitForSelector('#choose-mode');
  assert.equal(bindings[0].length, binds);
  assert.equal(await a.evaluate(() => sessionStorage.getItem('wormhole-v2-reload')), null);
  assert.deepEqual(errors, []);
});

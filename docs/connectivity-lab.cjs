// Copyright (c) 2026 Iapetus Technologies LLC
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Local teaching exercise for the STUN-only 2.0.0 build.
// Run npm ci, npm run build and npx playwright install chromium first.
const { chromium } = require('playwright');
const { fork } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');

async function scenario(browser, relayOnlyIndex) {
  const contexts = [];
  try {
    const pages = [];
    for (let i = 0; i < 2; i++) {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.addInitScript((index) => {
        // This build constructs the data connection first and the call second.
        // Change the browser policy only for the selected connection in this lab.
        window.labPeers = [];
        window.RTCPeerConnection = class extends RTCPeerConnection {
          constructor(config) {
            super(window.labPeers.length === index ? { ...config, iceTransportPolicy: 'relay' } : config);
            const peer = { pc: this, candidates: [] };
            window.labPeers.push(peer);
            this.addEventListener('icecandidate', ({ candidate }) => {
              if (candidate) peer.candidates.push(candidate.type);
            });
          }
        };
      }, relayOnlyIndex);
      await page.goto('http://localhost:18143/');
      pages.push(page);
    }
    const [host, guest] = pages;
    await host.click('#invite-btn');
    await host.waitForFunction(() => document.querySelector('#invite-code').textContent.startsWith('v2.'));
    await guest.click('#accept-btn');
    await guest.fill('#accept-code-input', await host.textContent('#invite-code'));
    await guest.click('#accept-connect-btn');
    async function sendMessage(text) {
      await guest.fill('#chat-input', text);
      await guest.press('#chat-input', 'Enter');
      await host.getByText(text, { exact: true }).waitFor();
    }
    if (relayOnlyIndex !== 0) {
      await sendMessage('Before call');
      await host.click('#header-video-call-btn');
      await guest.click('#accept-call-btn');
    }
    if (relayOnlyIndex === -1) {
      for (const p of pages) await p.waitForFunction(() => document.querySelector('#remote-video').videoWidth > 0);
      console.log('Default policy: chat delivered and both browsers received video.');
      return;
    }
    await Promise.all(pages.map(p => p.waitForFunction(i => {
      const pc = window.labPeers[i]?.pc;
      return !!(pc?.remoteDescription && pc.localDescription);
    }, relayOnlyIndex)));
    // Bound the observation window even when gathering stalls.
    await new Promise(resolve => setTimeout(resolve, 5000));
    for (const p of pages) {
      const result = await p.evaluate(i => {
        const { pc, candidates } = window.labPeers[i];
        return { candidates, connected: pc.connectionState === 'connected' };
      }, relayOnlyIndex);
      assert.deepEqual(result, { candidates: [], connected: false });
    }
    if (relayOnlyIndex === 1) await sendMessage('Chat still works');
    console.log(relayOnlyIndex === 0
      ? 'Relay-only data: both peers received setup descriptions, zero candidates, no data connection.'
      : 'Relay-only call: zero call candidates, no media connection, chat still delivered.');
  } finally {
    await Promise.all(contexts.map(c => c.close()));
  }
}

async function run() {
  const server = fork('server.js', [], {
    cwd: resolve(__dirname, '..'), env: { ...process.env, PORT: '18143' }, silent: true
  });
  let browser;
  try {
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => { throw Error('Could not start the local server on port 18143'); })
    ]);
    browser = await chromium.launch({
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
    });
    for (const index of [-1, 0, 1]) await scenario(browser, index);
  } finally {
    server.kill();
    await browser?.close();
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });

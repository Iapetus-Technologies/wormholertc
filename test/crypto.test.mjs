import test from 'node:test';
import assert from 'node:assert/strict';
import { frameKey } from '../sframe.mjs';
import { hostKey, invite, parseInvite, session } from '../crypto.mjs';

test('RFC 9605 Appendix test vector, suite 0x0005', async () => {
  const hex = (s) => Buffer.from(s, 'hex');
  const base = hex('000102030405060708090a0b0c0d0e0f');
  const pt = hex('64726166742d696574662d736672616d652d656e63');
  const metadata = hex('4945544620534672616d65205747');
  const tx = await frameKey(base, 'encrypt', 0x123);
  const rx = await frameKey(base, 'decrypt', 0x123);
  const ct = await tx.seal(0x4567, pt, metadata);
  assert.equal(
    Buffer.from(ct).toString('hex'),
    '990123456794f509d36e9beacb0e261d99c7d1e972f1fed787d4049f17ca21353c1cc24d56ceabced279',
  );
  assert.deepEqual(Buffer.from((await rx.open(ct, metadata)).plaintext), pt);
  await assert.rejects(rx.open(ct));
  for (const n of [0, 7, 8, 255, 256, 65535, 65536, 16777215]) {
    assert.equal((await rx.open(await tx.seal(n, pt))).counter, n);
  }
  await assert.rejects(tx.seal(16777216, pt));
});

test('reject legacy codes, malformed invitations and incorrect secrets', async () => {
  const token = invite();
  for (const code of ['123-a-b-c', token + '.', token + '=', token.slice(1)])
    assert.throws(() => parseInvite(code));
  const { publicKey, privateKey } = await hostKey();
  const guest = await session(parseInvite(token), publicKey);
  const wrong = parseInvite(token);
  wrong.psk.key[0] ^= 1;
  const host = await session(wrong, publicKey, privateKey, guest.enc);
  await assert.rejects(host.signal.open(await guest.signal.seal('guest')));
});

test('direction, purpose, tamper and replay checks', async () => {
  const token = invite();
  const { publicKey, privateKey } = await hostKey();
  const guest = await session(parseInvite(token), publicKey);
  const host = await session(parseInvite(token), publicKey, privateKey, guest.enc);
  const packet = await guest.data.seal('hello');
  await assert.rejects(guest.data.open(packet));
  await assert.rejects(host.signal.open(packet));
  const modified = packet.slice(0);
  new Uint8Array(modified)[1] ^= 1;
  await assert.rejects(host.data.open(modified));
  assert.equal(await host.data.open(packet), 'hello');
  await assert.rejects(host.data.open(packet));
  assert.deepEqual(await host.media(true, '1', 'audio'), await guest.media(false, '1', 'audio'));
  assert.notDeepEqual(await host.media(true, '1', 'audio'), await host.media(true, '2', 'audio'));
});

test('recovery uses a shared, independent credential and rotates after re-pairing', async () => {
  async function pair(code) {
    const { publicKey, privateKey } = await hostKey();
    const guest = await session(parseInvite(code), publicKey);
    const host = await session(parseInvite(code), publicKey, privateKey, guest.enc);
    assert.deepEqual(guest.recovery, { ...host.recovery, host: false });
    assert.equal(host.recovery.host, true);
    return { host, guest };
  }
  const original = invite();
  const first = await pair(original);
  const { id, secret } = first.host.recovery;
  const ticket = `v2.${id}.${secret}`;
  assert.notEqual(ticket, original);
  const second = await pair(ticket);
  assert.notEqual(second.host.recovery.secret, secret);
  assert.notEqual(second.host.recovery.id, id);
  await assert.rejects(second.host.data.open(await first.guest.data.seal('previous session')));
});

import { CipherSuite, HkdfSha384, Aes256Gcm } from '@hpke/core';
import { MlKem768 } from '@hpke/ml-kem';
import { frameKey } from './sframe.mjs';

const suite = new CipherSuite({ kem: new MlKem768(), kdf: new HkdfSha384(), aead: new Aes256Gcm() });
const utf8 = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const protocol = 'WormholeRTC/2/ML-KEM-768/HKDF-SHA384/AES256GCM';
export function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
export function decode(value, size) {
  if (typeof value !== 'string' || value.length > 64000) throw Error('Invalid field');
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );
  if ((size && bytes.length !== size) || encode(bytes) !== value) throw Error('Invalid encoding');
  return bytes;
}
export function invite() {
  return (
    'v2.' +
    encode(crypto.getRandomValues(new Uint8Array(16))) +
    '.' +
    encode(crypto.getRandomValues(new Uint8Array(32)))
  );
}
export function parseInvite(token) {
  const [version, id, secret, extra] = token.split('.');
  if (version !== 'v2' || extra !== undefined) throw Error('Invalid invitation');
  return { id, psk: { id: decode(id, 16), key: decode(secret, 32) } };
}

// The host is the HPKE recipient. Bind both the invitation and ephemeral
// public key to the PSK context. Use separate exporters for each direction.
export async function hostKey() {
  const pair = await suite.kem.generateKeyPair();
  return {
    privateKey: pair.privateKey,
    publicKey: encode(await suite.kem.serializePublicKey(pair.publicKey)),
  };
}
export async function session({ id, psk }, publicKey, privateKey, enc) {
  const host = !!privateKey;
  const info = await crypto.subtle.digest('SHA-384', utf8.encode(protocol + '/' + id + '/' + publicKey));
  const ctx = host
    ? await suite.createRecipientContext({ recipientKey: privateKey, enc: decode(enc, 1088), psk, info })
    : await suite.createSenderContext({
        recipientPublicKey: await suite.kem.deserializePublicKey(decode(publicKey, 1184)),
        psk,
        info,
      });
  psk.key.fill(0);
  const derive = (out, label) =>
    ctx.export(utf8.encode(protocol + '/' + (out === host ? 'host' : 'guest') + '/' + label), 32);
  async function channel(label) {
    const tx = await frameKey(await derive(true, label), 'encrypt');
    const rx = await frameKey(await derive(false, label), 'decrypt');
    let sent = 0,
      received = 0;
    return {
      seal(value) {
        return tx.seal(sent++, utf8.encode(JSON.stringify(value)));
      },
      async open(data) {
        const { counter, plaintext } = await rx.open(data);
        if (counter !== received++) throw Error('Unexpected record sequence');
        return JSON.parse(decoder.decode(plaintext));
      },
    };
  }
  return {
    enc: host ? undefined : encode(ctx.enc),
    // Separate from the initial invitation and all traffic keys. Both roles
    // derive the same next rendezvous, even if they reload simultaneously.
    recovery: {
      host,
      id: encode(await ctx.export(utf8.encode(protocol + '/resume/id'), 16)),
      secret: encode(await ctx.export(utf8.encode(protocol + '/resume/psk'), 32)),
    },
    signal: await channel('signal'),
    data: await channel('data'),
    media: (out, call, kind) => derive(out, 'media/' + call + '/' + kind),
  };
}

# Wormhole RTC · Migrating a browser chat from P-256 to ML-KEM-768

Engineering case study · Version 2.0.0 development candidate · December 2026

© 2026 Iapetus Technologies LLC

## From P-256 to ML-KEM-768

A guest sends “hello” in a browser chat. Which key protects those five letters? The answer changed the scope of the Wormhole RTC migration.

### Follow the message through version 1

The browsers used PBKDF2 and a short invitation code to encrypt their P-256 public keys. Elliptic-curve Diffie–Hellman (ECDH) then established a key to protect the connection details exchanged through the signaling server.

Once the browsers connected, the chat handler passed “hello” straight to the WebRTC data channel. The browser encrypted it with [DTLS](https://www.rfc-editor.org/rfc/rfc8831.html). The application’s ECDH key never touched the message. Replacing ECDH alone would have changed the setup exchange while leaving chat, files and media on their original paths.

| Path | Version 1 | Version 2.0.0 |
| --- | --- | --- |
| Invitation | Three words plus a public room number | Random 256-bit secret and a separate public locator |
| Signaling | P-256 ECDH and one shared AES key | ML-KEM-768 plus the invitation secret, with a key for each direction |
| Chat and files | WebRTC data channel with DTLS | Authenticated AES-256-GCM records inside the data channel |
| Calls and screen | Browser-managed DTLS-SRTP | Encrypted [SFrame](https://www.rfc-editor.org/rfc/rfc9605.html) media inside the browser transport |

### What changed for long-term privacy?

To protect today’s recorded conversations against future quantum computers, v2 uses a post-quantum key encapsulation mechanism (KEM) to establish secrets. It keeps AES-256-GCM for encryption and SHA-256 for file checks.

> **Migration rule.** Draw a line from each user action to the code that sends its bytes. For every line, identify which key protects the content and where that key came from.

## Give the two browsers distinct roles

With ECDH, both peers contributed a public key. With ML-KEM, the host creates a key pair, the guest encapsulates a secret and the host decapsulates it.

### First, agree on who can join

The 69-character invitation replaces spoken words with a code to copy. The server receives the public room locator. Participants share the secret privately as a pre-shared key (PSK).

| Host browser | Via the signaling server | Guest browser |
| --- | --- | --- |
| Generate a fresh key pair | Encapsulation key **→** · 1,184 bytes | Encapsulate to the host key |
| Decapsulate and check the guest | **←** KEM ciphertext · 1,088 bytes + guest confirmation | Send an encrypted role confirmation |
| Confirm the host role | Host confirmation **→** | Verify before WebRTC setup |

Raw KEM sizes exclude encoding, confirmations and transport headers.

### Bind the exchange to this session

The app uses [Hybrid Public Key Encryption (HPKE)](https://www.rfc-editor.org/rfc/rfc9180.html) in PSK mode. A digest binds the protocol, suite, room and host public key. Encrypted role confirmations prove possession of the session keys. Anyone with an unused invitation can still join.

### Separate the keys by job

HPKE uses HKDF-SHA-384 to export separate secrets for signaling, data and media in each direction. Media labels also identify the call and track kind. The host’s sending key matches the guest’s receiving key. Each direction can start its counter at zero because the keys differ.

> **Standards boundary.** NIST standardized ML-KEM in [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final). The [post-quantum HPKE binding](https://datatracker.ietf.org/doc/draft-ietf-hpke-pq/) is an IETF draft. Here, “hybrid” in HPKE refers to combining public-key and symmetric encryption. This application uses ML-KEM alone as its KEM.

## Measure one encrypted message

Run both roles in one Node.js process to measure the application record before WebRTC adds its own overhead.

With Node.js 22, run `npm ci` in the v2 project root. Save this as `example.mjs` beside `crypto.mjs` and run `node example.mjs`.

```js
import { invite, parseInvite, hostKey, session } from './crypto.mjs';
const token = invite();
const { publicKey, privateKey } = await hostKey();
const guest = await session(parseInvite(token), publicKey);
const host = await session(parseInvite(token), publicKey,
                           privateKey, guest.enc);
const message = { type: 'chat', text: 'hello' };
const record = await guest.data.seal(message);
console.log(Buffer.byteLength(JSON.stringify(message)));
console.log(record.byteLength);
console.log((await host.data.open(record)).text);
```

**30 bytes** of UTF-8 JSON + **1 byte** for the initial header + **16 bytes** for the authentication tag = **47 bytes** in the first record.

### Read the result

This exercise skips the network and role confirmations. The program prints **30**, **47** and **hello**. The JSON wrapper accounts for 25 bytes. The header grows as the counter increases. The 1,088-byte KEM ciphertext is sent once at setup.

### Verify the boundaries

Run `node --test test/crypto.test.mjs` to check wrong secrets, tampering, replay and key separation. Install Chromium with `npx playwright install chromium` and run `npm test` to include browser pairing, file transfers and calls.

> **Scope.** Version 2 requires post-quantum key establishment for application content. TLS and WebRTC negotiate independently. Independent review of this protocol is still pending.

## Reproduction notes

The v1 baseline is [commit 4759f65](https://github.com/reiddotcarlisle/wormholertc/tree/4759f653929d32d9e62e06e24c358607a68b1ede). The v2 example uses the [session module](../crypto.mjs), [record format](../sframe.mjs) and [browser connection state machine](../wormhole-rtc.js). The [security model](../SECUREMODE.md) documents deployment assumptions and remaining limitations.

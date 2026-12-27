# Wormhole RTC 2.0.0 security model

All sessions use one application protocol. The application rejects v1 invitations and has no classical public-key fallback. This implementation is experimental pending independent review.

## Trust and pairing

Send the entire invitation through a private, authenticated channel. Anyone who obtains it before use can join as your peer. There is no account or verified identity. Clearing the displayed code does not remove copies from the clipboard or the sharing channel.

The format is `v2.<locator>.<secret>`. Both fields are canonical base64url of independent random values from Web Crypto. The locator is 16 bytes and the pre-shared key (PSK) is 32 bytes. The relay binds one host and one guest at `/v2` using only the locator and role. It forwards live messages and discards the room on disconnect or after five minutes. The host consumes the invitation after one attempt. The relay keeps no history of spent tokens.

## Session establishment

1. The host generates an ephemeral [ML-KEM-768](https://csrc.nist.gov/pubs/fips/203/final) key pair. The guest encapsulates to its public key using [HPKE](https://www.rfc-editor.org/rfc/rfc9180.html) PSK mode with HKDF-SHA384 and AES-256-GCM. The PSK identifier is the locator. The HPKE info digest binds the protocol and suite, locator and public key. [Post-quantum HPKE](https://datatracker.ietf.org/doc/draft-ietf-hpke-pq/) is still an IETF draft.
2. The guest returns the encapsulation and encrypted role confirmation. The host verifies it and returns its own. Each peer requires confirmation before processing WebRTC setup messages. Exporters separate directions, signaling, data and media. See [crypto.mjs](crypto.mjs) and [wormhole-rtc.js](wormhole-rtc.js).
3. Encrypted signaling covers SDP including transport fingerprints and ICE candidates. Once the data channel opens, the relay connection closes. Typed chat, file metadata and chunks, acknowledgements, disconnects, call controls and call signaling all use authenticated records. SHA-256 remains a whole-file checksum.

## Browser storage and offline startup

The Progressive Web App (PWA) uses the same storage rules in a browser tab and an installed window. The browser can register the service worker during an ordinary visit, even if you never install an icon. Standalone launches open `/` without an invitation.

| Location | What can remain | How to manage it |
|---|---|---|
| Browser Cache Storage | Public HTML, CSS, scripts, fonts, images, manifest and license. These files can survive closing the app and reveal that the site was used. | Clear site data for this origin to remove the offline copy. The next online visit can recreate it. |
| Tab session storage | A recovery credential and up to 100 recent text messages when leaving a connected page. Same-origin scripts can read them. | Choose **Disconnect** before leaving. The 45-second recovery window limits reuse. It does not guarantee deletion at 45 seconds. |
| Clipboard, sharing apps and downloads | Copied invitations and files you save, subject to the device and other apps’ settings. | Clear or delete these copies separately. Disconnecting leaves them in place. |

### How the offline cache is limited

[`scripts/build.js`](scripts/build.js) lists the public files and embeds each file’s SHA-256 digest in the generated worker. [The service worker](scripts/service-worker.js) fetches those files without credentials during installation. A redirect, missing file or integrity mismatch prevents the new worker from installing. The existing active version can continue serving its files.

Only exact, listed GET URLs qualify for cached responses. Query variants, range requests, `/status`, `/api/status` and arbitrary URLs bypass this cache. Runtime requests never add entries. Invitations, recovery secrets, traffic keys, messages, transferred files, media and WebSocket signaling stay out of it. The server’s HTTP `Cache-Control: no-store` header and the worker’s explicit Cache Storage writes are separate mechanisms.

The worker waits for existing clients to close before activation, then removes older caches with the `wormhole-rtc-shell-` prefix. Until then, a tab may run an older build. The digests detect mismatched files during installation. A compromised origin could replace both the worker and the digests, and same-origin scripts can modify Cache Storage. Serve only trusted content on the app origin.

## Refresh recovery

After pairing, each browser derives the same next room ID and recovery secret with separate HPKE exporter labels. Neither is the original invitation. If the channel closes unexpectedly, the remaining tab waits up to 45 seconds. Either role may arrive first in a separate recovery room. The peers repeat the ephemeral ML-KEM exchange and mutual confirmation before restoring chat, with new traffic keys, counters and recovery credentials. Explicit Disconnect and local authentication failures end the session.

On page hide, the tab attempts to save its recovery credential and up to 100 recent text messages in [sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage). These values are readable by same-origin code. The next app load removes the entry and accepts it only for a timely reload. Expiry limits use, not physical storage time. Navigating away may leave the entry until the app loads again or the tab session ends. Use **Disconnect** before leaving a shared device. No file content, original invitation or traffic keys are saved. The server receives the new public locator and role, never the recovery secret or transcript.

Recovery requires both peers to run the updated client and reach the signaling service. Disabled storage, abrupt browser termination, an unavailable peer or a network that blocks WebRTC can prevent restoration. Calls, screen capture and incomplete transfers must be restarted. Messages in flight may be lost.

## Record and media protection

[sframe.mjs](sframe.mjs) implements [RFC 9605](https://www.rfc-editor.org/rfc/rfc9605.html) AES-256-GCM suite 0x0005 with HKDF-SHA512. Key ID zero is scoped to each separate key context. The app also uses this frame format for ordered signaling and data with strict sequence checks. Counters stop before 2²⁴ records per key. Start a fresh session or call when that limit is reached.

Calls require [WebRTC encoded transforms](https://www.w3.org/TR/webrtc-encoded-transform/). Each call uses fresh random identifiers from both endpoints and separate directional audio and video keys. A [worker](media-worker.js) preserves counters across track replacements including screen sharing. A 128-frame replay window accommodates reordering. Authentication errors end the call. Browsers without transforms can exchange chat and files only.

## Limits

- Browsers still negotiate HTTPS/WSS, DTLS and SRTP. Application encryption cannot force post-quantum transport or certificates. Signaling operators can observe connections, timing and sizes or deny service. STUN services and peers can observe network addresses.
- Trust the origin, delivered JavaScript, local device and peer. A compromised origin can replace the client. JavaScript cannot guarantee memory erasure. There is no ongoing ratchet or recovery from endpoint compromise.
- The protocol integration and frame implementation have not been independently audited. Local tests do not establish production readiness. Review providers, key handling, deployment and codec compatibility before sensitive use.

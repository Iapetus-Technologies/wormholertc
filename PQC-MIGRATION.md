# Post-quantum migration plan

> Historical context for v1. See the [2.0.0 implementation and remaining limits](SECUREMODE.md). File and line references use the v1 revision. Run `git show 4759f65:index-ui.js` to inspect a file at that revision.

Static review of commit `4759f65`. This is a proposed breaking protocol change. No deployed endpoint, browser build or cryptographic implementation was tested.

**Release decision.** Replace P-256 with ephemeral ML-KEM-768 and authenticate the session with a one-time, randomly generated 256-bit invitation secret. Protect every application payload with keys from that session. Keep AES-256-GCM for message encryption. Changing the key exchange alone would leave chat, files and media outside the new protection.

Track two milestones separately.

1. **Application protection** requires post-quantum key establishment and authenticated encryption for setup, chat, files, controls and media. No classical public-key fallback. Unsupported features stay disabled.
2. **Entire stack** also requires verified post-quantum negotiation and authentication for code delivery, HTTPS/WSS, WebRTC transports and any infrastructure hops. The current browser application cannot enforce that policy by itself. If every layer is mandatory, keep general release blocked until milestone 2 passes.

## Findings in the shipping path

| Priority | Evidence | Consequence and action |
|---|---|---|
| Immediate | UI callbacks (`index-ui.js:246`) and appendLog (`index-ui.js:102`) append remote messages to the protocol log using innerHTML. `index.html:10` runs a third-party CDN script. | Peer content reaches an HTML sink and external code runs with page privileges. Render log events with textContent, omit message bodies, compile CSS locally and enforce a restrictive CSP before entrusting this page with session secrets. |
| Immediate | `crypto.js:70` logs full encrypted envelopes and diagnostic digests. `server.js:109` logs mailbox identifiers. | Remove payload and identifier logging. Retain aggregate outcomes only. Verify console, UI log and server output using synthetic sessions. |
| High | Generator (`wormhole-rtc.js:10`) uses Math.random for a public three-digit mailbox and three words (`index-ui.js:240`). Sender (`sender.js:44`) and receiver (`receiver.js:44`) use PBKDF2-SHA-256 with 100,000 iterations and reversed code components as salt to encrypt public JWKs. | This is password-derived encryption, not a password-authenticated key exchange (PAKE). The short code is the authentication secret. Replace the invitation format and both implementations together. |
| High | Sender (`sender.js:78`) and receiver (`receiver.js:76`) directly derive one AES-256-GCM key from P-256 ECDH. `crypto.js:93` uses random 12-byte IVs. | The live exchange bypasses the ECDH helpers. Both directions share a signaling key without explicit transcript confirmation, authenticated sequence numbers or replay tracking. Replace both call sites with one session module. |
| High | Data channel (`sender.js:143`), receiver (`receiver.js:128`), disconnect (`index-ui.js:171`), chat (`index-ui.js:361`), file protocol (`index-ui.js:432`) and call controls (`index-ui.js:1460`) send application data over WebRTC. | The initial key covers mailbox SDP and ICE only. Browser DTLS protects the data channel. SHA-256 at file send and completion is a checksum. Authenticate the expected digest, metadata and chunks together with their transfer context. |
| High | Call setup (`index-ui.js:1531`) and screen sharing (`index-ui.js:1403`) use a separate peer connection. [SECUREMODE.md](SECUREMODE.md) describes transforms absent from runtime JS. | Audio, camera and screen frames rely on DTLS-SRTP. Encrypt encoded media independently of call signaling. |
| High | Relay (`server.js:93`) accepts multiple clients and replays buffered records to new binds, with no mailbox TTL or byte budget in that path. | Enforce bounded two-party sessions and expiry. Treat delivery, ordering and peer identity as untrusted even with those limits. |

## Implementation order and acceptance criteria

### 1. Fix the page and establish tests

Address both immediate findings first. Separate protocol events from peer content. Render chat as text and dispatch typed controls only after authentication. Replace the placeholder npm test command with unit tests and two-browser integration tests against an ephemeral relay. Capture baseline chat, file, reconnect, call and screen-share behavior. Verify markup displays as literal text and no content enters logs.

### 2. Select and review the protocol before implementation

- Preserve accountless pairing. Generate independent 16-byte public mailbox IDs and 32-byte private secrets with crypto.getRandomValues. Encode as a versioned, canonical base64url token for copy/paste or local QR display. Replace legacy normalization (`utils.js:15`) with strict parsing that preserves case. Send only the public ID at bind. Keep secrets out of URLs, telemetry, persistent storage and relay messages. Clear UI and memory references on completion, cancellation or timeout.
- Share the invitation over a confidential, authenticated channel. Possession authenticates the peer, without proving a named identity. A leaked unused invitation permits impersonation. If spoken short codes are mandatory, defer that mode pending a reviewed post-quantum PAKE. Do not derive this secret from words.
- Select a maintained, independently reviewed authenticated key exchange supporting a high-entropy pre-shared secret and ephemeral [ML-KEM-768](https://csrc.nist.gov/pubs/fips/203/final). Follow [NIST SP 800-227](https://csrc.nist.gov/pubs/sp/800/227/final). ML-KEM establishes a secret and provides no peer identity on its own. No application signing keys exist today. Reserve [ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) for a future identity or signed-client design with an independently trusted verification key.
- Prototype native Web Crypto operations on each supported browser and a pinned, locally bundled, audited provider if needed. Verify key generation, export/import, encapsulation and decapsulation across providers with standard vectors. Measure handshake bytes, mobile latency and memory. Record provider versions, audit scope, update process and browser results.
- **Gate** — approve a named protocol, implementation, wire specification, key schedule and independent review before shipping. The requirements below are not a custom construction. If a suitable implementation cannot be validated, block release. Primitive support alone is insufficient.

### 3. Replace the mailbox exchange

Implement one serialized state machine shared by sender.js and receiver.js. The initiator creates a fresh ephemeral encapsulation key pair, the responder encapsulates, and the initiator decapsulates. Require the selected protocol to authenticate both roles and bind the version, suite, mailbox, fresh session context, public key, ciphertext and capabilities into its transcript. Require mutual key confirmation before processing SDP or ICE. Authenticate complete SDP including DTLS fingerprints and all renegotiations.

Use the protocol's exporter with separate labels for direction, purpose and epoch. Prefer HKDF-SHA-384 where the profile allows. Keep traffic keys nonextractable where supported. Release ephemeral secrets promptly and terminate workers on teardown. JavaScript cannot guarantee memory erasure.

Version the relay namespace. Bound record sizes, queued bytes, message count and lifetime, reject third binds, expire consumed mailboxes and rate-limit creation. Serialize asynchronous processing, bound early ICE buffering and terminate on invalid state or confirmation failure. Require a new invitation after failure. Test simultaneous events, delayed joins, wrong secrets, duplicate records, mixed versions, timeout and reconnect. No failure may start legacy negotiation.

### 4. Cover data and controls

Expose only an authenticated send/receive wrapper to index-ui.js. Remove raw channel access including the disconnect bypass. Use an established record layer with AES-256-GCM, 128-bit tags and unique 96-bit nonces per key. Require per-direction counters, key usage limits and rekey or close before exhaustion. Authenticate version, session, direction, epoch, sequence and message type. Reject repeated or invalid records before UI dispatch. Queue async operations in order and preserve backpressure.

Bind transfer ID, chunk index, total length and final checksum to the authenticated transfer. Keep SHA-256 for file comparison. Use random transfer IDs. Test empty, concurrent, cancelled and large transfers, altered metadata, truncated streams, replay and chat resembling control JSON. Inspect synthetic traffic at the data-channel boundary to verify that no plaintext or unauthenticated controls pass.

### 5. Cover media

Use [WebRTC Encoded Transform](https://www.w3.org/TR/webrtc-encoded-transform/) workers with a reviewed [SFrame](https://www.rfc-editor.org/rfc/rfc9605.html) implementation supporting AES-256-GCM. Export separate media keys per call, sender, stream and epoch. Install both transforms before enabling tracks. Preserve nonce uniqueness across track replacement, simulcast and worker restarts. Fail closed on missing support, transform errors or lost key state.

Test audio, video, screen sharing, switching devices, renegotiation, loss, reordering and hangup across the browser matrix. Verify the first frame and every replacement track are protected. Measure frame drops and latency. Disable affected calls before capture if either endpoint lacks support. Never label a transport-only call as protected by this protocol.

### 6. Verify infrastructure and cut over

`server.js:11` creates HTTP and WS listeners. Azure deployment (`scripts/deploy-azure.sh`) references an HTTPS endpoint. Inventory actual TLS termination, origin links, certificates and any STUN/TURN services. Require secure contexts and HTTPS/WSS in production. Verify negotiated key exchange and certificate authentication separately at each hop. A hybrid exchange still contains a classical component and does not meet a literal PQ-only policy.

[WebRTC data channels](https://www.rfc-editor.org/rfc/rfc8831.html) and [browser peer connections](https://www.w3.org/TR/webrtc/) retain browser-managed security. Record evidence for each client and transport. Mark unobservable or unsupported algorithms as unverified. If strict enforcement is required, evaluate a controlled client and transport stack with independently authenticated distribution. A compromised origin can replace browser JavaScript. Application encryption also leaves traffic timing, sizes and network metadata visible.

Pilot v2 on an isolated deployment. Publish the tested feature matrix and exact protection scope in README.md and SECUREMODE.md. Require cross-browser interoperability, independent review, passing negative tests and verified absence of legacy fallback. Retire v1 mailboxes, cached clients, word-code generation, duplicated PBKDF2/ECDH logic and obsolete self-tests. Roll back by disabling affected features or restoring a previously approved v2 build. Previously recorded sessions cannot be upgraded retroactively.

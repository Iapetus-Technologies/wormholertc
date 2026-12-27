# Wormhole RTC roadmap

**27 December 2026 · Iapetus Technologies LLC**

## Decision

Keep the v2 protections on for everyone. **Go Secure is deferred, with no target release.** The current build already encrypts application content by default. An extra button would be useful only if it delivered a measurable improvement such as independent peer verification. There is no downgrade to a weaker application protocol.

The [product whitepaper and installation guide](docs/Wormhole-RTC-2.0.0.pdf) covers the working product. See the [security model](SECUREMODE.md) for protocol details and [original migration review](PQC-MIGRATION.md) for the v1 baseline.

## 2.0.0 delivery status

**Core features implemented and locally tested. Release and independent assurance remain open.** The review snapshot of GitHub main was `1d2527e` (v1). A version in package.json does not establish that a release was published or a production site upgraded.

| Area | Evidence at review | Remaining work |
|---|---|---|
| Pairing and chat | Local v2-only pairing, typed messages, disconnect and reconnect passed. Chromium exchanged chat with Firefox and WebKit. | Verify real phones, narrow screens with the keyboard open, app switching and network changes. |
| Files and calls | Chromium tests covered a multi-chunk transfer, video, audio, screen sharing and disabled calls without encoded transforms. | Exercise real devices, camera switching, long sessions, interrupted transfers and multiple codecs. |
| Encryption | A published SFrame vector and tests for wrong secrets, malformed tokens, tampering, replay and key separation passed. | Obtain independent review of the full handshake, dependencies, frame code and key handling before sensitive production use. |
| Distribution | Local build, workflow lint, release simulation, checksum and extracted package smoke test passed. | Review the pending changes, publish through the main-branch workflow, then verify the actual GitHub release and installed version. |

## Security comparison

The final column is a proposal. Every proposed enhancement inherits the current baseline.

| Capability | v1 baseline | v2 default | Deferred Go Secure |
|---|---|---|---|
| Pairing | Short word code and PBKDF2 | Random 256-bit invitation secret, five-minute rendezvous | Confirm both participants independently of invitation possession |
| Application key establishment | P-256 ECDH | Ephemeral ML-KEM-768 with HPKE PSK mode and mutual confirmation | Fresh exchange bound to the existing session and both parties' consent |
| Chat, control and files | Browser data-channel encryption | Directional AES-256-GCM records inside the data channel | Retain protections and rotate keys during the session |
| Voice, video and screen | Browser DTLS-SRTP | Additional encrypted SFrame media on supported browsers, otherwise calls disabled | Rotate media keys without transmitting unprotected frames |
| Replay protection | Browser transport protections | Strict sequence checks for records and a 128-frame media replay window | Maintain checks across key changes and reject retired keys |
| File details | Peer sees offer details | Encrypted in transit, recipient sees name, size and type before acceptance | Offer limited details first, then disclose metadata after consent |
| Peer identity | No independent check | Verifies possession of the invitation | Compare a session-specific code or QR through an independent trusted channel |
| Key lifetime | Session based | Separate direction and purpose keys, fresh call contexts and a hard record limit | Time- and volume-based rotation, with recovery after compromise subject to review |
| Browser TLS | Deployment dependent | Deployment dependent | Track separately and report only observed negotiation |

## Next work, in order

1. **Validate the release.** Repeat `npm ci`, `npx playwright install --with-deps chromium` and `npm test` on a clean runner. Check package contents, notices, SHA-256 manifest, fresh installation and the version at `/api/status`. Document a rollback that preserves the v2 protocol.
2. **Validate hosting.** Choose managed HTTPS or a reverse proxy with automated certificate renewal. Confirm HTTPS redirects, WSS upgrades at `/v2`, proxy headers, restricted backend access and renewal monitoring. Test which TLS group and certificate chain are actually negotiated. Hybrid TLS still includes classical cryptography. Do not claim a PQ-only transport based on TLS 1.3 or the application's ML-KEM label.
3. **Improve reliability and accessibility.** Prioritize mobile audio, backgrounding, screen readers, keyboard use, permissions and transfers under memory pressure. Test direct connections on restrictive networks before adding optional TURN support. Document relay cost, privacy and retention implications first.
4. **Review security and operational controls.** Assess origin integrity, abuse controls, metadata exposure, logs and status endpoint access. Publish supported browser and deployment configurations with their test dates. Resolve material findings before recommending high-risk use.

## Cloud connectivity backlog

The [cloud chapter](docs/Cloud-deployment.md) and [local experiment](docs/connectivity-lab.cjs) distinguish a reachable website from a working peer route. These items are independent of Go Secure. They are proposed work, without a release date.

| Priority | Work | Verification |
|---|---|---|
| Before Azure deployment | Correct the ZIP working directory in `scripts/deploy-azure.sh`. Stage only intended files and choose a supported build and dependency installation strategy. | Inspect the archive root for server.js, package files, HTML and dist. Start from a clean staging deployment, check HTTPS and WSS, then pair two clients. |
| Before scaling out | Keep one signaling process until room routing or shared state and forwarding are implemented. | Two browsers routed to separate workers can bind the same room, exchange records and clean up after expiry or disconnect. |
| For restrictive networks | Add a server setting for TURN fallback, **off by default**. Apply it to both data and calls. With TURN enabled, prefer direct connections. Decide on managed or self-hosted TURN, region coverage, spending limits and privacy terms. Add short-lived, scoped relay access and shared ICE configuration for data and calls. | With the setting unset or disabled, verify no TURN credentials are issued and blocked direct connections fail without relaying. With TURN enabled, verify direct connections still work and force relay-only in staging. Verify a relay candidate is selected on each connection and confirm file integrity, bidirectional media and screen sharing. Test credential renewal, expiry, abuse controls and relay outage. |
| Diagnostics and recovery | Distinguish signaling, ICE, browser support and permission failures. Design reconnect or ICE restart after network changes, accounting for the closed pairing socket. | Repeat across home Wi-Fi, mobile data, VPN and approved enterprise networks. Record path types and outcomes without IPs, credentials or raw session descriptions. |

## Progressive Web App (PWA)

The [installable app](README.md#install-as-an-app) includes a standalone manifest, icons, offline startup and versioned caching of public assets. New pairings and reconnections require the signaling server. Updates wait for existing windows to close.

Chromium reported no installability errors. [Offline tests](test/pwa.test.js) cover launch and online recovery. The [conversation test](test/browser.test.js) compares cached URLs before pairing and during a call after chat and file transfer. See [browser storage boundaries](SECUREMODE.md#browser-storage-and-offline-startup) and [deployment checks](docs/Cloud-deployment.md#deploy-and-verify-the-pwa).

Remaining checks on physical devices include desktop and mobile installation, offline launch, returning online and updating after a call. Verify background behavior separately because mobile operating systems may suspend calls.

## Go Secure backlog

Revisit only when users need to verify who joined, limit key lifetime in extended sessions or control disclosure of file details. No feature below is a requirement for the current v2 pairing flow.

| Order | Proposed work | Acceptance criteria |
|---|---|---|
| 1 | Mutual activation and identity check | Both peers consent, establish fresh keys and compare an authenticated session code through a separate trusted channel. Refusal, mismatch or timeout never displays a verified state. |
| 2 | Rotation and downgrade controls | Bind new keys to the session and key generation. Test loss, concurrent changes, replay and interrupted rotation. Pause or end protected traffic on failure. Require explicit agreement to leave verified mode. |
| 3 | File privacy and session details | Minimize pre-approval metadata, quarantine integrity failures and show peer verification, last rotation and transport evidence separately. Label unavailable evidence as unknown. |
| 4 | Compromise recovery research | Select an independently reviewed ratcheting protocol and validate recovery after a fresh uncompromised exchange. Scheduled key rotation alone does not demonstrate recovery. |

Neither mode can protect a compromised browser, prevent an authorized recipient from recording content or hide all network metadata. Identity checks also depend on the integrity of the independent channel.

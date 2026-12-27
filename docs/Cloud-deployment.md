# Wormhole RTC · Cloud deployment and connectivity

Version 2.0.0 development candidate · December 2026 · © 2026 Iapetus Technologies LLC

## Both people can reach the site. Can they reach each other?

A traveler on hotel Wi-Fi and a colleague behind a firewall can both open the site. Their browsers still need a route to each other.

01   Open and pair Browser A ↔ Cloud app ↔ Browser B

02   Chat and files Browser A ↔ Direct data ↔ Browser B

03   Voice and video Browser A ↔ Direct media ↔ Browser B

Version 2 closes the pairing socket when the data channel opens. Calls use a second WebRTC connection.

### Choose where the app runs

On a virtual machine, run Node.js behind a reverse proxy such as Caddy. On a managed host such as Azure App Service, use the platform’s HTTPS endpoint and enable WebSockets. Deploy the v2 build with browser assets and dependencies. Start it with `node server.js` and keep the backend port private.

### Keep both participants in the same room

Forward the WebSocket upgrade at `/v2`. Preserve the public Host and set `X-Forwarded-Proto` to `https` at the trusted proxy. Allow five minutes for pairing. Start with one Node process. Each process stores its own rooms, so ordinary per-user session affinity can put two people in different rooms.

### Choose a region for the right reason

Hosting the app near users can speed up page loads and pairing. Once connected, the direct route between the two networks determines call quality. If you add a relay, its location and transit links will also matter.

> **Before scaling out**   Route both sockets by room or add a shared room registry and cross-instance message forwarding. Test with two independent clients.

## Where a direct connection can fail

A home router, mobile carrier and corporate VPN can each change which addresses a browser can reach. The result depends on both ends of the conversation.

### How browsers find a route

Network address translation (NAT) lets devices share a public address. A STUN server tells a browser which address and port it sees. The browser offers possible routes, called candidates, and [Interactive Connectivity Establishment (ICE)](https://www.rfc-editor.org/rfc/rfc8445.html) tests candidate pairs. A working STUN response alone cannot guarantee that the peer can send packets back.

| Example pairing | What may happen | What to check |
| --- | --- | --- |
| Two people on one Wi-Fi network | A local path can work even without public address discovery. | Guest networks can isolate devices on the same Wi-Fi. |
| Two homes on different providers | Direct connectivity often works if both routers permit the traffic. | Check whether both browsers gather candidates and select a pair. |
| Mobile data and hotel Wi-Fi | Carrier-grade NAT, multiple routers or restrictive filtering may prevent a direct route. | Try a second approved network. A change in outcome helps isolate the cause. |
| Managed laptop on a VPN | Web pages may work while a proxy blocks WebSockets or policy restricts UDP and WebRTC. | Ask the administrator which services are permitted. A relay cannot override policy. |

### What the current build can do

Both the data connection in `wormhole-rtc.js` and the call connection in `index-ui.js` use `stun:stun.l.google.com:19302`. This is an external address-discovery dependency. Neither connection has a TURN relay configured.

> **Operator guidance**   Opening more ports on the web server will not create a relay. Users should leave their firewalls enabled and follow their organization’s network policy.

## When the service needs a relay

A [TURN server](https://www.rfc-editor.org/rfc/rfc8656.html) gives browsers another route. When direct checks fail, ICE can select a relay candidate and send encrypted traffic through that server.

Browser A (encrypt) ↔ TURN service (forward) ↔ Browser B (decrypt)

### What the operator supplies

Choose a managed TURN service or run [coturn](https://github.com/coturn/coturn/wiki/turnserver) on infrastructure with a reachable public address. A typical installation offers TURN over UDP and TCP on port 3478 and TURN over TLS on TCP 5349. For self-hosting, also allow the configured UDP relay port range and verify that the server advertises reachable relay addresses.

Some providers offer TURN over TLS on TCP 443. This needs a compatible listener and a valid certificate. An ordinary HTTPS reverse proxy cannot serve TURN by forwarding a URL. A network that permits only HTTP traffic may still reject it.

### What the application needs

Issue short-lived credentials to authorized sessions with quotas and rate limits. Keep provider secrets on the server. Use a shared [ICE configuration](https://webrtc.org/getting-started/turn-server) for both peer connections. Plan how a call started long after pairing obtains fresh credentials. The original pairing socket has already closed.

Limit relay use to approved destinations. Reject anonymous allocations and block access to private infrastructure and cloud metadata services. Monitor allocation failures and bandwidth without storing credentials.

### What changes for privacy and cost

Keep application encryption active on relayed paths. A relay sees network addresses, packet timing and volume. Review provider locations, logging and retention. Budget for traffic in both directions, especially video, screen sharing and large files.

> **Capacity example**   If each peer sends 1 Mbit/s through one relay for an hour, the relay sends about 0.9 GB and receives another 0.9 GB, before overhead. Check how the provider meters traffic.

## Test the paths separately

Start with two browsers on one machine. Repeat on separate networks before promising connectivity to remote users.

### A controlled failure in Chromium

Two local browsers used simulated cameras. Setting `iceTransportPolicy` to `relay` disabled direct routes for one connection type at a time. With the v2 build and Playwright Chromium installed, run `node docs/connectivity-lab.cjs`.

| Browser policy | Observed result | What it demonstrates |
| --- | --- | --- |
| Default for both | Chat arrived and each browser received video. | The local direct path worked. |
| Relay only for data | Both browsers received the setup descriptions. No data channel opened. | Successful signaling can coexist with a failed data path. |
| Relay only for calls | No media path opened. Another chat message arrived. | Working chat does not establish that calls will connect. |

Both relay-only trials produced zero candidates in the five seconds after description exchange. This simulates an unavailable route. It does not measure a cloud provider, firewall or live TURN service.

### Repeat with real participants

Test home broadband against mobile data, then an approved workplace network. Check HTTPS, the `/v2` upgrade and pairing. Send a file and save it. Verify two-way sound, video and screen sharing on supported devices. Repeat after switching networks.

Use browser diagnostics or [WebRTC statistics](https://www.w3.org/TR/webrtc-stats/) to identify the selected candidate pair for data and media separately. Record route types and outcomes. Omit IP addresses, invitation codes, credentials and raw session descriptions.

> **After adding TURN**   Repeat both relay-only trials. Require a selected relay path and successful content delivery. Restore normal ICE policy and check that direct connections still work.

## Deploy and verify the PWA

Wormhole RTC is a Progressive Web App (PWA). A cached home screen can open even during a service outage. Monitor the live service and test a new pairing to verify availability.

### Publish one complete build

1. Run `npm ci` and `npm run build` with Node.js 22 and development dependencies, or use a complete prebuilt release. Rebuild after changing any public file in the list in [scripts/build.js](../scripts/build.js).
2. Serve the app at the root of a dedicated HTTPS origin. The Node server exposes `dist/sw.js` at `/sw.js`. Keep that URL stable and serve JavaScript directly. Serve `/assets/manifest.webmanifest`, the icons, `/app.css`, `/` and the matching `/dist/` files from the same origin.
3. Publish these files together. Allow credential-free reads of the public shell. Avoid login redirects, HTML injection, automatic minification or other changes to the response body. The worker verifies each file against its build-time digest. Missing or mismatched assets prevent installation.
4. Preserve the server’s cache headers and avoid stale proxy copies of `/sw.js`. A waiting update activates after all clients using the old worker close. Older Wormhole caches are then removed. For rollback, deploy a complete known-good build and allow the same update cycle.

### Check the release in a fresh browser profile

| Check | Expected result |
|---|---|
| Open the site online and inspect the manifest and worker. | The manifest starts at `/`, icons load and the worker activates with root scope. Install from the browser menu where supported. |
| Close the app, go offline and reopen it. | The home screen explains why pairing is disabled. Returning online enables the controls. Verify pairing with a second browser. |
| Inspect Cache Storage before and after chat, file transfer and a call. | The `wormhole-rtc-shell-` cache contains only the listed public URLs. No query variants, status responses, invitations or conversation data appear. Check [refresh recovery](../SECUREMODE.md#refresh-recovery) separately in tab session storage. |
| Deploy a changed build during a call and trigger an update check. | The call continues on the active build. After the session, close all app windows and tabs, allow activation to finish and reopen. Verify the new build and removal of the old cache. |

Run `npm test` with Chromium installed for local coverage. If an update fails, inspect worker installation errors and compare the response bodies with the deployed build. A working cached page can mask a failed update. Test in a fresh profile before clearing site data on a user’s device.

## Run the local experiment

From the v2 source root with Node.js 22 and port 18143 available, run the following commands.

```sh
npm ci
npm run build
npx playwright install chromium
node docs/connectivity-lab.cjs
```

The [experiment](connectivity-lab.cjs) launches a temporary Node server and two Chromium contexts per scenario. Run it on a trusted development network. The app can contact its configured public STUN service. The lab prints outcomes without logging addresses or invitation codes. It assumes that the data connection is created first and the call connection second. Its negative assertions describe the current STUN-only build. Change those expectations when testing an actual TURN integration.

See the [roadmap](../ROADMAP.md) for the Azure packaging issue, scaling prerequisites and planned relay tests.

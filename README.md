# Wormhole RTC 2.0.0

One-to-one chat, file transfers, audio, video and screen sharing over WebRTC. No account required.

> [!IMPORTANT]
> **Breaking change in 2.0.0.** Both browsers and the signaling server must use v2. The new protocol uses ML-KEM-768 for post-quantum key establishment and rejects v1 word codes. There is no v1 fallback. [Follow the upgrade steps](#upgrading-from-v1) before replacing a running installation.

**Receiving a file?** Accept the transfer, then choose **Save to device** before refreshing or closing the tab. Check your browser’s downloads or the folder you chose. Select the filename in chat to download again until you refresh, disconnect or remove the link.

[Product whitepaper and installation guide (PDF)](docs/Wormhole-RTC-2.0.0.pdf) · [Roadmap](ROADMAP.md)

For engineers, [From P-256 to ML-KEM-768](docs/PQC-case-study.md) traces the migration and includes a runnable example. [Download the standalone case study (PDF)](docs/PQC-case-study.pdf).

Read the [v2 security model](SECUREMODE.md) and [migration review](PQC-MIGRATION.md) before deployment.

## Install as an app

Wormhole RTC is a Progressive Web App (PWA). It can run in a standalone window or a regular browser tab. Both use the same direct WebRTC connections and the same rules for local storage.

Open the HTTPS site in a supported browser and choose **Install app** from the browser menu. On iPhone or iPad, use Safari’s **Share → Add to Home Screen**. Installation is optional.

Once the browser has saved the app files, you can open the home screen offline. If the invitation buttons are disabled, reconnect to the network. They become available when the browser reports it is online. Creating, joining and recovering sessions still require the signaling server. Mobile operating systems may suspend background calls.

The service worker caches the public interface, fonts, icons, scripts and license. It never adds invitations, messages, files, credentials, signaling or status responses to that cache. [Refresh recovery](SECUREMODE.md#refresh-recovery) uses separate tab session storage. Once an update downloads, close all Wormhole tabs and app windows after finishing your session, wait a moment for activation, then reopen to use it.

**On a shared device**, choose **Disconnect** before leaving. Clear the clipboard and remove any downloaded files you no longer need. To remove the offline copy, close the app and clear site data for this origin. The next launch will need a network connection. See [what the browser keeps](SECUREMODE.md#browser-storage-and-offline-startup).

## Upgrading from v1

1. **Finish active sessions.** Save received files on each device before closing or refreshing the page. Active v1 sessions and invitations cannot migrate to v2.
2. **Update the server and browser assets together.** For a source deployment, use Node.js 22, run `npm ci` and `npm run build`, then deploy the matching server and `dist/` assets. Restart with `node server.js`. For a prebuilt archive, follow the [release instructions](#ci-and-github-releases).
3. **Check the reverse proxy.** Forward WebSocket upgrades on `/v2` to the same server process for both peers. Serve the app over HTTPS outside localhost. See [Production Deployment](#production-deployment).
4. **Reconnect with a new invitation.** Reload both browsers and confirm **Settings → About** shows version 2.0.0 or later in the v2 series. Create a fresh `v2.` invitation and share the complete code privately. Join within five minutes.
5. **Verify the upgrade.** Exchange a message in both directions and save a small file. Test a call if you use audio, video or screen sharing. These features require WebRTC encoded transforms on both devices. Browsers without that support can still use chat and file transfers.

## Quick Start

Use Node.js 22 or newer with npm.

### 1. Clone and install

On the repository page, choose **Code → HTTPS** and copy the clone URL. Paste it at the prompt.

```bash
read -r -p "Repository URL: " repo_url
git clone "$repo_url" wormholertc
cd wormholertc
npm ci
```

### 2. Run the Server

```bash
npm start
```

The server will start on [http://localhost:8001/](http://localhost:8001/)

### 3. Open the App

Visit [http://localhost:8001/](http://localhost:8001/) in your browser.

Choose **Create invitation** and send the complete code privately. On the other device choose **Join with code** and paste it within five minutes. Both devices must use v2. Old word codes will not work.

**Refreshing a connected tab** starts automatic reconnection for up to 45 seconds. Both peers need the updated client. The tab uses session storage for the recovery credential and up to 100 recent text messages. Calls and unfinished transfers need to be restarted. Use **Disconnect** to end the session and prevent recovery. See the [privacy details](SECUREMODE.md#refresh-recovery).

### 4. View Server Status

Visit [http://localhost:8001/status](http://localhost:8001/status) for the server dashboard (uptime, system load, and aggregate WebSocket counters only).

---

## Generate PDFs

Use Node.js 22 from the project root. Install the locked dependencies and Chromium once.

```sh
npm ci
npx playwright install chromium
```

### Convert Markdown

```sh
npm run pdf -- docs/PQC-case-study.md --font-size 10.5
```

This writes `build/pdf/PQC-case-study.pdf`. Supply any trusted local Markdown file. The default body size is 10.5 points. Use `--font-size 9.5` for one point smaller. [The print stylesheet](scripts/markdown-print.css) uses relative sizes for headings, code and tables so they scale with the body. Marked parses the Markdown and Playwright prints the resulting HTML to A4 with Manrope and Roboto Mono.

### Rebuild the published editions

```sh
npm run pdf
```

This rewrites the three PDFs in `docs/` from [Whitepaper.html](docs/Whitepaper.html). The standalone cloud and migration PDFs use the template’s `.cloud` and `.case` sections. Edit the HTML to change these editions. The companion Markdown files include additional material and are maintained separately.

Print styles subtract **1 point** from each original font size. Set `--type-reduction` in the template’s `@media print` rule to change the default. For a one-off rebuild, `npm run pdf -- --reduce 0` restores the original sizes and `npm run pdf -- --reduce 2` subtracts two points. These values are absolute reductions from the original design. Running the command twice does not shrink the text again.

CI rebuilds the editions before packaging. The renderer checks for footer overlap, missing images and unexpected page breaks. For consistent results, use the locked dependencies and matching Chromium. PDF timestamps can differ between builds.

## Production Deployment

Read the [cloud deployment chapter](docs/Cloud-deployment.md) or [download the PDF](docs/Cloud-deployment.pdf) before choosing a host. Version 2.0.0 depends on direct WebRTC connectivity for chat, files and calls. Hosting the website in the cloud does not supply a TURN relay.

- Serve over HTTPS outside localhost. Forward WebSocket upgrades for `/v2`, preserve the public Host and set X-Forwarded-Proto to https at the proxy. Route both peers to the same process. Mailboxes live in memory.
- Run `npm ci` and `npm run build` with dev dependencies before deploying the application and generated `dist/` directory. Start a prebuilt production package with `node server.js`.
- Serve the app at the origin root. Deploy the generated worker and its matching public assets together. Follow the [PWA deployment checks](docs/Cloud-deployment.md#deploy-and-verify-the-pwa) before rollout.
- See [`letscrypt.md`](letscrypt.md) for a step-by-step Let's Encrypt integration guide.
- Deploy on your favorite VPS, cloud, or even a Raspberry Pi.

### Azure App Service Deployment (Idempotent)

**Deployment caveat.** The current script changes into `scripts/` before archiving that directory, so the ZIP omits the project root and server. Treat the commands below as a reference until packaging and a staging deployment have been validated. See the [release checklist](ROADMAP.md). The script does not provision TURN.

Deployment script

- `scripts/deploy-azure.sh`

It supports both:

- Creating missing resources (resource group, app service plan, web app)
- Updating an existing deployment in place

#### Prerequisites

- Azure CLI installed and logged in (`az login`)
- `zip` installed
- Execute permission on the script (`chmod +x scripts/deploy-azure.sh`)

#### Basic deploy

```bash
./scripts/deploy-azure.sh \
	--resource-group rg-wormhole-rtc \
	--location eastus \
	--plan plan-wormhole-rtc \
	--app wormhole-rtc-12345 \
	--sku B1
```

#### Dry run (no changes)

```bash
./scripts/deploy-azure.sh \
	--resource-group rg-wormhole-rtc \
	--location eastus \
	--plan plan-wormhole-rtc \
	--app wormhole-rtc-12345 \
	--dry-run
```

#### Optional flags

- `--subscription <id-or-name>`: choose target subscription
- `--runtime <NODE:22-lts>`: override Node runtime
- `--port <8001>`: app port value used for `PORT` and `WEBSITES_PORT`
- `--startup-file <node server.js>`: custom startup command

#### Help

```bash
./scripts/deploy-azure.sh --help
```

---

## Developer Guide

### Project Structure

```
wormhole-rtc/
├── server.js              # Express + WebSocket signaling server
├── index.html             # Main messenger UI (root route)
├── index-ui.js            # UI controller and interactions
├── status.html            # Branded server status dashboard
├── wormhole-rtc.js        # Shared v2 session and encrypted transport
├── crypto.mjs             # Invitations and HPKE session keys
├── sframe.mjs             # Authenticated records
├── media-worker.js        # Audio and video frame transforms
├── app.css                # Responsive styles
├── assets/manifest.webmanifest  # App identity, icons and standalone launch
├── scripts/build.js       # Browser bundles, fonts and versioned worker
├── scripts/service-worker.js  # Offline cache and update lifecycle
├── test/                  # Protocol and browser tests
├── letscrypt.md           # HTTPS setup guide
├── background.md          # Protocol and design background notes
├── package.json           # Scripts and dependencies
├── package-lock.json      # Dependency lockfile
├── LICENSE.md                # Project license
├── README.md              # Project overview and usage
├── .gitignore             # Git ignore rules
├── .github/               # GitHub workflows/config (if present)
└── .vscode/               # Local editor settings (if present)
```

### Scripts

- `npm start` — Build local assets and start the server
- `npx playwright install chromium` — Install the test browser
- `npm test` — Build and run crypto and browser tests

### Customization

- App icon — edit `assets/mark.svg`, then run `node scripts/icons.mjs` with Playwright Chromium installed. Run `npm run build` to refresh the offline cache version.

- UI: Edit `index.html` and `index-ui.js`
- Server: Edit `server.js`
- WebRTC logic: Edit `wormhole-rtc.js`, `media-worker.js`

### Roadmap and TODO

- See [TODO.md](TODO.md) for the current implementation checklist, upcoming items, and recommended features.

---

## Security & Privacy

- The application uses ML-KEM-768 and a one-time invitation secret. Browser-managed transports may still use classical algorithms. Calls require encoded transforms.
- The signaling service holds temporary pairing rooms in memory and reports aggregate counters. Hosting providers and reverse proxies may keep separate logs.
- The [offline cache](SECUREMODE.md#browser-storage-and-offline-startup) contains public app files. Recovery uses separate tab storage. Disconnect before leaving a shared device.
- No analytics, tracking, or ads. Ever.

---

## CI and GitHub releases

[GitHub Actions](.github/workflows/ci.yml) runs the build, protocol tests and Chromium integration tests for pull requests targeting `main` and every push to `main`. Only successful pushes to `main` can publish.

The first passing push publishes `v2.0.0` if the version is still 2.0.0 and the tag is available. Subsequent pushes with the same version leave that release untouched. For the next release, run `npm version patch --no-git-tag-version` (or use `minor` or `major`) and commit both package files. The workflow creates the tag at the tested commit and publishes generated notes, a prebuilt archive and SHA-256 checksums. Leave tag creation to the workflow. A tag without a corresponding release stops publication for review.

To run a release, download the tarball and `SHA256SUMS` to an empty directory. Run `sha256sum --check SHA256SUMS`, extract the archive, then run `npm ci --omit=dev` and `node server.js`.

## Contributing

Pull requests, issues, and feature suggestions are welcome!

1. Fork the repo
2. Create a feature branch
3. Submit a PR

See [CONTRIBUTING.md](CONTRIBUTING.md) (coming soon).

---

## License

Copyright © 2025–2026 Iapetus Technologies LLC.

Personal, noncommercial use is free under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). The license also covers other noncommercial purposes and specified organizations. For any commercial use, contact **Iapetus Technologies LLC** for a separate commercial license. Third-party components retain their respective licenses.

---

## Credits

- Inspired by [magic-wormhole](https://github.com/magic-wormhole/magic-wormhole) and [SimpleWebRTC](https://simplewebrtc.com/)
- Built with Node.js, Express, and WebRTC

---

## Questions?

Open an issue or start a discussion!

---

**Happy hacking through the wormhole!**

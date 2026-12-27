# Wormhole RTC implementation checklist

Updated: 2026-12-27

See the [roadmap](ROADMAP.md) for the v2 release checks and the decision to defer Go Secure.

## Current State

- [X] [Installable PWA](README.md#install-as-an-app) with standalone launch, offline home screen and online recovery
- [X] [Public files only in the offline cache](SECUREMODE.md#browser-storage-and-offline-startup), with integrity checks and updates that wait for open clients to close
- [X] Root route serves the main responsive messenger UI (`/` -> `index.html`)
- [X] WebSocket signaling server with ephemeral mailbox behavior
- [X] Peer-to-peer chat over WebRTC data channels
- [X] ML-KEM-768 and Web Crypto for session establishment and message protection
- [X] Audio calling UI and controls
- [X] No-retention status dashboard (`/status`) with aggregate-only metrics
- [X] Status API (`/api/status`) exposing uptime, load, active connections, total connections since restart

## Next Priority Items

- [X] File transfer over WebRTC data channels
- [X] Transfer progress UI (bytes sent/received, ETA, cancel/retry)
- [X] Chunking/reassembly and integrity validation (hash check)
- [X] Resume support for interrupted transfers (optional by transfer ID)

## Version 2 security

- [X] Require invitation-authenticated ML-KEM-768 sessions with no classical fallback
- [X] Authenticate chat, file records and control messages and enforce record order
- [X] Apply encoded frame encryption to calls and screen sharing
- [ ] Arrange independent protocol and implementation review
- [ ] Test physical mobile devices, network loss, long sessions and codec combinations
- [ ] Verify transport algorithms and certificate chains in production

## Recommended Features

- [ ] TURN server configuration and relay fallback for restrictive NAT/firewalls
- [ ] Connection quality panel (RTT, jitter, packet loss, bitrate)
- [ ] End-to-end identity verification (safety number / fingerprint compare)
- [ ] Message delivery acknowledgements + optional read receipts
- [ ] Chat history export/import on local device only (opt-in, encrypted at rest)
- [ ] Optional disappearing messages with per-session retention controls
- [ ] Device and browser compatibility test matrix in CI
- [ ] Rate-limited mailbox operations and abuse controls on signaling server
- [ ] Basic admin health endpoint authentication for non-public deployments
- [ ] Accessibility pass (keyboard navigation, labels, contrast, reduced motion)
- [ ] Internationalization support for UI strings
- [ ] Verify installation, offline startup, cache contents and updates after calls on physical desktop and mobile devices

## Security and Privacy Follow-ups

- [ ] Document threat model and explicit non-goals
- [ ] Add key rotation policy for long-lived sessions
- [ ] Add optional encrypted backup transport for file transfer metadata (client-only)
- [ ] Extend status page policy panel with deployment guidance for no-log operation

## Notes

- This server is intentionally no-retention for user identifiers and network identity details.
- Operational metrics should remain aggregate and session-agnostic.

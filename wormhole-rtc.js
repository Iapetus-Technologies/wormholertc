// Copyright (c) 2025-2026 Iapetus Technologies LLC
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { invite, parseInvite, hostKey, session, encode, decode } from './crypto.mjs';

export function connect({ code, resume, onCode, onEvent, onConnected, onData, onFailure, onInterrupted }) {
  const host = resume ? resume.host : code === undefined;
  let ws, pc, channel, keys, pair, invitation, lostPeerTimer;
  let state = 'waiting';
  let incoming = Promise.resolve(),
    outgoing = Promise.resolve();
  const pendingIce = [];
  const timer = resume
    ? setTimeout(() => fail('Reconnection timed out. Create a new invitation.'), resume.until - Date.now())
    : setTimeout(() => fail('Invitation expired.'), 300000);

  function close() {
    state = 'closed';
    clearTimeout(lostPeerTimer);
    clearTimeout(timer);
    invitation?.psk.key.fill(0);
    invitation = pair = keys = null;
    channel?.close();
    pc?.close();
    ws?.close();
  }
  function fail(message) {
    if (state === 'closed') return;
    close();
    onFailure(message);
  }
  function error() {
    fail('Secure connection failed or closed. Create a new invitation.');
  }
  // Drain authenticated records first, especially an intentional disconnect.
  // Protocol/authentication errors follow error() and never trigger recovery.
  function interrupted() {
    incoming = incoming
      .then(() => {
        if (state === 'closed') return;
        if (state !== 'connected') return error();
        close();
        onInterrupted();
      })
      .catch(error);
  }
  function queue(task) {
    outgoing = outgoing.then(() => state !== 'closed' && task()).catch(error);
    return outgoing;
  }
  function signal(value) {
    return queue(async () => {
      const record = encode(await keys.signal.seal(value));
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ record }));
    });
  }
  function send(value) {
    return queue(async () => {
      const buffer = await keys.data.seal(value);
      if (state !== 'connected') return false;
      if (channel.readyState !== 'open') {
        interrupted();
        return false;
      }
      channel.send(buffer);
      return true;
    });
  }
  function attach(dc) {
    if (channel || dc.label !== 'wormhole-v2') {
      dc.close();
      return error();
    }
    channel = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      if (state !== 'rtc') return error();
      state = 'connected';
      clearTimeout(timer);
      ws.close();
      onEvent('Encrypted data channel open');
      onConnected(send, {
        get bufferedAmount() {
          return dc.bufferedAmount;
        },
        get readyState() {
          return dc.readyState;
        },
        media: keys.media,
        recovery: keys.recovery,
      });
    };
    dc.onmessage = (event) => {
      incoming = incoming
        .then(async () => {
          const value = await keys.data.open(event.data);
          if (state === 'connected') await onData(value);
        })
        .catch(error);
    };
    dc.onerror = dc.onclose = interrupted;
  }
  async function startRTC() {
    if (state === 'closed') return;
    state = 'rtc';
    onEvent('ML-KEM-768 session confirmed');
    pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pc.onconnectionstatechange = () => {
      clearTimeout(lostPeerTimer);
      if (pc.connectionState === 'failed') interrupted();
      // A killed tab may never send a channel close. Give brief ICE stalls
      // time to clear before replacing an established connection.
      if (state === 'connected' && pc.connectionState === 'disconnected') {
        lostPeerTimer = setTimeout(interrupted, 3000);
      }
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && state === 'rtc') signal({ ice: candidate.toJSON() });
    };
    if (host) {
      attach(pc.createDataChannel('wormhole-v2'));
      await pc.setLocalDescription(await pc.createOffer());
      await signal({ sdp: pc.localDescription });
    } else {
      pc.ondatachannel = (e) => attach(e.channel);
    }
  }
  async function handle(msg) {
    if (state === 'closed' || state === 'connected') return;
    if (state === 'waiting' && msg.ready && host) {
      state = 'encapsulation';
      pair = await hostKey();
      ws.send(JSON.stringify({ publicKey: pair.publicKey }));
      return;
    }
    if (state === 'waiting' && !host && msg.publicKey) {
      keys = await session(invitation, msg.publicKey);
      invitation = null;
      ws.send(JSON.stringify({ enc: keys.enc, record: encode(await keys.signal.seal('guest')) }));
      state = 'confirmation';
      return;
    }
    if (state === 'encapsulation') {
      keys = await session(invitation, pair.publicKey, pair.privateKey, msg.enc);
      pair = invitation = null;
      if ((await keys.signal.open(decode(msg.record))) !== 'guest') throw Error();
      await signal('host');
      return startRTC();
    }
    const payload = await keys.signal.open(decode(msg.record));
    if (state === 'confirmation' && payload === 'host') return startRTC();
    if (state !== 'rtc') throw Error();
    if (payload.ice) {
      if (pc.remoteDescription) await pc.addIceCandidate(payload.ice);
      else pendingIce.push(payload.ice);
    } else if (!pc.remoteDescription && payload.sdp?.type === (host ? 'answer' : 'offer')) {
      await pc.setRemoteDescription(payload.sdp);
      for (const ice of pendingIce) await pc.addIceCandidate(ice);
      if (!host) {
        await pc.setLocalDescription(await pc.createAnswer());
        await signal({ sdp: pc.localDescription });
      }
    } else throw Error();
  }
  try {
    if (!window.isSecureContext || !crypto.subtle) throw Error();
    code = resume ? `v2.${resume.id}.${resume.secret}` : (code ?? invite());
    invitation = parseInvite(code);
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/v2');
    ws.onopen = () => {
      if (state !== 'closed') ws.send(JSON.stringify({ bind: invitation.id, host, resume: !!resume }));
    };
    ws.onmessage = (e) => {
      incoming = incoming
        .then(() => {
          const msg = JSON.parse(e.data);
          if (msg.bound && !resume && host && code) {
            onCode(code);
            code = null;
            return;
          }
          return handle(msg);
        })
        .catch(error);
    };
    if (!host || resume) code = null;
    ws.onerror = error;
    ws.onclose = () => {
      // The other peer may open its channel first.
      if (!['rtc', 'connected', 'closed'].includes(state)) error();
    };
  } catch {
    queueMicrotask(() =>
      fail(host ? 'Use HTTPS or localhost to connect.' : 'Enter a valid v2 invitation on a secure page.'),
    );
  }
  return close;
}

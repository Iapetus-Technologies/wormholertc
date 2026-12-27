// Copyright (c) 2025-2026 Iapetus Technologies LLC
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// index-ui.js - Modern Wormhole-RTC Messenger UI logic (refactored for new layout)
import {connect} from './wormhole-rtc.js';

// --- DOM Elements ---
const chooseMode = document.getElementById('choose-mode');
const inviteUI = document.getElementById('invite-ui');
const acceptUI = document.getElementById('accept-ui');
const chatUI = document.getElementById('chat-ui');
const inviteBtn = document.getElementById('invite-btn');
const acceptBtn = document.getElementById('accept-btn');
const inviteCodeSpan = document.getElementById('invite-code');
const copyCodeBtn = document.getElementById('copy-code-btn');
const inviteWaiting = document.getElementById('invite-waiting');
const inviteTimeoutMsg = document.getElementById('invite-timeout');
const acceptWaiting = document.getElementById('accept-waiting');
const acceptTimeoutMsg = document.getElementById('accept-timeout');
const disconnectBtn = document.getElementById('disconnect-btn');
const acceptConnectBtn = document.getElementById('accept-connect-btn');
const chatForm = document.getElementById('chat-form');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const protocolLog = document.getElementById('protocol-log');
const chatMenuBtn = document.getElementById('chat-menu-btn');
const chatMenu = document.getElementById('chat-menu');
const menuLogToggle = document.getElementById('menu-log-toggle');
const menuSettings = document.getElementById('menu-settings');
const quickLogToggle = document.getElementById('quick-log-toggle');
const headerAudioCallBtn = document.getElementById('header-audio-call-btn');
const headerVideoCallBtn = document.getElementById('header-video-call-btn');
const chatWaitingOverlay = document.getElementById('chat-waiting-overlay');
const acceptCodeInput = document.getElementById('accept-code-input');
const toastContainer = document.getElementById('toast-container');
const transferFileInput = document.getElementById('transfer-file-input');
const transferAttachBtn = document.getElementById('transfer-attach-btn');
const transferList = document.getElementById('transfer-list');
const transferListPanel = document.getElementById('transfer-list-panel');

// --- Audio Call UI Elements ---
const audioCallUI = document.getElementById('audio-call-ui');
const menuAudioCall = document.getElementById('menu-audio-call');
const iceStatusIcon = document.getElementById('ice-status-icon');
const callStatus = document.getElementById('call-status');
const callTimer = document.getElementById('call-timer');
const muteBtn = document.getElementById('mute-btn');
const volumeSlider = document.getElementById('volume-slider');
const shareScreenBtn = document.getElementById('share-screen-btn');
const hangupBtn = document.getElementById('hangup-btn');
const remoteAudio = document.getElementById('remote-audio');
const remoteVideo = document.getElementById('remote-video');
const localVideo = document.getElementById('local-video');
const videoCallStage = document.getElementById('video-call-stage');
const ringtone = document.getElementById('ringtone');

let popout;
const fullscreen = document.getElementById('video-fullscreen-btn');
const picture = document.getElementById('video-pip-btn');
const restore = document.getElementById('video-restore-btn');
const detach = document.getElementById('video-popout-btn');
fullscreen.classList.toggle('hidden', !document.fullscreenEnabled && !remoteVideo.webkitEnterFullscreen);
fullscreen.onclick = () => {
  if (!document.fullscreenEnabled) return remoteVideo.webkitEnterFullscreen?.();
  remoteVideo.requestFullscreen().catch(() => showToast('Fullscreen unavailable.', 'warning'));
};
picture.classList.toggle('hidden', !document.pictureInPictureEnabled);
picture.onclick = async () => {
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await remoteVideo.requestPictureInPicture();
  } catch { showToast('Picture in picture unavailable.', 'warning'); }
};
detach.onclick = () => {
  popout = window.open('', '_blank', 'popup,width=800,height=500');
  if (!popout) return showToast('Allow popups to open a separate video window.', 'warning');
  const video = popout.document.createElement('video');
  video.autoplay = video.muted = video.playsInline = true;
  video.srcObject = remoteVideo.srcObject;
  video.style.cssText = 'width:100%;height:100%;position:fixed;inset:0;background:black';
  popout.document.body.append(video);
  detach.classList.add('hidden');
  restore.classList.remove('hidden');
  popout.onpagehide = () => {
    detach.classList.remove('hidden');
    restore.classList.add('hidden');
  };
};
restore.onclick = () => popout?.close();

// --- Toasts ---
function showToast(message, type = 'info', duration = 3000) {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toastContainer.replaceChildren(toast);
  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// --- Collapsible Protocol Log ---
let logOpen = false;
protocolLog.classList.add('hidden');

function syncLogToggleLabels() {
  const label = logOpen ? 'Hide Protocol Log' : 'Show Protocol Log';
  menuLogToggle.innerHTML = logOpen
    ? '<i class="fa-solid fa-list"></i> Hide Protocol Log'
    : '<i class="fa-solid fa-list"></i> Protocol Log';
  if (quickLogToggle) {
    quickLogToggle.innerHTML = '<i class="fa-solid fa-list"></i>';
    quickLogToggle.setAttribute('aria-pressed', logOpen ? 'true' : 'false');
    quickLogToggle.title = label;
    quickLogToggle.setAttribute('aria-label', label);
  }
}

function setLogOpen(nextOpen) {
  logOpen = !!nextOpen;
  protocolLog.classList.toggle('hidden', !logOpen);
  if (logOpen && protocolLog.innerText.trim() === '') {
    protocolLog.innerHTML = '<div class="text-slate-300 italic">No protocol events yet. Start a connection to populate logs.</div>';
  }
  syncLogToggleLabels();
}

function toggleProtocolLog() {
  setLogOpen(!logOpen);
}

syncLogToggleLabels();

function appendLog(msg, color = '') {
  if (protocolLog.innerText.includes('No protocol events yet.')) {
    protocolLog.innerHTML = '';
  }
  const row = document.createElement('div');
  row.textContent = msg;
  row.className = color;
  protocolLog.append(row);
  protocolLog.scrollTop = protocolLog.scrollHeight;
}
protocolLog.style.overflowY = 'auto';
protocolLog.style.maxHeight = '220px';
protocolLog.addEventListener('contextmenu', function(e) {
  e.preventDefault();
  const text = protocolLog.innerText;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text);
    showToast('Protocol log copied to clipboard!', 'info');
  }
});

function showChatWaiting(show) {
  chatForm.inert = show;
  chatMessages.inert = show;
  transferListPanel.inert = show;
  if (show) chatWaitingOverlay.classList.remove('hidden');
  else chatWaitingOverlay.classList.add('hidden');
}

function setProtocolLogControlsVisible(visible) {
  const hide = !visible;
  if (quickLogToggle) quickLogToggle.classList.toggle('hidden', hide);
  if (menuLogToggle) menuLogToggle.classList.toggle('hidden', hide);
  if (menuAudioCall) menuAudioCall.classList.toggle('hidden', hide);
  if (headerAudioCallBtn) headerAudioCallBtn.classList.toggle('hidden', hide);
  if (headerVideoCallBtn) headerVideoCallBtn.classList.toggle('hidden', hide);
}

// --- UI State ---
let sendData = null;
let connected = false;
let disconnectCleanup = null;
let dataChannelRef = null;
let pendingFileToSend = null;

const outgoingTransfers = new Map();
const incomingTransfers = new Map();

const FILE_CHUNK_SIZE = 12 * 1024;
const MAX_BUFFERED_AMOUNT = 512 * 1024;

// --- Audio Call State ---
let callState = 'idle'; // idle | calling | ringing | in-call | busy
let callTimerInterval = null;
let callStartTime = null;
let localStream = null;
let peerConnection = null;
let isMuted = false;

let currentCallMedia = 'audio';
let pendingIncomingCallMedia = 'audio';
let preferredCameraDeviceId = null;
let screenStream = null;
let isScreenSharing = false;
let mediaWorker, mediaKeys, callId;
const supportsMedia = typeof RTCRtpScriptTransform === 'function' &&
  'transform' in RTCRtpSender.prototype && 'transform' in RTCRtpReceiver.prototype;

// Store only during a page transition. Consume the handoff immediately and
// only restore its contents after a fresh authenticated connection succeeds.
const handoffKey = 'wormhole-v2-reload';
const recoveryWindow = 45000;
let recovery = null;

function takeHandoff() {
  try {
    const raw = sessionStorage.getItem(handoffKey);
    sessionStorage.removeItem(handoffKey);
    if (!raw || performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
    const saved = JSON.parse(raw);
    const remaining = saved.until - Date.now();
    if (!(remaining > 0 && remaining <= recoveryWindow) || typeof saved.host !== 'boolean' ||
        typeof saved.id !== 'string' || typeof saved.secret !== 'string') return;
    return saved;
  } catch {
    // Storage can be disabled by browser settings.
  }
}

window.addEventListener('pagehide', () => {
  if (recovery) {
    try {
      const ticket = { ...recovery, until: recovery.until ?? Date.now() + recoveryWindow };
      sessionStorage.setItem(handoffKey, JSON.stringify(ticket));
      const messages = [...chatMessages.querySelectorAll(':scope > div:not(.chat-file)')].slice(-100).map(row => ({
        text: row.textContent, self: row.classList.contains('self-end')
      }));
      // Preserve the ticket even if the transcript exceeds the tab quota.
      if (messages.length) sessionStorage.setItem(handoffKey, JSON.stringify({ ...ticket, messages }));
    } catch { /* A private tab may prohibit storage. */ }
  }
  disconnectCleanup?.();
});
window.addEventListener('pageshow', e => {
  if (e.persisted) {
    takeHandoff();
    resetUI();
  }
});

function reconnect(ticket) {
  if (!ticket) return resetUI();
  helpDrawer.close();
  closeChatMenu();
  recovery = { ...ticket, until: ticket.until ?? Date.now() + recoveryWindow };
  connected = false;
  sendData = dataChannelRef = null;
  resetCallState();
  // Files never enter the reload handoff. Keep completed downloads available
  // in the surviving tab and stop transfers tied to the old channel.
  for (const state of incomingTransfers.values()) {
    if (state.status !== 'completed') removeTransfer(state.transferId, 'in');
  }
  for (const state of outgoingTransfers.values()) {
    if (state.status !== 'completed') {
      state.status = 'failed';
      ensureTransferCard(state, 'out');
    }
  }
  setProtocolLogControlsVisible(false);
  chooseMode.classList.add('hidden');
  chatUI.classList.remove('hidden');
  showChatWaiting(true);
  begin(undefined, recovery);
}

function resetUI() {
  recovery = null;
  helpDrawer.close();
  chooseMode.classList.remove('hidden');
  inviteUI.classList.add('hidden');
  acceptUI.classList.add('hidden');
  chatUI.classList.add('hidden');
  audioCallUI.classList.add('hidden');
  protocolLog.classList.add('hidden');
  chatMessages.innerHTML = '';
  protocolLog.innerHTML = '';
  chatInput.value = '';
  sendData = null;
  connected = false;
  dataChannelRef = null;
  showChatWaiting(false);
  inviteCodeSpan.textContent = '';
  inviteWaiting.classList.remove('hidden');
  inviteTimeoutMsg.classList.add('hidden');
  acceptWaiting.classList.add('hidden');
  acceptTimeoutMsg.classList.add('hidden');
  acceptCodeInput.value = '';
  acceptCodeInput.disabled = false;
  acceptConnectBtn.disabled = false;
  resetTransferUI();
  disconnectCleanup?.();
  disconnectCleanup = null;
  resetCallState();
  setLogOpen(false);
  setProtocolLogControlsVisible(false);
}

function begin(code, resume) {
  disconnectCleanup = connect({
    code, resume,
    onCode: token => {
      inviteCodeSpan.textContent = token;
      copyCodeBtn.disabled = false;
    },
    onEvent: msg => appendLog(msg),
    onConnected: (send, transport) => {
      helpDrawer.close();
      recovery = transport.recovery;
      connected = true;
      showChatWaiting(false);
      if (resume) {
        if (!chatMessages.childElementCount && Array.isArray(resume.messages)) {
          for (const row of resume.messages) appendChatMessage(row.text, row.self ? 'self' : 'peer');
          delete resume.messages;
        }
        showToast('Secure connection restored.', 'success');
      }
      sendData = send;
      dataChannelRef = transport;
      inviteCodeSpan.textContent = acceptCodeInput.value = '';
      inviteUI.classList.add('hidden');
      acceptUI.classList.add('hidden');
      chatUI.classList.remove('hidden');
      setProtocolLogControlsVisible(true);
      if (!supportsMedia) {
        for (const button of [headerAudioCallBtn,headerVideoCallBtn,menuAudioCall]) {
          button.disabled = true;
          button.title = 'Encrypted calls require WebRTC encoded transforms';
        }
        showToast('Encrypted calls are unavailable in this browser.', 'warning');
      }
    },
    onData: receive,
    onInterrupted: () => reconnect(recovery),
    onFailure: msg => { resetUI(); showToast(msg,'error',5000); }
  });
}

inviteBtn.onclick = () => {
  chooseMode.classList.add('hidden');
  inviteUI.classList.remove('hidden');
  inviteCodeSpan.textContent = 'Generating…';
  copyCodeBtn.disabled = true;
  begin();
};
copyCodeBtn.onclick = async () => {
  try {
    await navigator.clipboard.writeText(inviteCodeSpan.textContent);
    showToast('Invitation copied.', 'info');
  } catch { showToast('Select and copy the invitation manually.', 'warning'); }
};
acceptBtn.onclick = () => {
  chooseMode.classList.add('hidden');
  acceptUI.classList.remove('hidden');
  acceptCodeInput.focus();
};
acceptCodeInput.form.onsubmit = e => { e.preventDefault(); acceptConnectBtn.click(); };
acceptConnectBtn.onclick = () => {
  const token = acceptCodeInput.value.trim();
  if (!token) return showToast('Paste an invitation code.', 'warning');
  acceptWaiting.classList.remove('hidden');
  acceptCodeInput.disabled = acceptConnectBtn.disabled = true;
  begin(token);
};
for (const button of document.querySelectorAll('.back')) button.onclick = resetUI;
document.getElementById('cancel-reconnect').onclick = resetUI;
disconnectBtn.onclick = async () => {
  recovery = null;
  const current = sendData;
  await current?.({type:'disconnect'});
  if (current === sendData) resetUI();
};

// --- Chat Logic ---
chatForm.onsubmit = (e) => {
  e.preventDefault();
  const msg = chatInput.value.trim();
  if (!msg || !sendData) return;
  sendData({type:'chat',text:msg});
  appendChatMessage(msg, 'self');
  chatInput.value = '';
};

function appendChatMessage(msg, who = 'self') {
  const div = document.createElement('div');
  div.className = who === 'self'
    ? 'self-end bg-blue-600 text-white px-4 py-2 rounded-lg max-w-xs shadow'
    : 'self-start bg-slate-200 text-slate-800 px-4 py-2 rounded-lg max-w-xs shadow';
  div.textContent = msg;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;

}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function formatEta(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--';
  if (seconds < 1) return '<1s';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function fileSha256(file) {
  const buff = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buff);
  const view = new Uint8Array(digest);
  return Array.from(view).map(b => b.toString(16).padStart(2, '0')).join('');
}

function makeTransferId() {
  return crypto.randomUUID();
}

function sendTransferSignal(payload) {
  if (!sendData || !connected) return false;
  return sendData({type:'file',payload});
}

function updateTransferPanelVisibility() {
  const hasCards = transferList.childElementCount > 0;
  transferListPanel.classList.toggle('hidden', !hasCards);
}

function removeTransfer(transferId, direction) {
  const state = direction === 'out' ? outgoingTransfers.get(transferId) : incomingTransfers.get(transferId);
  if (!state) return;
  if (direction === 'in' && state.downloadUrl) {
    URL.revokeObjectURL(state.downloadUrl);
  }
  if (direction === 'out') outgoingTransfers.delete(transferId);
  else incomingTransfers.delete(transferId);
  const card = document.getElementById(`transfer-${transferId}`);
  if (card) card.remove();
  updateTransferPanelVisibility();
}

function acceptIncomingTransfer(transferId) {
  const state = incomingTransfers.get(transferId);
  if (!state) return;
  state.status = 'receiving';
  state.startedAt = Date.now();
  ensureTransferCard(state, 'in');
  sendTransferSignal({ op: 'accept', transferId, resumeFrom: 0 });
}

function declineIncomingTransfer(transferId) {
  const state = incomingTransfers.get(transferId);
  if (!state) return;
  state.status = 'declined';
  ensureTransferCard(state, 'in');
  sendTransferSignal({ op: 'decline', transferId });
}

const pendingFilesDialog = document.getElementById('pending-files');
const pendingFiles = document.getElementById('pending-file-list');

function warnBeforeLeaving(event) {
  event.preventDefault();
  event.returnValue = true;
}

function updateSaveWarning() {
  const pending = document.querySelector('.file-ready[data-pending]');
  if (pending) window.addEventListener('beforeunload', warnBeforeLeaving);
  else window.removeEventListener('beforeunload', warnBeforeLeaving);
}

function moveDownloadToChat(card, link, dismiss, state) {
  card.className = 'chat-file';
  link.className = '';
  link.querySelector('span').textContent = state.name;
  link.title = 'Download again from this tab';
  link.setAttribute('aria-label', `Download ${state.name} again`);
  link.onclick = null;
  const size = document.createElement('small');
  size.textContent = formatBytes(state.size);
  dismiss.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
  dismiss.title = 'Remove download link from chat';
  dismiss.setAttribute('aria-label', `Remove download link for ${state.name}`);
  card.replaceChildren(link, size, dismiss);
  chatMessages.appendChild(card);
  updateTransferPanelVisibility();
  chatMessages.scrollTop = chatMessages.scrollHeight;
  showToast('Download requested. Tap the filename in chat to download again.', 'info', 4000);
}

function showReceivedFile(card, state) {
  card.classList.add('file-ready');
  card.dataset.pending = '';
  card.innerHTML = `
    <div class="file-heading"><i class="fa-solid fa-file-arrow-down" aria-hidden="true"></i>
      <strong></strong><span></span>
    </div>
    <p role="status">This file is only in this tab. Save it to keep a copy.</p>
    <div class="transfer-actions">
      <a class="save-file"><i class="fa-solid fa-download" aria-hidden="true"></i><span>Save to device</span></a>
      <button type="button">Discard</button>
    </div>`;
  card.querySelector('strong').textContent = state.name;
  card.querySelector('.file-heading span').textContent = formatBytes(state.size);
  const link = card.querySelector('a');
  const discard = card.querySelector('button');
  link.href = state.downloadUrl;
  link.download = state.name;
  link.onclick = () => {
    // A download link doesn't tell us whether the user finished saving.
    delete card.dataset.pending;
    if (pendingFiles.contains(card)) {
      card.querySelector('p').textContent = 'Download requested. Check your browser’s downloads or the folder you chose.';
      link.querySelector('span').textContent = 'Save again';
      discard.textContent = 'Dismiss';
    } else {
      moveDownloadToChat(card, link, discard, state);
    }
    updateSaveWarning();
  };
  discard.onclick = () => {
    if (card.hasAttribute('data-pending') && !confirm('Discard this file without saving a copy?')) return;
    if (pendingFiles.contains(card)) {
      URL.revokeObjectURL(state.downloadUrl);
      card.remove();
      if (!pendingFiles.childElementCount) pendingFilesDialog.close();
    } else {
      removeTransfer(state.transferId, 'in');
    }
    updateSaveWarning();
  };
  transferList.prepend(card);
  transferListPanel.scrollTop = 0;
  updateSaveWarning();
}

function dismissPendingFiles() {
  if (pendingFiles.querySelector('[data-pending]') && !confirm('Discard the remaining unsaved files?')) return;
  for (const link of pendingFiles.querySelectorAll('a')) URL.revokeObjectURL(link.href);
  pendingFiles.replaceChildren();
  pendingFilesDialog.close();
  updateSaveWarning();
}
pendingFilesDialog.oncancel = event => {
  event.preventDefault();
  dismissPendingFiles();
};
document.getElementById('pending-files-done').onclick = dismissPendingFiles;

function ensureTransferCard(state, direction) {
  let card = document.getElementById(`transfer-${state.transferId}`);
  if (!card) {
    card = document.createElement('div');
    card.id = `transfer-${state.transferId}`;
    card.className = 'transfer-item';
    card.innerHTML = `
      <div class="transfer-row">
        <span class="transfer-name"></span>
        <span class="transfer-meta"></span>
      </div>
      <div class="transfer-progress-track">
        <div class="transfer-progress-fill"></div>
      </div>
      <div class="transfer-row" style="margin-top:0.45rem; margin-bottom:0;">
        <span class="transfer-stats"></span>
        <span class="transfer-eta"></span>
      </div>
      <div class="transfer-actions"></div>
    `;
    transferList.prepend(card);
    updateTransferPanelVisibility();
  }

  if (direction === 'in' && state.status === 'completed' && state.downloadUrl) {
    if (!card.matches('.file-ready, .chat-file')) showReceivedFile(card, state);
    return;
  }
  const nameEl = card.querySelector('.transfer-name');
  const metaEl = card.querySelector('.transfer-meta');
  const fillEl = card.querySelector('.transfer-progress-fill');
  const statsEl = card.querySelector('.transfer-stats');
  const etaEl = card.querySelector('.transfer-eta');
  const actionsEl = card.querySelector('.transfer-actions');

  const percentage = state.status === 'completed' ? 100 : state.size > 0 ? Math.min(100, (state.bytesProcessed / state.size) * 100) : 0;
  const elapsedSeconds = Math.max(0.001, (Date.now() - state.startedAt) / 1000);
  const rate = state.bytesProcessed / elapsedSeconds;
  const remaining = Math.max(0, state.size - state.bytesProcessed);
  const eta = rate > 0 ? remaining / rate : Infinity;

  const label = direction === 'out' ? (state.status === 'completed' ? 'Sent' : 'Sending') : 'Receiving';
  nameEl.textContent = `${label}: ${state.name}`;
  metaEl.textContent = `${state.status.toUpperCase()} • ${Math.floor(percentage)}%`;
  fillEl.style.width = `${percentage}%`;
  statsEl.textContent = `${formatBytes(state.bytesProcessed)} / ${formatBytes(state.size)}`;
  etaEl.textContent = `ETA ${state.status === 'completed' ? '0s' : formatEta(eta)}`;

  if (direction === 'out' && state.status === 'completed') {
    metaEl.textContent = 'Delivered';
    etaEl.textContent = 'Recipient saves separately';
  }
  actionsEl.innerHTML = '';
  if (direction === 'in' && state.status === 'offered') {
    const acceptBtn = document.createElement('button');
    acceptBtn.className = 'transfer-action-btn';
    acceptBtn.type = 'button';
    acceptBtn.textContent = 'Accept';
    acceptBtn.onclick = () => acceptIncomingTransfer(state.transferId);
    actionsEl.appendChild(acceptBtn);

    const declineBtn = document.createElement('button');
    declineBtn.className = 'transfer-action-btn';
    declineBtn.type = 'button';
    declineBtn.textContent = 'Decline';
    declineBtn.onclick = () => declineIncomingTransfer(state.transferId);
    actionsEl.appendChild(declineBtn);
  }
  const showCancel =
    state.status === 'sending' ||
    state.status === 'receiving' ||
    (state.status === 'offered' && direction === 'out');
  if (showCancel) {
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'transfer-action-btn';
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.onclick = () => cancelTransfer(state.transferId, direction);
    actionsEl.appendChild(cancelBtn);
  }
  if (direction === 'out' && (state.status === 'failed' || state.status === 'cancelled')) {
    const retryBtn = document.createElement('button');
    retryBtn.className = 'transfer-action-btn';
    retryBtn.type = 'button';
    retryBtn.textContent = 'Retry';
    retryBtn.onclick = () => retryOutgoingTransfer(state.transferId);
    actionsEl.appendChild(retryBtn);
  }
  if (direction === 'in' && state.status === 'paused') {
    const resumeBtn = document.createElement('button');
    resumeBtn.className = 'transfer-action-btn';
    resumeBtn.type = 'button';
    resumeBtn.textContent = 'Request Resume';
    resumeBtn.onclick = () => requestTransferResume(state.transferId);
    actionsEl.appendChild(resumeBtn);
  }
  if (['completed', 'failed', 'cancelled', 'declined'].includes(state.status)) {
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'transfer-action-btn';
    deleteBtn.type = 'button';
    deleteBtn.textContent = 'Dismiss';
    deleteBtn.onclick = () => removeTransfer(state.transferId, direction);
    actionsEl.appendChild(deleteBtn);
  }
}

function resetTransferUI() {
  incomingTransfers.forEach(state => {
    if (!state.downloadUrl) return;
    const card = document.getElementById(`transfer-${state.transferId}`);
    // Keep only pending downloads available if either peer ends the session.
    if (card?.hasAttribute('data-pending')) pendingFiles.append(card);
    else URL.revokeObjectURL(state.downloadUrl);
  });
  pendingFileToSend = null;
  transferFileInput.value = '';
  transferList.innerHTML = '';
  outgoingTransfers.clear();
  incomingTransfers.clear();
  if (pendingFiles.childElementCount && !pendingFilesDialog.open) pendingFilesDialog.showModal();
  updateTransferPanelVisibility();
}

function updateTransferCardForId(transferId, direction) {
  const state = direction === 'out' ? outgoingTransfers.get(transferId) : incomingTransfers.get(transferId);
  if (!state) return;
  ensureTransferCard(state, direction);
}

async function waitForBufferDrain() {
  while (dataChannelRef && dataChannelRef.readyState === 'open' && dataChannelRef.bufferedAmount > MAX_BUFFERED_AMOUNT) {
    await sleep(20);
  }
}

async function sendChunkRange(state, startIndex = 0) {
  if (!dataChannelRef || dataChannelRef.readyState !== 'open') {
    state.status = 'failed';
    updateTransferCardForId(state.transferId, 'out');
    return;
  }
  state.status = 'sending';
  if (!state.startedAt) state.startedAt = Date.now();
  updateTransferCardForId(state.transferId, 'out');

  for (let idx = startIndex; idx < state.totalChunks; idx += 1) {
    if (state.status !== 'sending') return;
    const start = idx * state.chunkSize;
    const end = Math.min(state.size, start + state.chunkSize);
    const chunkBuffer = await state.file.slice(start, end).arrayBuffer();
    const payload = {
      op: 'chunk',
      transferId: state.transferId,
      index: idx,
      data: uint8ToBase64(new Uint8Array(chunkBuffer))
    };
    await waitForBufferDrain();
    if (state.status !== 'sending') return;
    if (outgoingTransfers.get(state.transferId) !== state) return;
    if (!await sendTransferSignal(payload)) {
      state.status = 'failed';
      updateTransferCardForId(state.transferId, 'out');
      return;
    }
    state.bytesProcessed = end;
    state.lastSentChunk = idx;
    updateTransferCardForId(state.transferId, 'out');
  }
  if (outgoingTransfers.get(state.transferId) !== state) return;
  sendTransferSignal({ op: 'complete', transferId: state.transferId });
}

async function beginFileTransfer(file) {
  const transferId = makeTransferId();
  const current = sendData;
  const hash = await fileSha256(file);
  if (current !== sendData) return;
  const state = {
    transferId,
    file,
    name: file.name,
    size: file.size,
    mime: file.type || 'application/octet-stream',
    hash,
    chunkSize: FILE_CHUNK_SIZE,
    totalChunks: Math.ceil(file.size / FILE_CHUNK_SIZE),
    bytesProcessed: 0,
    lastAckedChunk: -1,
    lastSentChunk: -1,
    status: 'offered',
    startedAt: Date.now()
  };
  outgoingTransfers.set(transferId, state);
  ensureTransferCard(state, 'out');

  sendTransferSignal({
    op: 'offer',
    transferId,
    name: state.name,
    size: state.size,
    mime: state.mime,
    hash: state.hash,
    chunkSize: state.chunkSize,
    totalChunks: state.totalChunks
  });
  showToast(`Offered file: ${file.name}`, 'info');
}

function handleTransferOffer(msg) {
  if (msg.chunkSize !== FILE_CHUNK_SIZE || !Number.isSafeInteger(msg.size) || msg.size < 0 ||
      msg.totalChunks !== Math.ceil(msg.size / FILE_CHUNK_SIZE) ||
      incomingTransfers.has(msg.transferId) || outgoingTransfers.has(msg.transferId)) throw Error('Invalid offer');
  const state = {
    transferId: msg.transferId,
    name: msg.name,
    size: msg.size,
    mime: msg.mime,
    hash: msg.hash,
    chunkSize: msg.chunkSize,
    totalChunks: msg.totalChunks,
    chunks: new Map(),
    bytesProcessed: 0,
    status: 'offered',
    startedAt: Date.now(),
    downloadUrl: null
  };
  incomingTransfers.set(msg.transferId, state);
  ensureTransferCard(state, 'in');
  showToast(`Incoming file offer: ${msg.name}`, 'info');
}

function handleTransferChunk(msg) {
  const state = incomingTransfers.get(msg.transferId);
  if (!state || !['receiving','paused'].includes(state.status)) return;
  if (!Number.isInteger(msg.index) || msg.index < 0 || msg.index >= state.totalChunks) throw Error();
  const bytes = base64ToUint8(msg.data);
  if (bytes.length !== Math.min(state.chunkSize,state.size - msg.index * state.chunkSize)) throw Error('Chunk length');
  if (!state.chunks.has(msg.index)) {
    state.chunks.set(msg.index, bytes);
    state.bytesProcessed += bytes.byteLength;
  }
  state.status = 'receiving';
  ensureTransferCard(state, 'in');
  sendTransferSignal({ op: 'ack', transferId: msg.transferId, index: msg.index, receivedBytes: state.bytesProcessed });
}

function buildReceivedBlob(state) {
  const parts = [];
  for (let i = 0; i < state.totalChunks; i += 1) {
    const part = state.chunks.get(i);
    if (!part) return null;
    parts.push(part);
  }
  return new Blob(parts, { type: state.mime || 'application/octet-stream' });
}

async function finalizeIncomingTransfer(transferId) {
  const state = incomingTransfers.get(transferId);
  if (!state) return;
  if (!['receiving','paused'].includes(state.status)) return;
  const blob = buildReceivedBlob(state);
  if (!blob) {
    state.status = 'failed';
    ensureTransferCard(state, 'in');
    sendTransferSignal({ op: 'verified', transferId, ok: false, reason: 'missing-chunks' });
    return;
  }
  const digest = await window.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const computed = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  if (incomingTransfers.get(transferId) !== state || state.status === 'cancelled') return;
  if (computed !== state.hash || blob.size !== state.size) {
    state.status = 'failed';
    ensureTransferCard(state, 'in');
    sendTransferSignal({ op: 'verified', transferId, ok: false, reason: 'hash-mismatch' });
    showToast(`File integrity check failed: ${state.name}`, 'error', 4500);
    return;
  }
  state.status = 'completed';
  state.bytesProcessed = state.size;
  if (state.downloadUrl) URL.revokeObjectURL(state.downloadUrl);
  state.downloadUrl = URL.createObjectURL(blob);
  state.chunks.clear();
  ensureTransferCard(state, 'in');
  sendTransferSignal({ op: 'verified', transferId, ok: true });
  showToast('File received. Choose Save to device to keep it.', 'info', 4500);
}

function handleTransferAck(msg) {
  const state = outgoingTransfers.get(msg.transferId);
  if (!state) return;
  state.lastAckedChunk = Math.max(state.lastAckedChunk, msg.index);
  state.bytesProcessed = Math.max(state.bytesProcessed, msg.receivedBytes || 0);
  ensureTransferCard(state, 'out');
}

function cancelTransfer(transferId, direction) {
  const state = direction === 'out' ? outgoingTransfers.get(transferId) : incomingTransfers.get(transferId);
  if (!state) return;
  if (direction === 'in' && state.status === 'offered') {
    declineIncomingTransfer(transferId);
    return;
  }
  state.status = 'cancelled';
  ensureTransferCard(state, direction);
  sendTransferSignal({ op: 'cancel', transferId });
  showToast(`Transfer cancelled: ${state.name}`, 'warning');
}

function requestTransferResume(transferId) {
  const state = incomingTransfers.get(transferId);
  if (!state) return;
  let resumeFrom = 0;
  for (let i = 0; i < state.totalChunks; i += 1) {
    if (!state.chunks.has(i)) {
      resumeFrom = i;
      break;
    }
    resumeFrom = i + 1;
  }
  state.status = 'paused';
  ensureTransferCard(state, 'in');
  sendTransferSignal({ op: 'resume-request', transferId, fromIndex: resumeFrom });
}

function retryOutgoingTransfer(transferId) {
  const state = outgoingTransfers.get(transferId);
  if (!state || !state.file) return;
  removeTransfer(transferId,'out');
  queueOrSendPickedFile(state.file,'retry');
}

function handleTransferControl(msg) {
  switch (msg.op) {
    case 'offer':
      handleTransferOffer(msg);
      break;
    case 'accept': {
      const state = outgoingTransfers.get(msg.transferId);
      if (!state) break;
      const resumeFrom = Number.isInteger(msg.resumeFrom) ? msg.resumeFrom : 0;
      sendChunkRange(state, Math.max(0, resumeFrom));
      break;
    }
    case 'decline': {
      const state = outgoingTransfers.get(msg.transferId);
      if (!state) break;
      state.status = 'declined';
      ensureTransferCard(state, 'out');
      showToast(`Peer declined transfer: ${state.name}`, 'warning');
      break;
    }
    case 'chunk':
      handleTransferChunk(msg);
      break;
    case 'ack':
      handleTransferAck(msg);
      break;
    case 'complete':
      finalizeIncomingTransfer(msg.transferId);
      break;
    case 'verified': {
      const state = outgoingTransfers.get(msg.transferId);
      if (!state) break;
      state.status = msg.ok ? 'completed' : 'failed';
      if (msg.ok) {
        state.bytesProcessed = state.size;
        showToast('Delivered. The recipient still needs to save the file.', 'success', 4000);
      } else {
        showToast(`Peer reported transfer issue: ${state.name}`, 'error', 4500);
      }
      ensureTransferCard(state, 'out');
      break;
    }
    case 'cancel': {
      const outState = outgoingTransfers.get(msg.transferId);
      const inState = incomingTransfers.get(msg.transferId);
      if (outState) {
        outState.status = 'cancelled';
        ensureTransferCard(outState, 'out');
      }
      if (inState && !inState.downloadUrl) {
        inState.status = 'cancelled';
        ensureTransferCard(inState, 'in');
      }
      break;
    }
    case 'resume-request': {
      const state = outgoingTransfers.get(msg.transferId);
      if (!state) break;
      const fromIndex = Number.isInteger(msg.fromIndex) ? msg.fromIndex : 0;
      sendChunkRange(state, Math.max(0, fromIndex));
      break;
    }
  }
}

async function queueOrSendPickedFile(file, source = 'picker') {
  if (!file) return;
  pendingFileToSend = file;
  if (!connected || !sendData) {
    showToast('Connect first before sending files.', 'warning');
    return;
  }
  try {
    await beginFileTransfer(file);
    showToast(`File queued from ${source}: ${file.name}`, 'info');
  } catch (err) {
    showToast(`File transfer setup failed: ${err.message}`, 'error', 4500);
  } finally {
    pendingFileToSend = null;
    transferFileInput.value = '';
  }
}

transferAttachBtn.onclick = () => transferFileInput.click();

transferFileInput.onchange = () => {
  const file = transferFileInput.files && transferFileInput.files[0] ? transferFileInput.files[0] : null;
  queueOrSendPickedFile(file, 'paperclip');
};

chatInput.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  transferFileInput.click();
});

chatInput.addEventListener('dragover', (event) => {
  event.preventDefault();
  chatInput.classList.add('ring-2', 'ring-cyan-500');
});

chatInput.addEventListener('dragleave', () => {
  chatInput.classList.remove('ring-2', 'ring-cyan-500');
});

chatInput.addEventListener('drop', (event) => {
  event.preventDefault();
  chatInput.classList.remove('ring-2', 'ring-cyan-500');
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]
    ? event.dataTransfer.files[0]
    : null;
  queueOrSendPickedFile(file, 'drag-drop');
});

// --- Menu logic ---
function closeChatMenu() {
  chatMenu.classList.add('hidden');
}

function onMenuLogToggle() {
  toggleProtocolLog();
  closeChatMenu();
}

function onMenuSettings() {
  showSettingsModal(true, 'about');
  closeChatMenu();
}

function onMenuAudioCall() {
  if (!menuAudioCall.disabled) {
    startOutgoingCall('audio');
  }
  closeChatMenu();
}

chatMenuBtn.onclick = (e) => {
  e.stopPropagation();
  if (!connected) return onMenuSettings();
  chatMenu.classList.toggle('hidden');
};
chatMenu.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();

  const target = e.target;
  const targetEl = target instanceof Element ? target : target && target.parentElement ? target.parentElement : null;
  const btn = targetEl ? targetEl.closest('button') : null;
  if (!btn) return;

  if (btn.id === 'menu-log-toggle') {
    onMenuLogToggle();
    return;
  }

  if (btn.id === 'menu-settings') {
    onMenuSettings();
    return;
  }

  if (btn.id === 'menu-audio-call') {
    onMenuAudioCall();
  }
});
document.body.addEventListener('click', () => {
  closeChatMenu();
});

// Direct button handlers as a fallback for browsers/events where delegated target resolution is inconsistent.
menuLogToggle.onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  onMenuLogToggle();
};

menuSettings.onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  onMenuSettings();
};

menuAudioCall.onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  onMenuAudioCall();
};

if (quickLogToggle) {
  quickLogToggle.onclick = (e) => {
    e.preventDefault();
    toggleProtocolLog();
  };
}

// --- Settings Modal Logic ---
const audioSettingsBtn = document.getElementById('audio-settings-btn');
const settingsModal = document.getElementById('settings-modal');
const settingsTabAbout = document.getElementById('settings-tab-about');
const settingsTabAudio = document.getElementById('settings-tab-audio');
const settingsTabVideo = document.getElementById('settings-tab-video');
const settingsPanelAbout = document.getElementById('settings-panel-about');
const settingsPanelAudio = document.getElementById('settings-panel-audio');
const settingsPanelVideo = document.getElementById('settings-panel-video');
const micSelect = document.getElementById('mic-select');
const speakerSelect = document.getElementById('speaker-select');
const cameraSelect = document.getElementById('camera-select');
const videoQualitySelect = document.getElementById('video-quality-select');
const closeSettingsBtn = document.getElementById('close-settings-btn');

// Keep tips local and independent of private message or invitation contents.
const helpDrawer = document.getElementById('help-drawer');
const helpTopics = {
  recovery: ['Restoring your session',
    ['Keep this tab open', 'Both browsers reconnect automatically after a refresh. Disconnect to stop waiting.'],
    ['After reconnecting', 'Restart calls and resend unfinished files.']],
  home: ['Get connected',
    ['Install the app', 'Use your browser’s Install app or Add to Home Screen option. You can also keep using this tab.'],
    ['Offline?', 'The home screen can open offline. Reconnect to create, join or recover a session.'],
    ['Starting a chat?', 'Create an invitation and send the code privately to one person.'],
    ['Already have a code?', 'Choose Join with code and paste the full invitation.']],
  invite: ['Invite someone',
    ['Copy the code', 'Share it privately and keep this page open. Your guest has five minutes to join.'],
    ['Need a new code?', 'Choose Back, then create another invitation.']],
  join: ['Join a session',
    ['Paste the whole code', 'Include the v2. prefix and keep the original capitalization. Then choose Connect.'],
    ['Code expired?', 'Ask for a fresh invitation and open the same site as your host.']],
  chat: ['Chat and share',
    ['Send a file', 'Use the paperclip. Select a received filename in chat to download it again.'],
    ['Start a call', 'Choose the phone for audio or the camera for video.'],
    ['Refreshing?', 'The tab can restore up to 100 messages. Disconnect to clear chat and end the session.']],
  files: ['File transfers',
    ['Keep a copy', 'Accept the offer, then choose Save to device. Refreshing clears the file from this tab.'],
    ['Find your file', 'Check your browser’s downloads or the folder you chose. Select the filename in chat to download again.']],
  call: ['Call controls',
    ['Audio', 'Use the microphone to mute yourself or the sliders to change devices.'],
    ['Screen sharing', 'If available, choose the display icon and select what to share. Tap it again to stop.'],
    ['Hang up', 'End the call and keep chatting.']],
  about: ['Private sessions',
    ['Encryption is automatic', 'Both browsers use the invitation to establish keys for this session.'],
    ['Offline files', 'The browser caches public app files. Invitations, messages, keys and transfers stay out of that cache.'],
    ['Shared device?', 'Refresh recovery can save a recovery secret and up to 100 messages in this tab. Choose Disconnect before leaving. Clear copied codes and saved downloads separately.'],
    ['Check who joined', 'Confirm their identity separately before sharing sensitive information.']],
  audio: ['Audio settings',
    ['Microphone', 'Allow microphone access in your browser, then choose the input you want.'],
    ['Speaker', 'If your browser can’t switch outputs, use your device’s sound settings.']],
  video: ['Video settings',
    ['Camera', 'Allow camera access in your browser and choose your preferred camera.'],
    ['Video quality', 'Try a lower resolution if the picture freezes or the call breaks up.']]
};

function currentHelpTopic() {
  if (!settingsModal.classList.contains('hidden')) {
    if (settingsPanelVideo.classList.contains('active')) return 'video';
    if (settingsPanelAudio.classList.contains('active')) return 'audio';
    return 'about';
  }
  if (!inviteUI.classList.contains('hidden')) return 'invite';
  if (!acceptUI.classList.contains('hidden')) return 'join';
  if (!chatWaitingOverlay.classList.contains('hidden')) return 'recovery';
  if (!connected) return 'home';
  if (callState !== 'idle') return 'call';
  if (!transferListPanel.classList.contains('hidden')) return 'files';
  return 'chat';
}

function openHelp() {
  const topic = currentHelpTopic();
  const [title, ...tips] = helpTopics[topic];
  if (topic === 'chat' && !supportsMedia) {
    tips[1] = ['Calls unavailable', 'This browser can’t encrypt calls. Chat and file sharing still work.'];
  }
  document.getElementById('help-title').textContent = title;
  document.getElementById('help-tips').replaceChildren(...tips.map(([label, text]) => {
    const item = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = label;
    item.append(heading, text);
    return item;
  }));
  helpDrawer.showModal();
  helpDrawer.scrollTop = 0;
}

document.getElementById('help-btn').onclick = openHelp;
document.getElementById('settings-help-btn').onclick = openHelp;
document.getElementById('help-close').onclick = () => helpDrawer.close();
helpDrawer.onclick = event => {
  if (event.target === helpDrawer && event.clientX < helpDrawer.getBoundingClientRect().left) {
    helpDrawer.close();
  }
};

function setSettingsTab(tab) {
  const tabs = [
    { name: 'about', btn: settingsTabAbout, panel: settingsPanelAbout },
    { name: 'audio', btn: settingsTabAudio, panel: settingsPanelAudio },
    { name: 'video', btn: settingsTabVideo, panel: settingsPanelVideo }
  ];
  tabs.forEach(item => {
    const active = item.name === tab;
    item.btn.classList.toggle('active', active);
    item.panel.classList.toggle('active', active);
  });
}

function showSettingsModal(show, tab = 'about') {
  settingsModal.classList.toggle('hidden', !show);
  if (show) {
    setSettingsTab(tab);
    if (!navigator.mediaDevices?.enumerateDevices) return;
    populateAudioDevices();
    populateVideoDevices();
  }
}

audioSettingsBtn.onclick = () => showSettingsModal(true, 'audio');
closeSettingsBtn.onclick = () => showSettingsModal(false);
settingsTabAbout.onclick = () => setSettingsTab('about');
settingsTabAudio.onclick = () => setSettingsTab('audio');
settingsTabVideo.onclick = () => setSettingsTab('video');

// Populate device lists
async function populateAudioDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  micSelect.innerHTML = '';
  speakerSelect.innerHTML = '';
  devices.filter(d => d.kind === 'audioinput').forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.deviceId;
    opt.textContent = d.label || `Microphone ${micSelect.length + 1}`;
    micSelect.appendChild(opt);
  });
  devices.filter(d => d.kind === 'audiooutput').forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.deviceId;
    opt.textContent = d.label || `Speaker ${speakerSelect.length + 1}`;
    speakerSelect.appendChild(opt);
  });
  // Set current
  if (localStream && localStream.getAudioTracks().length) {
    const track = localStream.getAudioTracks()[0];
    if (track.getSettings && track.getSettings().deviceId) {
      micSelect.value = track.getSettings().deviceId;
    }
  }
}

function populateVideoDevices() {
  navigator.mediaDevices.enumerateDevices().then(devices => {
    cameraSelect.innerHTML = '';
    devices.filter(d => d.kind === 'videoinput').forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      opt.textContent = d.label || `Camera ${cameraSelect.length + 1}`;
      cameraSelect.appendChild(opt);
    });
    if (preferredCameraDeviceId) cameraSelect.value = preferredCameraDeviceId;
  });
}

function getVideoConstraints() {
  const quality = videoQualitySelect ? videoQualitySelect.value : 'medium';
  if (quality === 'low') return { width: { ideal: 640 }, height: { ideal: 360 } };
  if (quality === 'high') return { width: { ideal: 1920 }, height: { ideal: 1080 } };
  return { width: { ideal: 1280 }, height: { ideal: 720 } };
}
// Change mic
micSelect.onchange = async () => {
  if (!micSelect.value || !localStream) return;
  const original = localStream;
  const replacement = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: micSelect.value } } });
  const newTrack = replacement.getAudioTracks()[0];
  if (original !== localStream) return newTrack.stop();
  newTrack.enabled = !isMuted;
  if (peerConnection) {
    const senders = peerConnection.getSenders().filter(s => s.track && s.track.kind === 'audio');
    await Promise.all(senders.map(s => s.replaceTrack(newTrack)));
  }
  if (localStream) {
    localStream.getAudioTracks().forEach(t => {
      localStream.removeTrack(t);
      t.stop();
    });
    localStream.addTrack(newTrack);
  }
};
// Change speaker
speakerSelect.onchange = () => {
  if (remoteAudio && remoteAudio.setSinkId) {
    remoteAudio.setSinkId(speakerSelect.value).catch(() => {});
  }
};

cameraSelect.onchange = async () => {
  preferredCameraDeviceId = cameraSelect.value || null;
  if (!localStream || currentCallMedia !== 'video') return;
  const original = localStream;
  const camStream = await navigator.mediaDevices.getUserMedia({
    video: {
      ...getVideoConstraints(),
      ...(preferredCameraDeviceId ? { deviceId: { exact: preferredCameraDeviceId } } : {})
    }
  });
  const newVideoTrack = camStream.getVideoTracks()[0];
  if (original !== localStream) return newVideoTrack.stop();
  if (peerConnection) {
    const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video');
    if (sender) await sender.replaceTrack(newVideoTrack);
  }
  localStream.getVideoTracks().forEach(t => {
    localStream.removeTrack(t);
    t.stop();
  });
  localStream.addTrack(newVideoTrack);
  localVideo.srcObject = localStream;
};

function startOutgoingCall(media) {
  if (!connected || !supportsMedia || callState !== 'idle') return;
  callId = crypto.randomUUID();

  currentCallMedia = media === 'video' ? 'video' : 'audio';
  updateCallUI('calling');
  sendCallSignal('offer', { media: currentCallMedia });
}

headerAudioCallBtn.onclick = () => startOutgoingCall('audio');
headerVideoCallBtn.onclick = () => startOutgoingCall('video');

// --- Incoming Call Modal Logic ---
const incomingCallModal = document.getElementById('incoming-call-modal');

const acceptCallBtn = document.getElementById('accept-call-btn');
const declineCallBtn = document.getElementById('decline-call-btn');
const incomingCallTitle = document.getElementById('incoming-call-title');
const incomingCallSubtitle = document.getElementById('incoming-call-subtitle');
function showIncomingCallPopup() {
  incomingCallTitle.textContent = pendingIncomingCallMedia === 'video' ? 'Incoming Video Call' : 'Incoming Audio Call';
  incomingCallSubtitle.textContent = pendingIncomingCallMedia === 'video'
    ? 'Camera and microphone will be requested if accepted.'
    : 'Do you want to accept?';
  incomingCallModal.classList.remove('hidden');
  // Play ringtone for incoming call
  startRingtone();
}
acceptCallBtn.onclick = () => {
  incomingCallModal.classList.add('hidden');
  currentCallMedia = pendingIncomingCallMedia;
  const nonce = crypto.randomUUID();
  startWebRTCCall(false, nonce).then(() => {
    if (peerConnection && callState === 'in-call') sendCallSignal('answer', {nonce});
  }).catch(mediaFailure);
  updateCallUI('in-call', 'In Call');
  stopRingtone();
};
declineCallBtn.onclick = () => {
  incomingCallModal.classList.add('hidden');
  sendCallSignal('decline');
  resetCallState();
  stopRingtone();
};
// Hide modal if call state changes
function hideIncomingCallModal() {
  incomingCallModal.classList.add('hidden');
}
// Patch updateCallUI to hide modal and stop ringtone on state change
const origUpdateCallUI = updateCallUI;
updateCallUI = function(state, statusText) {
  origUpdateCallUI(state, statusText);
  if (state !== 'ringing') hideIncomingCallModal();
  if (state !== 'calling' && state !== 'ringing') stopRingtone();
};
// --- Audio Call Helpers ---
function updateCallUI(state, statusText = '') {
  if (state !== callState) helpDrawer.close();
  callState = state;
  switch (state) {
    case 'idle':
      audioCallUI.classList.add('hidden');
      callStatus.textContent = 'Not in call';
      callTimer.classList.add('hidden');
      stopCallTimer();
      stopRingtone();
      menuAudioCall.disabled = false;
      break;
    case 'calling':
      audioCallUI.classList.remove('hidden');
      callStatus.textContent = 'Calling...';
      callTimer.classList.add('hidden');
      startRingtone();
      menuAudioCall.disabled = true;
      break;
    case 'ringing':
      audioCallUI.classList.remove('hidden');
      callStatus.textContent = 'Incoming call...';
      callTimer.classList.add('hidden');
      startRingtone();
      menuAudioCall.disabled = true;
      break;
    case 'in-call':
      audioCallUI.classList.remove('hidden');
      callStatus.textContent = statusText || 'In Call';
      callTimer.classList.remove('hidden');
      startCallTimer();
      stopRingtone();
      menuAudioCall.disabled = true;
      break;
    case 'busy':
      audioCallUI.classList.remove('hidden');
      callStatus.textContent = 'Peer is busy';
      callTimer.classList.add('hidden');
      stopCallTimer();
      stopRingtone();
      menuAudioCall.disabled = true;
      setTimeout(() => updateCallUI('idle'), 2000);
      break;
  }
  updateICEIcon('disconnected');
}
function updateICEIcon(state) {
  // state: 'disconnected', 'checking', 'connected', 'failed'
  iceStatusIcon.className = 'fa-solid fa-circle text-lg';
  switch (state) {
    case 'connected':
      iceStatusIcon.classList.add('text-green-500');
      iceStatusIcon.title = 'ICE Status: Connected';
      break;
    case 'checking':
      iceStatusIcon.classList.add('fa-circle-notch', 'fa-spin', 'text-blue-400');
      iceStatusIcon.title = 'ICE Status: Connecting...';
      break;
    case 'failed':
      iceStatusIcon.classList.add('text-red-400');
      iceStatusIcon.title = 'ICE Status: Failed';
      break;
    default:
      iceStatusIcon.classList.add('text-gray-400');
      iceStatusIcon.title = 'ICE Status: Disconnected';
  }
}
function startCallTimer() {
  callStartTime = Date.now();
  callTimer.classList.remove('hidden');
  callTimerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
    const min = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const sec = String(elapsed % 60).padStart(2, '0');
    callTimer.textContent = `${min}:${sec}`;
  }, 1000);
}
function stopCallTimer() {
  if (callTimerInterval) clearInterval(callTimerInterval);
  callTimerInterval = null;
  callTimer.textContent = '';
}
function startRingtone() {
  ringtone.currentTime = 0;
  ringtone.loop = true;
  ringtone.play().catch(() => {});
}
function stopRingtone() {
  ringtone.pause();
  ringtone.currentTime = 0;
}

function updateShareScreenButton() {
  const show = callState === 'in-call' && !!navigator.mediaDevices.getDisplayMedia;
  shareScreenBtn.classList.toggle('hidden', !show);
  shareScreenBtn.title = isScreenSharing ? 'Stop Sharing Screen' : 'Share Screen';
  shareScreenBtn.innerHTML = isScreenSharing
    ? '<i class="fa-solid fa-stop"></i>'
    : '<i class="fa-solid fa-display"></i>';
}

async function renegotiatePeerConnection() {
  if (!peerConnection || peerConnection.signalingState !== 'stable') return;
  const offer = await peerConnection.createOffer();
  await peerConnection.setLocalDescription(offer);
  sendCallSignal('webrtc-offer', { sdp: offer.sdp, media: currentCallMedia });
}

async function stopScreenShare() {
  if (!isScreenSharing) return;
  if (screenStream) {
    screenStream.getTracks().forEach(t => t.stop());
    screenStream = null;
  }
  isScreenSharing = false;
  if (!peerConnection) {
    updateShareScreenButton();
    return;
  }
  const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video');
  if (sender) {
    if (currentCallMedia === 'video') {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: {
          ...getVideoConstraints(),
          ...(preferredCameraDeviceId ? { deviceId: { exact: preferredCameraDeviceId } } : {})
        }
      });
      const camTrack = cam.getVideoTracks()[0];
      await sender.replaceTrack(camTrack);
      if (localStream) {
        localStream.getVideoTracks().forEach(t => {
          localStream.removeTrack(t);
          t.stop();
        });
        localStream.addTrack(camTrack);
        localVideo.srcObject = localStream;
        videoCallStage.classList.remove('hidden');
      }
    } else {
      peerConnection.removeTrack(sender);
      if (localStream) {
        localStream.getVideoTracks().forEach(t => {
          localStream.removeTrack(t);
          t.stop();
        });
      }
      videoCallStage.classList.add('hidden');
      await renegotiatePeerConnection();
    }
  }
  updateShareScreenButton();
}

async function startScreenShare() {
  if (!peerConnection || callState !== 'in-call') return;
  try {
    const pc = peerConnection;
    const captured = await navigator.mediaDevices.getDisplayMedia({ video:true, audio:false });
    if (pc !== peerConnection) { captured.getTracks().forEach(t => t.stop()); return; }
    screenStream = captured;
    const screenTrack = screenStream.getVideoTracks()[0];
    const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video');
    if (sender) {
      await sender.replaceTrack(screenTrack);
    } else if (localStream) {
      addProtectedTrack(screenTrack);
      await renegotiatePeerConnection();
    }
    if (localStream) {
      localStream.getVideoTracks().forEach(t => {
        localStream.removeTrack(t);
        t.stop();
      });
      localStream.addTrack(screenTrack);
      localVideo.srcObject = localStream;
      videoCallStage.classList.remove('hidden');
    }
    isScreenSharing = true;
    screenTrack.onended = () => {
      stopScreenShare().catch(() => {});
    };
    updateShareScreenButton();
  } catch (err) {
    showToast(`Screen share unavailable: ${err.message}`, 'warning');
  }
}

shareScreenBtn.onclick = async () => {
  if (isScreenSharing) await stopScreenShare();
  else await startScreenShare();
};

function resetCallState() {
  mediaWorker?.terminate();
  mediaWorker = mediaKeys = callId = null;
  updateCallUI('idle');
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
  if (screenStream) {
    screenStream.getTracks().forEach(t => t.stop());
    screenStream = null;
  }
  if (popout && !popout.closed) popout.close();
  remoteAudio.srcObject = null;
  remoteVideo.srcObject = null;
  localVideo.srcObject = null;
  videoCallStage.classList.add('hidden');
  isScreenSharing = false;
  currentCallMedia = 'audio';
  pendingIncomingCallMedia = 'audio';
  updateShareScreenButton();
  isMuted = false;
  muteBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
  volumeSlider.value = 100;
}

// --- Audio Call Signaling ---
function sendCallSignal(type, data = {}) {
  if (sendData) sendData({type:'call',payload:{type,callId,...data}});
}

// --- Call Control Buttons ---
hangupBtn.onclick = () => {
  if (callState === 'in-call' || callState === 'calling' || callState === 'ringing') {
    sendCallSignal('hangup');
    resetCallState();
    showToast('Call ended.', 'info');
  }
};

muteBtn.onclick = () => {
  isMuted = !isMuted;
  if (localStream) {
    localStream.getAudioTracks().forEach(track => track.enabled = !isMuted);
  }
  muteBtn.innerHTML = isMuted
    ? '<i class="fa-solid fa-microphone-slash"></i>'
    : '<i class="fa-solid fa-microphone"></i>';
};

volumeSlider.oninput = () => {
  remoteAudio.volume = volumeSlider.value / 100;
};

// --- Handle Incoming Call Signals ---
async function handleCallSignal(msg) {
  if (typeof msg.callId !== 'string' || !/^[0-9a-f-]{36}$/.test(msg.callId)) return;
  if (msg.type !== 'offer' && (!callId || msg.callId !== callId)) return;
  if (msg.type.startsWith('webrtc-')) return handleWebRTCSignal(msg);
  switch (msg.type) {
    case 'offer':
      if (callState !== 'idle' || !supportsMedia) {
        sendCallSignal(supportsMedia ? 'busy' : 'decline', {callId:msg.callId});
        return;
      }
      callId = msg.callId;

      pendingIncomingCallMedia = msg.media === 'video' ? 'video' : 'audio';
      updateCallUI('ringing');
      showIncomingCallPopup();
      return true;
    case 'answer':
      if (callState === 'calling') {
        updateCallUI('in-call', 'In Call');
        if (!/^[0-9a-f-]{36}$/.test(msg.nonce)) throw Error('Call ID');
        await startWebRTCCall(true,msg.nonce);
      }
      return true;
    case 'decline':
      if (callState === 'calling') {
        showToast('Call declined.', 'warning');
        resetCallState();
      }
      return true;
    case 'hangup':
      if (callState === 'in-call' || callState === 'ringing' || callState === 'calling') {
        showToast('Call ended by peer.', 'info');
        resetCallState();
      }
      return true;
    case 'busy':
      if (callState === 'calling') {
        showToast('Peer is busy.', 'warning');
        updateCallUI('busy');
      }
      return true;
  }
  return false;
}

// --- WebRTC Call Logic ---
function mediaFailure() {
  if (!callId) return;
  sendCallSignal('hangup');
  resetCallState();
  showToast('Encrypted call unavailable. Check device permissions and browser support.', 'error');
}

function protect(endpoint, out, kind) {
  if (endpoint.transform) return;
  const secret = mediaKeys[(out ? 'send/' : 'receive/') + kind];
  endpoint.transform = new RTCRtpScriptTransform(mediaWorker,{out,kind,secret});
}
function addProtectedTrack(track) {
  const sender = peerConnection.addTrack(track, localStream);
  try { protect(sender,true,track.kind); }
  catch (err) { mediaFailure(); throw err; }
}

async function startWebRTCCall(isInitiator, nonce) {
  stopRingtone();
  updateICEIcon('checking');
  const pc = peerConnection = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  const context = callId + '/' + nonce;
  const keys = {};
  for (const out of [true,false]) {
    for (const kind of ['audio','video']) {
      if (peerConnection !== pc) return;
      keys[(out ? 'send/' : 'receive/') + kind] = await dataChannelRef.media(out,context,kind);
    }
  }
  if (peerConnection !== pc) return;
  mediaKeys = keys;
  mediaWorker = new Worker('/dist/media-worker.js',{type:'module'});
  mediaWorker.onerror = mediaWorker.onmessage = () => { if (pc === peerConnection) mediaFailure(); };
  peerConnection.oniceconnectionstatechange = () => {
    if (!peerConnection) return;
    switch (peerConnection.iceConnectionState) {
      case 'connected':
      case 'completed':
        updateICEIcon('connected');
        break;
      case 'checking':
        updateICEIcon('checking');
        break;
      case 'failed':
        updateICEIcon('failed');
        break;
      default:
        updateICEIcon('disconnected');
    }
  };
  peerConnection.ontrack = (e) => {
    if (pc !== peerConnection) return;
    try { protect(e.receiver,false,e.track.kind); } catch { return mediaFailure(); }
    const remoteStream = e.streams[0];
    remoteAudio.srcObject = remoteStream;
    remoteAudio.classList.remove('hidden');
    const hasVideo = remoteStream.getVideoTracks && remoteStream.getVideoTracks().length > 0;
    if (hasVideo) {
      remoteVideo.srcObject = remoteStream;
      videoCallStage.classList.remove('hidden');
    } else if (!isScreenSharing && currentCallMedia !== 'video') {
      videoCallStage.classList.add('hidden');
    }
  };
  const constraints = {
    audio: micSelect.value ? {deviceId:{exact:micSelect.value}} : true,
    video: currentCallMedia === 'video'
      ? { ...getVideoConstraints(), ...(preferredCameraDeviceId ? { deviceId: { exact: preferredCameraDeviceId } } : {}) }
      : false
  };
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  if (pc !== peerConnection) { stream.getTracks().forEach(t => t.stop()); return; }
  localStream = stream;
  localStream.getTracks().forEach(addProtectedTrack);

  if (currentCallMedia === 'video') {
    localVideo.srcObject = localStream;
    videoCallStage.classList.remove('hidden');
  } else {
    videoCallStage.classList.add('hidden');
  }
  updateShareScreenButton();

  pc.onicecandidate = ({candidate}) => {
    if (candidate && pc === peerConnection) sendCallSignal('webrtc-candidate',{candidate});
  };
  if (isInitiator) {
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    sendCallSignal('webrtc-offer', { sdp: offer.sdp, media: currentCallMedia });
  }

}

async function handleWebRTCSignal(msg) {
  if (!peerConnection || callState !== 'in-call') return;
  if (msg.type === 'webrtc-offer') {
    if (msg.media) currentCallMedia = msg.media;
    await peerConnection.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);
    sendCallSignal('webrtc-answer', { sdp: answer.sdp, media: currentCallMedia });
  } else if (msg.type === 'webrtc-answer') {
    if (msg.media) currentCallMedia = msg.media;
    await peerConnection.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
  } else if (msg.type === 'webrtc-candidate') {
    try {
      await peerConnection.addIceCandidate(msg.candidate);
    } catch (e) {}
  }
}

async function receive(message) {
  switch (message.type) {
    case 'chat': appendChatMessage(message.text,'peer'); break;
    case 'file': handleTransferControl(message.payload); break;
    case 'call': await handleCallSignal(message.payload).catch(mediaFailure); break;
    case 'disconnect': resetUI(); showToast('Peer disconnected.', 'warning'); break;
    default: throw Error('Unknown message');
  }
}

const handoff = takeHandoff();
resetUI();
if (handoff) reconnect(handoff);

function updatePairingAvailability() {
  document.getElementById('offline-message').hidden = navigator.onLine;
  inviteBtn.disabled = acceptBtn.disabled = !navigator.onLine;
}
window.addEventListener('online', updatePairingAvailability);
window.addEventListener('offline', updatePairingAvailability);
updatePairingAvailability();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(error => {
    console.warn('Offline startup unavailable', error);
  });
}

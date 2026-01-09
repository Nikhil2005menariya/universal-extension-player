import { initAnonymousAuth, db } from '../firebase/firebase.js';
import {
  ref, set, get, update, onValue, remove
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

console.log('[WatchParty] Background service worker started');

let userId = null;
let currentRoomId = null;
let boundTabId = null;
let roomUnsubscribe = null;

/* =========================
   AUTH INIT
========================= */
(async () => {
  userId = await initAnonymousAuth();
  console.log('[WatchParty] Auth ready:', userId);

  chrome.storage.local.get(['currentRoomId', 'boundTabId'], (res) => {
    if (res.currentRoomId && typeof res.boundTabId === 'number') {
      currentRoomId = res.currentRoomId;
      boundTabId = res.boundTabId;
      listenToRoom(currentRoomId);
      console.log('[WatchParty] Restored room + tab:', currentRoomId, boundTabId);
    }
  });
})();

/* =========================
   UTIL: ACTIVE TAB
========================= */
function getActiveTabId() {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs.length) reject(new Error('No active tab'));
      else resolve(tabs[0].id);
    });
  });
}

/* =========================
   ROOM HELPERS
========================= */

function generateRoomId() {
  return Math.random().toString(36).substring(2, 8);
}

async function createRoom(tabId) {
  const roomId = generateRoomId();

  await set(ref(db, `rooms/${roomId}`), {
    host: userId,
    createdAt: Date.now(),
    state: {
      playing: false,
      time: 0,
      updatedAt: Date.now(),
      sender: userId
    }
  });

  currentRoomId = roomId;
  boundTabId = tabId;

  chrome.storage.local.set({ currentRoomId, boundTabId });
  listenToRoom(roomId);

  console.log('[WatchParty] Room created:', roomId, 'tab:', tabId);
  return roomId;
}

async function joinRoom(roomId, tabId) {
  const snap = await get(ref(db, `rooms/${roomId}`));
  if (!snap.exists()) throw new Error('Room does not exist');

  currentRoomId = roomId;
  boundTabId = tabId;

  chrome.storage.local.set({ currentRoomId, boundTabId });
  listenToRoom(roomId);

  console.log('[WatchParty] Joined room:', roomId, 'tab:', tabId);
}

/* =========================
   LEAVE ROOM
========================= */

async function leaveRoom() {
  if (!currentRoomId) return;

  const roomRef = ref(db, `rooms/${currentRoomId}`);
  const snap = await get(roomRef);

  // If host leaves → delete room
  if (snap.exists() && snap.val().host === userId) {
    await remove(roomRef);
    console.log('[WatchParty] Room deleted by host');
  }

  if (roomUnsubscribe) {
    roomUnsubscribe();
    roomUnsubscribe = null;
  }

  currentRoomId = null;
  boundTabId = null;

  chrome.storage.local.remove(['currentRoomId', 'boundTabId']);
  console.log('[WatchParty] Left room');
}

/* =========================
   ROOM LISTENER
========================= */

function listenToRoom(roomId) {
  if (roomUnsubscribe) roomUnsubscribe();

  roomUnsubscribe = onValue(ref(db, `rooms/${roomId}/state`), (snap) => {
    if (!snap.exists()) return;
    if (boundTabId == null) return;

    chrome.tabs.sendMessage(
      boundTabId,
      { type: 'REMOTE_EVENT', event: snap.val() },
      () => {
        if (chrome.runtime.lastError) {}
      }
    );
  });

  console.log('[WatchParty] Listening to room:', roomId);
}

/* =========================
   MESSAGE HANDLER
========================= */

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.type === 'CREATE_ROOM') {
    getActiveTabId()
      .then(tabId => createRoom(tabId))
      .then(roomId => sendResponse({ roomId }))
      .catch(e => sendResponse({ error: e.message }));
    return true;
  }

  if (msg.type === 'JOIN_ROOM') {
    getActiveTabId()
      .then(tabId => joinRoom(msg.roomId, tabId))
      .then(() => sendResponse({ success: true }))
      .catch(e => sendResponse({ error: e.message }));
    return true;
  }

  if (msg.type === 'LEAVE_ROOM') {
    leaveRoom()
      .then(() => sendResponse({ success: true }))
      .catch(e => sendResponse({ error: e.message }));
    return true;
  }

  if (msg.type === 'AUTO_JOIN_ROOM') {
  getActiveTabId()
    .then(tabId => joinRoom(msg.roomId, tabId))
    .then(() => {
      // Notify content script
      chrome.tabs.sendMessage(
        boundTabId,
        { type: 'ROOM_JOINED' },
        () => {}
      );
    })
    .catch(() => {});
  return;
}


  // Video events only from bound tab
  if (
    msg.source === 'content' &&
    currentRoomId &&
    sender.tab?.id === boundTabId
  ) {
    const payload = {
      playing:
        msg.event.type === 'play'
          ? true
          : msg.event.type === 'pause'
            ? false
            : undefined,
      time: typeof msg.event.time === 'number' ? msg.event.time : undefined,
      updatedAt: Date.now(),
      sender: userId
    };

    Object.keys(payload).forEach(
      k => payload[k] === undefined && delete payload[k]
    );

    update(ref(db, `rooms/${currentRoomId}/state`), payload);
  }
});

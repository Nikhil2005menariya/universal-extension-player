console.log('[WatchParty] Content script loaded');

let activeVideo = null;
let isApplyingRemoteEvent = false;
let roomActive = false;
let chatListenerAttached = false;


const DRIFT_THRESHOLD = 0.75; // seconds

/* =========================
   SAFE MESSAGE SENDER
   (DO NOT OVER-GUARD)
========================= */


/* =========================
   AUTO JOIN FROM URL
========================= */

(function autoJoinFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get('watchparty');
    if (!roomId) return;

    console.log('[WatchParty] Invite link detected:', roomId);

    chrome.runtime.sendMessage({
      type: 'AUTO_JOIN_ROOM',
      roomId
    });
  } catch (e) {
    // Ignore
  }
})();


function sendMessageSafely(message) {
  try {
    chrome.runtime.sendMessage(message);
  } catch (e) {
    // Extension context invalidated (YouTube SPA)
    // Safe to ignore
  }
}

/* =========================
   VIDEO DETECTION
========================= */

function getActiveVideo() {
  const videos = Array.from(document.querySelectorAll('video'));

  return (
    videos.find(v => {
      const r = v.getBoundingClientRect();
      return r.width > 200 && r.height > 200;
    }) || null
  );
}

function attachListeners(video) {
  video.addEventListener('play', () => {
    if (!roomActive || isApplyingRemoteEvent) return;

    sendMessageSafely({
      source: 'content',
      event: {
        type: 'play',
        timestamp: Date.now()
      }
    });
  });

  video.addEventListener('pause', () => {
    if (!roomActive || isApplyingRemoteEvent) return;

    sendMessageSafely({
      source: 'content',
      event: {
        type: 'pause',
        timestamp: Date.now()
      }
    });
  });

  video.addEventListener('seeked', () => {
    if (!roomActive || isApplyingRemoteEvent) return;

    sendMessageSafely({
      source: 'content',
      event: {
        type: 'seek',
        time: video.currentTime,
        timestamp: Date.now()
      }
    });
  });
}

function detectVideo() {
  const video = getActiveVideo();

  if (video && video !== activeVideo) {
    activeVideo = video;
    attachListeners(video);
    console.log('[WatchParty] Active video detected');
  }
}

/* =========================
   APPLY REMOTE STATE
========================= */

function applyRemoteEvent(state) {
  if (!activeVideo) return;

  isApplyingRemoteEvent = true;

  try {
    // Seek sync + drift correction
    if (typeof state.time === 'number') {
      const drift = Math.abs(activeVideo.currentTime - state.time);
      if (drift > DRIFT_THRESHOLD) {
        activeVideo.currentTime = state.time;
      }
    }

    // Play / Pause sync
    if (state.playing === true && activeVideo.paused) {
      activeVideo.play();
    }

    if (state.playing === false && !activeVideo.paused) {
      activeVideo.pause();
    }
  } catch (e) {
    // Ignore transient DOM / SPA errors
  }

  setTimeout(() => {
    isApplyingRemoteEvent = false;
  }, 300);
}

/* =========================
   MESSAGE LISTENER
========================= */

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'ROOM_JOINED') {
    roomActive = true;
    console.log('[WatchParty] Room active in this tab');
  }

  if (msg.type === 'REMOTE_EVENT' && msg.event) {
    applyRemoteEvent(msg.event);
  }

  if (msg.type === 'ROOM_LEFT') {
  roomActive = false;
  console.log('[WatchParty] Room left in this tab');
}
if (msg.type === 'CHAT_MESSAGE') {
  console.log('[WatchParty Chat]', msg.message.text);
}


});

/* =========================
   INIT (SPA SAFE)
========================= */

detectVideo();

new MutationObserver(() => {
  detectVideo();
}).observe(document.body, {
  childList: true,
  subtree: true
});

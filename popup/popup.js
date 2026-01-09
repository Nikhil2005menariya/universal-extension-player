function notifyContent(type) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs.length) return;

    chrome.tabs.sendMessage(
      tabs[0].id,
      { type },
      () => {
        if (chrome.runtime.lastError) {}
      }
    );
  });
}

function copyInviteLink(roomId) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs.length) return;

    const url = new URL(tabs[0].url);
    url.searchParams.set('watchparty', roomId);

    navigator.clipboard
      .writeText(url.toString())
      .then(() => alert('Invite link copied'))
      .catch(() => alert('Failed to copy invite link'));
  });
}

document.getElementById('createRoom').onclick = () => {
  chrome.runtime.sendMessage({ type: 'CREATE_ROOM' }, (res) => {
    if (res?.roomId) {
      copyInviteLink(res.roomId);
      notifyContent('ROOM_JOINED');
    } else {
      alert(res?.error || 'Failed to create room');
    }
  });
};

document.getElementById('joinRoom').onclick = () => {
  const roomId = document.getElementById('roomId').value.trim();
  if (!roomId) return alert('Enter room ID');

  chrome.runtime.sendMessage(
    { type: 'JOIN_ROOM', roomId },
    (res) => {
      if (res?.success) {
        alert('Joined room');
        notifyContent('ROOM_JOINED');
      } else {
        alert(res?.error || 'Failed to join room');
      }
    }
  );
};

document.getElementById('leaveRoom').onclick = () => {
  chrome.runtime.sendMessage({ type: 'LEAVE_ROOM' }, (res) => {
    if (res?.success) {
      alert('Left room');
      notifyContent('ROOM_LEFT');
    } else {
      alert(res?.error || 'Failed to leave room');
    }
  });
};

const OFFSCREEN = 'offscreen.html';

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument?.()) return;
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN,
      reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
      justification: 'Play captured tab audio into a chosen output device',
    });
  } catch (e) {
    if (!String(e).includes('single offscreen')) throw e;
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'route-ended') {
    // The reliable "your route just died" signal: capture stream ended.
    console.warn('[spike] route ended for tab', msg.tabId);
    chrome.action.setBadgeText({ text: '!' });
    chrome.action.setBadgeBackgroundColor({ color: '#c00' });
    return;
  }

  if (msg.type !== 'start-capture') return;

  (async () => {
    try {
      await ensureOffscreen();
      const res = await chrome.runtime.sendMessage({ type: 'offscreen-capture', ...msg });
      sendResponse(res);
    } catch (e) {
      sendResponse({ ok: false, error: e.name + ': ' + e.message });
    }
  })();
  return true;
});

// Isolated world: the only place with chrome.* APIs that also knows the
// site's origin. Reads the per-site device and hands it to the main world.

let asked = false;

async function push() {
  const { siteDevices = {}, siteLabels = {} } = await chrome.storage.local.get([
    'siteDevices',
    'siteLabels',
  ]);
  const deviceId = siteDevices[location.origin];
  if (!deviceId) return;

  // Ids are context-scoped; resolve against this page's own list by label.
  let resolved = deviceId;
  if (deviceId !== 'default') {
    try {
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === 'audiooutput',
      );
      const label = siteLabels[location.origin];
      const match =
        list.find((d) => d.deviceId === deviceId) ??
        (label ? list.find((d) => d.label === label) : null);
      if (match) resolved = match.deviceId;
    } catch {
      // No device list in this frame: hand the stored id over anyway rather
      // than leave the page with nothing.
    }
  }

  // Attribute read at main-world startup, message for later changes.
  document.documentElement.dataset.arcSink = resolved;
  window.postMessage({ __arcSink: resolved }, '*');
}

window.addEventListener('message', async (e) => {
  // Main world reporting whether a sinkId change actually took.
  if (e.data?.__arcState) {
    chrome.runtime
      .sendMessage({
        type: e.data.__arcState === 'ok' ? 'sink:ok' : 'sink:error',
        message: e.data.detail,
      })
      .catch(() => {});
    return;
  }

  // Main world cannot request permissions, so it asks us when setSinkId is refused.
  if (!e.data?.__arcNeedPermission || asked) return;
  asked = true;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    await push(); // re-applies now that speaker-selection is granted
  } catch (err) {
    chrome.runtime
      .sendMessage({ type: 'sink:error', message: 'Site blocked device switching (' + err.name + '). Use Tab capture for this tab.' })
      .catch(() => {});
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.siteDevices || changes.siteLabels)) push();
});

// Used by the popup to tell "no media yet" apart from "script never ran",
// and to see whether the device actually reached the page.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'arc:ping') {
    const els = [...document.querySelectorAll('audio,video')];
    reply({
      ok: true,
      want: document.documentElement.dataset.arcSink || null,
      count: els.length,
      playing: els.filter((e) => !e.paused && !e.ended).length,
      sinks: els.slice(0, 6).map((e) => e.sinkId || 'default'),
    });
    return;
  }

  if (msg.type === 'arc:reapply') {
    push().then(
      () => reply({ ok: true }),
      () => reply({ ok: false }),
    );
    return true;
  }

  // Capture owns the tab's audio: arm the leave-page guard in the main world.
  if (msg.type === 'arc:guard') {
    window.postMessage({ __arcGuard: !!msg.on }, '*');
    reply({ ok: true });
  }
});

push();
document.addEventListener('DOMContentLoaded', push, { once: true });

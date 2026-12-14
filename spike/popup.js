const $ = (id) => document.getElementById(id);
const log = (m) => {
  $('log').textContent += (typeof m === 'string' ? m : JSON.stringify(m)) + '\n';
};

const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const deviceId = () => $('devices').value || 'default';

async function listDevices() {
  const outs = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === 'audiooutput',
  );
  $('devices').innerHTML = outs
    .map(
      (d) =>
        `<option value="${d.deviceId}"${d.deviceId === 'default' ? ' selected' : ''}>${
          d.label || '(label hidden: ' + d.deviceId.slice(0, 8) + ')'
        }</option>`,
    )
    .join('');
  log(`${outs.length} output device(s)`);
}

$('list').onclick = () => listDevices().catch((e) => log(e.name + ': ' + e.message));

$('grant').onclick = async () => {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    log('extension-origin mic granted');
  } catch (e) {
    log('mic denied: ' + e.name);
  }
  await listDevices();
};

$('capture').onclick = async () => {
  const tab = await activeTab();
  if (!tab?.id) return log('no active tab');
  let streamId;
  try {
    streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  } catch (e) {
    return log('getMediaStreamId failed: ' + e.name + ': ' + e.message);
  }
  const res = await chrome.runtime.sendMessage({
    type: 'start-capture',
    streamId,
    tabId: tab.id,
    deviceId: deviceId(),
    gain: 1,
  });
  log({ capture: res });
};

$('patch').onclick = async () => {
  const tab = await activeTab();
  if (!tab?.id) return log('no active tab');

  await chrome.scripting.executeScript({
    target: { tabId: tab.id, allFrames: true },
    files: ['sink.js'],
    world: 'MAIN',
  });

  const perm = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        return 'granted';
      } catch (e) {
        return 'denied: ' + e.name;
      }
    },
  });
  log('site mic: ' + perm[0]?.result);

  const out = await chrome.scripting.executeScript({
    target: { tabId: tab.id, allFrames: true },
    world: 'MAIN',
    func: async (id) => {
      window.__apSink = id;
      const els = [...document.querySelectorAll('audio,video')];
      const results = [];
      for (const el of els) {
        if (typeof el.setSinkId !== 'function') {
          results.push('no setSinkId');
          continue;
        }
        try {
          await el.setSinkId(id);
          results.push('ok');
        } catch (e) {
          results.push(e.name + ': ' + e.message);
        }
      }
      return { elements: els.length, results };
    },
    args: [deviceId()],
  });
  log({ patch: out.map((r) => r.result) });
};

listDevices().catch((e) => log(e.name + ': ' + e.message));

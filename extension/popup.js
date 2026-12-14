const $ = (id) => document.getElementById(id);

const send = (msg) => chrome.runtime.sendMessage(msg);

const fmt = (ms) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
};

let tab = null;
let origin = null;
let route = null; // { engine:'capture', deviceId, gain, pan, startedAt }
let siteDevice = null;
let applied = null; // timestamp: the page confirmed a successful sinkId change
let probe = null; // live report from the page: players, sinks, hand-off state
let last = null; // a capture on this tab that ended: enough to offer Resume
let devices = [];
let ticker = null;
let sending = false;
let queued = null;

function setHint(text, withReload) {
  $('hint').textContent = text || '';
  $('hintBox').hidden = !text;
  $('reload').hidden = !withReload;
}

$('reload').addEventListener('click', () => {
  chrome.tabs.reload(tab.id);
  window.close();
});

const outputs = async () =>
  (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');

async function loadDevices() {
  devices = await outputs();

  const real = devices.filter((d) => d.deviceId);
  let n = 0;
  $('device').innerHTML =
    real
      .map((d) => {
        const label = d.label || `Speaker ${++n}`;
        return `<option value="${d.deviceId}">${label.replace(/[<>&"]/g, '')}</option>`;
      })
      .join('') || '<option value="default">No output devices</option>';

  const unnamed = devices.some((d) => !d.label);
  const blocked = !real.length || unnamed;
  $('grant').hidden = !blocked;
  $('grant').textContent = !real.length ? 'Finish setup' : 'Show real device names';

  if (!real.length) {
    setHint('Chrome needs a one-time audio grant before it will list output devices.');
  } else if (unnamed) {
    setHint('Device names are hidden by Chrome until the one-time grant.');
  } else {
    setHint('');
  }

  selectDevice(route?.deviceId ?? siteDevice ?? 'default');
}

function selectDevice(id) {
  const real = devices.filter((d) => d.deviceId);
  $('device').value = real.some((d) => d.deviceId === id)
    ? id
    : real.find((d) => d.deviceId === 'default')?.deviceId ?? real[0]?.deviceId ?? 'default';
}

const currentDevice = () => $('device').value || 'default';
const currentLabel = () => devices.find((d) => d.deviceId === currentDevice())?.label ?? '';

function render() {
  const capturing = route?.engine === 'capture';

  document
    .querySelectorAll('.seg-btn')
    .forEach((b) => b.classList.toggle('on', b.dataset.engine === (capturing ? 'capture' : 'sink')));

  $('pill').dataset.on = capturing ? '1' : '0';
  $('dot').dataset.on = capturing ? '1' : '0';

  $('routeText').textContent = capturing
    ? 'Routing this tab'
    : siteDevice && siteDevice !== 'default'
      ? applied
        ? 'Routing every page on this site'
        : 'Waiting for audio on this site'
      : siteDevice === 'default'
        ? 'Using the system default'
        : origin
          ? 'Not routed'
          : 'This page cannot be routed';

  $('clear').hidden = !capturing && !siteDevice;
  $('resume').hidden = !last || capturing;
  document.body.dataset.live = capturing ? '1' : '0';

  $('engineNote').textContent = capturing
    ? 'Audio now flows through the extension. Closing or reloading this tab ends the route, so Chrome will ask first.'
    : 'Swaps the device inside the page. Nothing is captured, nothing is muted. Use Tab capture if audio stays on the default speaker.';
  $('engineNote').dataset.warn = capturing ? '1' : '0';

  const gain = Math.round((route?.gain ?? 1) * 100);
  $('vol').value = gain;
  $('volNum').textContent = gain;
  $('vol').style.setProperty('--fill', capturing ? `${(gain / 400) * 100}%` : '0%');
  $('volChip').textContent = capturing
    ? gain > 100 ? 'Boost' : gain < 100 ? 'Quiet' : 'Nominal'
    : 'Off';
  $('volHint').textContent = capturing ? 'up to 400%' : 'needs tab capture';

  const pan = Math.round((route?.pan ?? 0) * 100);
  $('pan').value = pan;
  const at = 50 + pan / 2;
  $('pan').style.setProperty('--a', `${Math.min(50, at)}%`);
  $('pan').style.setProperty('--b', `${Math.max(50, at)}%`);

  clearInterval(ticker);
  if (capturing) {
    const paint = () => ($('status').textContent = fmt(Date.now() - route.startedAt));
    paint();
    ticker = setInterval(paint, 1000);
  } else {
    $('status').textContent = siteDevice && siteDevice !== 'default' ? 'Site on' : 'Idle';
  }

  renderDiag();
}

async function setSiteDevice(deviceId) {
  const { siteDevices = {}, siteLabels = {} } = await chrome.storage.local.get([
    'siteDevices',
    'siteLabels',
  ]);
  siteDevices[origin] = deviceId;
  siteLabels[origin] = deviceId === 'default' ? '' : currentLabel();
  await chrome.storage.local.set({ siteDevices, siteLabels });
  siteDevice = deviceId;
}

async function refreshState() {
  const s = await send({ type: 'route:state', tabId: tab?.id }).catch(() => null);
  if (!s) return;
  route = s.route ?? null;
  applied = s.applied ?? null;
  if (!route) last = await readLast();
  probe = await probePage();
  if (s.error) setHint(s.error);
  else if (!route && siteDevice && siteDevice !== 'default' && !probe)
    setHint('This tab loaded before the extension did. Refresh it so the router can attach.', true);
  render();
}

const readLast = async () =>
  tab?.id
    ? ((await chrome.storage.session.get(`lastCapture:${tab.id}`))[`lastCapture:${tab.id}`] ?? null)
    : null;

async function probePage() {
  if (!tab?.id) return null;
  try {
    // Frame 0 only: a subframe has its own origin and no route, and would
    // otherwise answer "nothing arrived" for the whole tab.
    return await chrome.tabs.sendMessage(tab.id, { type: 'arc:ping' }, { frameId: 0 });
  } catch {
    return null;
  }
}

// Shows which boundary of the sink path is failing, not just that it failed.
function renderDiag() {
  const capturing = route?.engine === 'capture';
  if (capturing || !siteDevice || siteDevice === 'default' || !probe) {
    $('diagRow').hidden = true;
    return;
  }
  const onTarget = probe.sinks.filter((s) => s === probe.want).length;
  $('diag').textContent = !probe.want
    ? 'hand-off failed — no device reached the page'
    : !probe.count
      ? 'attached · no players on this page yet'
      : `${probe.count} player(s) · ${onTarget} on target${probe.playing ? ' · ' + probe.playing + ' playing' : ''}`;
  $('retry').hidden = !probe.want || onTarget > 0;
  $('diagRow').hidden = false;
}

async function stopCapture() {
  await send({ type: 'route:stop', tabId: tab.id });
  route = null;
  render();
}

async function startCapture() {
  if (!origin) return setHint('This page cannot be routed.');

  // Create the offscreen page before minting the id: getMediaStreamId is
  // single-use and expires in seconds, so the round trip must stay short.
  await send({ type: 'offscreen:warm' });

  let lastError = 'Capture failed.';

  for (let attempt = 0; attempt < 2; attempt++) {
    let streamId;
    try {
      // Must be called from the popup: this is where the user gesture lives.
      streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    } catch (e) {
      return setHint('This tab cannot be captured: ' + e.message);
    }

    const res = await send({
      type: 'route:start',
      tabId: tab.id,
      streamId,
      deviceId: currentDevice(),
      deviceLabel: currentLabel(),
      gain: Number($('vol').value) / 100,
      pan: Number($('pan').value) / 100,
    });

    if (res?.ok) {
      route = {
        engine: 'capture',
        deviceId: currentDevice(),
        gain: Number($('vol').value) / 100,
        pan: Number($('pan').value) / 100,
        startedAt: Date.now(),
      };
      last = null;
      setHint('');
      return render();
    }

    lastError = res?.error ?? lastError;
    if (!/NotFoundError/.test(lastError)) break; // only an expired id is worth retrying
  }

  setHint(lastError);
}

// Volume / pan exist only in capture mode. Coalesce slider drags.
function pushPatch(patch) {
  queued = { ...(queued ?? {}), ...patch };
  if (sending) return;
  sending = true;
  setTimeout(async () => {
    const payload = queued;
    queued = null;
    sending = false;
    if (!payload) return;
    const res = await send({ type: 'route:update', tabId: tab.id, patch: payload });
    if (!res?.ok) setHint(res?.error ?? 'Could not apply that change.');
  }, 80);
}

$('device').addEventListener('change', async () => {
  const deviceId = currentDevice();
  if (route?.engine === 'capture') {
    const res = await send({
      type: 'route:update',
      tabId: tab.id,
      patch: { deviceId, deviceLabel: currentLabel() },
    });
    if (res?.ok) route.deviceId = deviceId;
    else {
      setHint(res?.error ?? 'Device switch failed.');
      selectDevice(route.deviceId); // the dropdown must not claim what is not playing
    }
  } else if (origin) {
    // Grant the site speaker-selection first: without it setSinkId is refused.
    const allow = await send({ type: 'sink:allow', origin });
    if (!allow?.ok) setHint('Chrome refused the site grant: ' + (allow?.error ?? 'unknown'));
    await setSiteDevice(deviceId);
    setTimeout(refreshState, 700);
  }
  render();
});

// Capture can only restart from a click, so put the old settings back first.
function restoreLast() {
  if (!last) return;
  const match =
    devices.find((d) => d.deviceId === last.deviceId) ??
    (last.deviceLabel ? devices.find((d) => d.label === last.deviceLabel) : null);
  selectDevice(match?.deviceId ?? last.deviceId ?? 'default');
  $('vol').value = Math.round((last.gain ?? 1) * 100);
  $('pan').value = Math.round((last.pan ?? 0) * 100);
}

$('resume').addEventListener('click', async () => {
  restoreLast();
  await startCapture();
});

$('grant').addEventListener('click', () => {
  // The grant needs a page that outlives the popup, so it happens in a tab.
  send({ type: 'open-setup' });
  window.close();
});

document.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.engine === 'capture') {
      if (route?.engine !== 'capture') startCapture();
    } else if (route?.engine === 'capture') {
      stopCapture();
    }
  });
});

$('vol').addEventListener('input', () => {
  const gain = Number($('vol').value);
  $('volNum').textContent = gain;
  $('vol').style.setProperty('--fill', `${(gain / 400) * 100}%`);
  $('volChip').textContent = gain > 100 ? 'Boost' : gain < 100 ? 'Quiet' : 'Nominal';
  if (route?.engine !== 'capture') return;
  route.gain = gain / 100;
  pushPatch({ gain: gain / 100 });
});

$('pan').addEventListener('input', () => {
  const pan = Number($('pan').value);
  const at = 50 + pan / 2;
  $('pan').style.setProperty('--a', `${Math.min(50, at)}%`);
  $('pan').style.setProperty('--b', `${Math.max(50, at)}%`);
  if (route?.engine !== 'capture') return;
  route.pan = pan / 100;
  pushPatch({ pan: pan / 100 });
});

$('retry').addEventListener('click', async () => {
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'arc:reapply' }, { frameId: 0 });
  } catch {}
  setTimeout(refreshState, 600);
});

$('clear').addEventListener('click', async () => {
  if (route?.engine === 'capture') await stopCapture();
  else if (origin) {
    await send({ type: 'sink:revoke', origin });
    await setSiteDevice('default');
    applied = null;
    render();
  }
});

(async () => {
  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  try {
    origin = tab?.url && /^https?:/.test(tab.url) ? new URL(tab.url).origin : null;
  } catch {
    origin = null;
  }

  if (origin) {
    const { siteDevices = {} } = await chrome.storage.local.get('siteDevices');
    siteDevice = siteDevices[origin] ?? null;
  }

  const state = await send({ type: 'route:state', tabId: tab?.id }).catch(() => null);
  route = state?.route ?? null;
  applied = state?.applied ?? null;
  if (!route) last = await readLast();
  if (state?.error) setHint(state.error);

  await loadDevices();
  probe = await probePage();
  if (!route && origin && siteDevice && siteDevice !== 'default' && !probe)
    setHint('This tab loaded before the extension did. Refresh it so the router can attach.', true);
  render();
})();

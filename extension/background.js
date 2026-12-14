// Routes live in storage.session (tab-scoped, dies with the browser).
// Capture streams live in the offscreen document; this worker only orchestrates.

const OFFSCREEN_URL = 'offscreen.html';
const ROUTES = 'routes';

async function offscreenReady() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
    justification: 'Play captured tab audio into the output device the user picked',
  });
}

const getRoutes = async () => (await chrome.storage.session.get(ROUTES))[ROUTES] ?? {};

async function saveRoute(tabId, route) {
  const routes = await getRoutes();
  routes[tabId] = route;
  await chrome.storage.session.set({ [ROUTES]: routes });
}

async function dropRoute(tabId) {
  const routes = await getRoutes();
  if (!(tabId in routes)) return;
  delete routes[tabId];
  await chrome.storage.session.set({ [ROUTES]: routes });
}

async function setBadge(tabId, text) {
  try {
    await chrome.action.setBadgeText({ tabId: Number(tabId), text });
    await chrome.action.setBadgeBackgroundColor({ tabId: Number(tabId), color: '#2E8B70' });
  } catch {}
}

const ask = (msg) => chrome.runtime.sendMessage(msg).catch((e) => ({ error: String(e) }));

// Capture owns the tab's audio, so warn before the page unloads. Chrome's own
// "Leave site?" dialog is the only pre-close warning an extension can raise.
const armGuard = (tabId, on) =>
  chrome.tabs.sendMessage(Number(tabId), { type: 'arc:guard', on }, { frameId: 0 }).catch(() => {});

const LAST = (tabId) => `lastCapture:${tabId}`;

// A capture that died or was stopped can't resume itself: Chrome needs a click
// for a new stream. Keep just enough to refill the popup and offer Resume.
const remember = (tabId, route) =>
  chrome.storage.session.set({
    [LAST(tabId)]: {
      deviceId: route.deviceId,
      deviceLabel: route.deviceLabel ?? '',
      gain: route.gain ?? 1,
      pan: route.pan ?? 0,
      endedAt: Date.now(),
    },
  });

const closedTabs = new Set(); // tab closed by the user; capture:ended must not double-notify

const notify = (id, message) =>
  chrome.notifications.create(`pro-route-${id}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'Pro Route',
    message,
    priority: 2,
  });

// setSinkId needs speaker-selection on the site's origin. Chrome only grants it
// through a prompt the popup cannot host, so grant it explicitly per site and
// hand it back on Stop.
const setMic = (primaryPattern, setting) =>
  new Promise((res, rej) =>
    chrome.contentSettings.microphone.set({ primaryPattern, setting }, () => {
      const err = chrome.runtime.lastError;
      err ? rej(new Error(err.message)) : res();
    }),
  );

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tabId = msg.tabId ?? sender.tab?.id;

  switch (msg.type) {
    case 'open-setup': {
      chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') });
      return;
    }

    // Capture really stopped (tab closed, extension reloaded, stream ended).
    case 'capture:ended': {
      const wasClosed = closedTabs.delete(msg.tabId);
      (async () => {
        const route = (await getRoutes())[msg.tabId];
        if (route?.engine === 'capture' && !wasClosed) await remember(msg.tabId, route);
        await dropRoute(msg.tabId);
        await armGuard(msg.tabId, false);
        await setBadge(msg.tabId, '!');
        chrome.action.setBadgeBackgroundColor({ tabId: msg.tabId, color: '#C0392B' }).catch(() => {});
        if (!wasClosed) {
          notify(
            `ended-${msg.tabId}-${Date.now()}`,
            'The tab you were routing stopped or its audio stream ended. Open Pro Route to resume it in one click.',
          );
        }
      })();
      return;
    }

    case 'sink:allow': {
      (async () => {
        try {
          await setMic(msg.origin + '/*', 'allow');
          reply({ ok: true });
        } catch (e) {
          reply({ ok: false, error: e.message });
        }
      })();
      return true;
    }

    case 'sink:revoke': {
      (async () => {
        try {
          await setMic(msg.origin + '/*', 'ask');
        } catch {}
        reply({ ok: true });
      })();
      return true;
    }

    // The site refused a sinkId change (no speaker-selection permission).
    case 'sink:error': {
      if (sender.tab?.id != null) {
        chrome.storage.session.set({ [`sinkErr:${sender.tab.id}`]: msg.message });
        chrome.storage.session.remove(`sinkOk:${sender.tab.id}`);
      }
      return;
    }
    case 'sink:ok': {
      if (sender.tab?.id != null) {
        chrome.storage.session.set({ [`sinkOk:${sender.tab.id}`]: Date.now() });
        chrome.storage.session.remove(`sinkErr:${sender.tab.id}`);
      }
      return;
    }

    case 'offscreen:warm': {
      offscreenReady().then(
        () => reply({ ok: true }),
        (e) => reply({ ok: false, error: String(e) }),
      );
      return true;
    }

    case 'route:start': {
      (async () => {
        try {
          await offscreenReady();
          const res = await ask({ ...msg, type: 'offscreen:start' });
          if (!res?.ok) return reply(res ?? { ok: false, error: 'no response' });
          await saveRoute(tabId, {
            engine: 'capture',
            deviceId: msg.deviceId,
            deviceLabel: msg.deviceLabel ?? '',
            gain: msg.gain ?? 1,
            pan: msg.pan ?? 0,
            startedAt: Date.now(),
          });
          await chrome.storage.session.remove(LAST(tabId));
          await setBadge(tabId, '●');
          await armGuard(tabId, true);
          reply({ ok: true });
        } catch (e) {
          reply({ ok: false, error: e.name + ': ' + e.message });
        }
      })();
      return true;
    }

    case 'route:update': {
      (async () => {
        const routes = await getRoutes();
        const route = routes[tabId];
        if (!route || route.engine !== 'capture') return reply({ ok: false, error: 'not capturing' });
        const next = { ...route, ...msg.patch };
        const res = await ask({ type: 'offscreen:update', tabId, patch: msg.patch });
        if (res?.error) return reply({ ok: false, error: res.error });
        routes[tabId] = next;
        await chrome.storage.session.set({ [ROUTES]: routes });
        reply({ ok: true });
      })();
      return true;
    }

    case 'route:stop': {
      (async () => {
        await ask({ type: 'offscreen:stop', tabId });
        await dropRoute(tabId);
        await chrome.storage.session.remove(LAST(tabId)); // deliberate Stop: nothing to resume
        await armGuard(tabId, false);
        await setBadge(tabId, '');
        reply({ ok: true });
      })();
      return true;
    }

    case 'route:state': {
      (async () => {
        const routes = await getRoutes();
        const route = routes[tabId] ?? null;
        let live = false;
        if (route) {
          const status = await ask({ type: 'offscreen:status' });
          live = Array.isArray(status?.tabs) && status.tabs.includes(Number(tabId));
          if (!live) {
            // Offscreen doc died under us (long session, Chrome cleanup): state is stale.
            await remember(tabId, route);
            await dropRoute(tabId);
            await armGuard(tabId, false);
            await setBadge(tabId, '');
          }
        }
        const err = (await chrome.storage.session.get(`sinkErr:${tabId}`))[`sinkErr:${tabId}`] ?? null;
        const applied = (await chrome.storage.session.get(`sinkOk:${tabId}`))[`sinkOk:${tabId}`] ?? null;
        reply({ route: live ? route : null, error: err, applied });
      })();
      return true;
    }
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const route = (await getRoutes())[tabId];
  if (route?.engine === 'capture') closedTabs.add(tabId);
  await dropRoute(tabId);
  chrome.storage.session.remove(`sinkErr:${tabId}`);
  chrome.storage.session.remove(`sinkOk:${tabId}`);
  chrome.storage.session.remove(LAST(tabId));
  ask({ type: 'offscreen:stop', tabId });
  if (route?.engine === 'capture') {
    notify(
      `closed-${tabId}-${Date.now()}`,
      'A tab you were routing was closed, so its audio route ended.',
    );
  }
});

// Chrome only exposes device names after an audio grant, so ask once on install.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') });
});

chrome.tabs.onReplaced.addListener(async (added, removed) => {
  await dropRoute(removed);
  await dropRoute(added);
});

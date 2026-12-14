// One AudioContext per routed tab: setSinkId is per-context, so a tab that
// plays to a different device needs its own graph.

const sessions = new Map(); // tabId -> { ctx, gain, panner, stream, stopping }

function build(stream, gain, pan) {
  const ctx = new AudioContext();
  const g = ctx.createGain();
  g.gain.value = gain;
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  ctx.createMediaStreamSource(stream).connect(g).connect(p).connect(ctx.destination);
  return { ctx, gain: g, panner: p };
}

const outputs = async () =>
  (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');

// Device ids are minted per document context. Resolve by label first, then id,
// using this context's own device list.
async function pickId(deviceId, label) {
  if (!deviceId || deviceId === 'default') return { id: 'default', count: -1 };
  const list = await outputs();
  const byId = list.find((d) => d.deviceId === deviceId);
  const byLabel = label ? list.find((d) => d.label === label) : null;
  const match = byId ?? byLabel;
  return { id: match?.deviceId ?? null, count: list.length };
}

async function stop(tabId) {
  const s = sessions.get(Number(tabId));
  if (!s) return;
  s.stopping = true;
  sessions.delete(Number(tabId));
  s.stream.getTracks().forEach((t) => t.stop());
  try {
    await s.ctx.close();
  } catch {}
}

async function start(msg) {
  await stop(msg.tabId);

  let stream;
  try {
    // The stream id from getMediaStreamId is single-use and short-lived.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: msg.streamId,
        },
      },
    });
  } catch (e) {
    return { ok: false, error: `capture: ${e.name}: ${e.message}` };
  }

  // Resolve against this context's own list, then fail with a count if absent.
  const picked = await pickId(msg.deviceId, msg.deviceLabel);
  if (!picked.id) {
    stream.getTracks().forEach((t) => t.stop());
    return {
      ok: false,
      error: `sink: "${msg.deviceLabel || msg.deviceId}" not resolvable here (${picked.count} outputs visible)`,
    };
  }
  const id = picked.id;

  const graph = build(stream, msg.gain ?? 1, msg.pan ?? 0);
  try {
    await graph.ctx.setSinkId(id);
    if (graph.ctx.state === 'suspended') await graph.ctx.resume();
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    await graph.ctx.close();
    return { ok: false, error: `sink: ${e.name}: ${e.message}` };
  }

  const entry = { ...graph, stream, stopping: false };
  sessions.set(Number(msg.tabId), entry);

  stream.getAudioTracks()[0].onended = () => {
    if (entry.stopping) return;
    sessions.delete(Number(msg.tabId));
    chrome.runtime.sendMessage({ type: 'capture:ended', tabId: msg.tabId });
  };

  return { ok: true, state: graph.ctx.state };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  switch (msg.type) {
    case 'offscreen:start':
      start(msg).then(reply, (e) => reply({ ok: false, error: `start: ${e.name}: ${e.message}` }));
      return true;

    case 'offscreen:update': {
      const s = sessions.get(Number(msg.tabId));
      if (!s) return reply({ ok: false, error: 'not capturing' });
      (async () => {
        try {
          if (msg.patch.deviceId) {
            const picked = await pickId(msg.patch.deviceId, msg.patch.deviceLabel);
            if (!picked.id)
              return reply({
                ok: false,
                error: `sink: "${msg.patch.deviceLabel || msg.patch.deviceId}" not resolvable here (${picked.count} outputs visible)`,
              });
            await s.ctx.setSinkId(picked.id);
          }
          if (typeof msg.patch.gain === 'number') s.gain.gain.value = msg.patch.gain;
          if (typeof msg.patch.pan === 'number') s.panner.pan.value = msg.patch.pan;
          reply({ ok: true });
        } catch (e) {
          reply({ ok: false, error: `sink: ${e.name}: ${e.message}` });
        }
      })();
      return true;
    }

    case 'offscreen:stop':
      stop(msg.tabId).then(() => reply({ ok: true }), () => reply({ ok: true }));
      return true;

    case 'offscreen:status':
      reply({ tabs: [...sessions.keys()] });
      return;
  }
});

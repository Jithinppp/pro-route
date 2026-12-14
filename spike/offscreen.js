chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== 'offscreen-capture') return;

  (async () => {
    const out = { ok: false };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: 'tab',
            chromeMediaSourceId: msg.streamId,
          },
        },
      });

      out.tracks = stream.getAudioTracks().map((t) => t.label);
      stream.getAudioTracks()[0].onended = () =>
        chrome.runtime.sendMessage({ type: 'route-ended', tabId: msg.tabId });

      const ctx = new AudioContext();
      try {
        await ctx.setSinkId(msg.deviceId);
        out.sinkId = 'ok';
      } catch (e) {
        out.sinkId = e.name + ': ' + e.message;
      }

      const gain = ctx.createGain();
      gain.gain.value = msg.gain ?? 1;
      ctx.createMediaStreamSource(stream).connect(gain).connect(ctx.destination);

      out.state = ctx.state;
      out.ok = out.sinkId === 'ok';
    } catch (e) {
      out.error = e.name + ': ' + e.message;
    }
    sendResponse(out);
  })();

  return true;
});

// Main world, document_start. Patches media so it ignores the system default
// and plays into the sink the user picked. No capture, nothing is muted.
(() => {
  if (window.__arcPatched) return;
  window.__arcPatched = true;

  let sink = document.documentElement.dataset.arcSink || null;
  let retried = false;
  let reported = false;
  let lastError = '';

  const note = (kind, detail) => window.postMessage({ __arcState: kind, detail }, '*');

  const apply = (node) => {
    if (!sink || typeof node.setSinkId !== 'function') return;
    node.setSinkId(sink).then(
      () => {
        if (reported) return;
        reported = true;
        note('ok');
      },
      (e) => {
        const text = e.name + ': ' + e.message;
        if (text !== lastError) {
          lastError = text;
          note('error', text);
        }
        if (e.name === 'NotAllowedError' && !retried) {
          retried = true;
          window.postMessage({ __arcNeedPermission: true }, '*');
        }
      },
    );
  };

  // Existing elements (subframes, late SPA nodes).
  const applyAll = () => document.querySelectorAll('audio,video').forEach(apply);

  // New elements: play() is the only reliable hook every player goes through.
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    apply(this);
    return play.apply(this, args);
  };

  // Players that never touch a DOM element (Spotify, SoundCloud).
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const Orig = window[name];
    if (!Orig) continue;
    window[name] = class extends Orig {
      constructor(...args) {
        super(...args);
        apply(this);
      }
    };
  }

  window.addEventListener('message', (e) => {
    if (typeof e.data?.__arcSink !== 'string') return;
    sink = e.data.__arcSink;
    retried = false;
    reported = false;
    lastError = '';
    applyAll();
  });

  // While capture owns this tab's audio, closing it would kill the route, so let
  // Chrome ask first. Chrome only shows the dialog after the user has interacted
  // with the page, and it also fires on reload/navigation — no close-only hook exists.
  let guarded = false;
  const warn = (e) => {
    e.preventDefault();
    e.returnValue = '';
  };

  window.addEventListener('message', (e) => {
    if (typeof e.data?.__arcGuard !== 'boolean' || e.data.__arcGuard === guarded) return;
    guarded = e.data.__arcGuard;
    if (guarded) window.addEventListener('beforeunload', warn);
    else window.removeEventListener('beforeunload', warn);
  });

  applyAll();
})();

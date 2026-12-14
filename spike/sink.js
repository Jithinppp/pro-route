// Injected into the page's main world. Patches new media elements so they use
// window.__apSink, the way AuRo does it.
(() => {
  if (window.__apPatched) return;
  window.__apPatched = true;
  window.__apSink = window.__apSink || null;

  const apply = (node) => {
    if (!window.__apSink) return;
    if (typeof node.setSinkId !== 'function') return;
    node.setSinkId(window.__apSink).catch((e) => console.warn('[spike] setSinkId', e.name));
  };

  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    apply(this);
    return play.apply(this, args);
  };

  const AC = window.AudioContext;
  if (AC) {
    window.AudioContext = class extends AC {
      constructor(...args) {
        super(...args);
        apply(this);
      }
    };
    if (window.webkitAudioContext) window.webkitAudioContext = window.AudioContext;
  }
})();

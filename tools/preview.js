// Renders popup.html with a stubbed chrome.* API so the layout can be eyeballed
// in a plain browser. Run: node tools/preview.js
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'extension');
const version = require(path.join(dir, 'manifest.json')).version;
const html = fs.readFileSync(path.join(dir, 'popup.html'), 'utf8');

const REAL_DEVICES = `
const dev = (id, label) => ({ kind: 'audiooutput', deviceId: id, label, groupId: 'g' });
navigator.mediaDevices.enumerateDevices = async () => [dev('default', 'MacBook Pro Speakers'), dev('bh', 'BlackHole 2ch'), dev('lb', 'Loopback Audio')];`;

const BLOCKED_DEVICES = `
navigator.mediaDevices.enumerateDevices = async () => [{ kind: 'audiooutput', deviceId: '', label: '', groupId: '' }];`;

const page = (route, blocked) => `<script>
${blocked ? BLOCKED_DEVICES : REAL_DEVICES}
navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
window.__route = ${JSON.stringify(route)};
window.chrome = {
  runtime: {
    sendMessage: async (m) =>
      m.type === 'route:state'
        ? { route: window.__route, error: null, applied: window.__route ? null : Date.now() }
        : { ok: true },
    getManifest: () => ({ version: '${version}' }),
  },
  tabs: {
    query: async () => [{ id: 1, url: 'https://music.youtube.com/watch?v=1' }],
    sendMessage: async () => ({ ok: true, want: 'bh', count: 2, playing: 1, sinks: ['bh', 'bh'] }),
    reload: async () => {},
  },
  storage: {
    local: { get: async () => ({ siteDevices: { 'https://music.youtube.com': 'bh' } }) },
    session: { get: async () => ({}), set: async () => {}, remove: async () => {} },
  },
};
</script>
<script src="popup.js"></script>`;

const write = (name, route, blocked) =>
  fs.writeFileSync(
    path.join(dir, name),
    html.replace('<script src="popup.js"></script>', page(route, blocked)),
  );

write('__preview-sink.html', null, false);
write('__preview-capture.html', { engine: 'capture', deviceId: 'bh', gain: 1.5, pan: -0.3, startedAt: Date.now() - 5400000 }, false);
write('__preview-blocked.html', null, true);
console.log('wrote __preview-{sink,capture,blocked}.html');

// Builds the Chrome Web Store screenshots (1280x800) from the real popup markup.
// Run: node tools/shots.js && then screenshot each printed file.
const fs = require('fs');
const path = require('path');

require('./preview'); // writes __preview-{sink,capture,blocked}.html

const dir = path.join(__dirname, '..', 'extension');

const page = ({ kicker, title, body, src, width = 380, height, scale }) => `<!doctype html>
<html><head><meta charset="utf-8"><style>
@font-face {
  font-family: "DM Sans";
  src: url("fonts/dmsans-latin.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
}
html, body { margin: 0; width: 1280px; height: 800px; overflow: hidden; }
body {
  display: grid; grid-template-columns: 470px 1fr; align-items: center; gap: 56px;
  padding: 0 72px;
  background:
    radial-gradient(900px 620px at 12% 18%, #e9f7f0 0%, rgba(233,247,240,0) 62%),
    radial-gradient(760px 520px at 92% 92%, #f6f0e1 0%, rgba(246,240,225,0) 58%),
    #fbfbfd;
  color: #14161a;
  font-family: "DM Sans", -apple-system, system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.kicker {
  font-size: 12px; font-weight: 650; letter-spacing: .14em; text-transform: uppercase;
  color: #0b6b4b; margin: 0 0 16px;
}
h1 { font-size: 46px; line-height: 1.08; letter-spacing: -.032em; font-weight: 650; margin: 0 0 16px; }
p { font-size: 18px; line-height: 1.5; color: #5d636e; margin: 0; max-width: 430px; }
.stage { display: grid; place-items: center; }
.frame {
  width: ${width}px; height: ${height}px;
  border-radius: 16px; overflow: hidden;
  background: #f7f8fa;
  box-shadow: 0 40px 70px -28px rgba(16, 24, 40, .38), 0 0 0 1px rgba(16, 24, 40, .06);
  transform: scale(${scale}); transform-origin: center;
}
.frame iframe { display: block; width: ${width}px; height: 100%; border: 0; background: #f7f8fa; }
</style></head>
<body>
  <div>
    <p class="kicker">${kicker}</p>
    <h1>${title}</h1>
    <p>${body}</p>
  </div>
  <div class="stage"><div class="frame"><iframe src="${src}"></iframe></div></div>
</body></html>
`;

const shots = [
  {
    file: '__shot-1.html',
    kicker: 'Device switch',
    title: "Send any tab's audio to any device.",
    body: 'Loopback, BlackHole, headphones, a virtual cable — pick one in the popup. Nothing is captured, nothing is muted.',
    src: '__preview-sink.html',
    height: 600,
    scale: 1.25,
  },
  {
    file: '__shot-2.html',
    kicker: 'Tab capture',
    title: "Take the tab's audio over.",
    body: 'Volume up to 400% and left/right pan, for the players that ignore the device switch.',
    src: '__preview-capture.html',
    height: 580,
    scale: 1.26,
  },
  {
    file: '__shot-3.html',
    kicker: 'One-time setup',
    title: 'One grant. Then it just works.',
    body: 'Chrome hides output device names until the extension has audio access once. That is the only prompt you will see.',
    src: 'setup.html',
    width: 520,
    height: 440,
    scale: 1,
  },
];

for (const s of shots) {
  fs.writeFileSync(path.join(dir, s.file), page(s));
  console.log(path.join(dir, s.file));
}

// Small promo tile (440x280), optional but improves store placement.
fs.writeFileSync(
  path.join(dir, '__shot-promo.html'),
  `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: "DM Sans"; src: url("fonts/dmsans-latin.woff2") format("woff2"); font-weight: 400 700; }
html, body { margin: 0; width: 440px; height: 280px; overflow: hidden; }
body { display: grid; place-items: center; align-content: center; gap: 18px;
  background: radial-gradient(320px 220px at 50% 30%, #fffdf7 0%, #f6f0e1 70%);
  font-family: "DM Sans", system-ui, sans-serif; color: #14161a; }
img { width: 150px; }
b { font-size: 30px; font-weight: 650; letter-spacing: -.03em; }
</style></head><body>
  <img src="logo.svg" alt="">
  <b>Pro Route</b>
</body></html>
`,
);
console.log(path.join(dir, '__shot-promo.html'));

// Popup-only hero for the landing page (no marketing text baked in).
fs.writeFileSync(
  path.join(dir, '__shot-hero.html'),
  `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: "DM Sans"; src: url("fonts/dmsans-latin.woff2") format("woff2"); font-weight: 400 700; }
html, body { margin: 0; width: 1200px; height: 900px; overflow: hidden; }
body { display: grid; place-items: center;
  background:
    radial-gradient(900px 620px at 14% -8%, #e6f7ef 0%, rgba(230,247,239,0) 62%),
    radial-gradient(760px 520px at 100% 100%, #f8f2e3 0%, rgba(248,242,227,0) 58%),
    #fbfbfd; }
.frame { width: 380px; height: 600px; border-radius: 18px; overflow: hidden;
  background: #f7f8fa;
  box-shadow: 0 60px 90px -42px rgba(16,24,40,.45), 0 0 0 1px rgba(16,24,40,.06);
  transform: scale(1.35); transform-origin: center; }
iframe { display: block; width: 380px; height: 100%; border: 0; }
</style></head><body>
  <div class="frame"><iframe src="__preview-capture.html"></iframe></div>
</body></html>
`,
);
console.log(path.join(dir, '__shot-hero.html'));

// Generates the brand mark: extension icons + logo.svg. No deps: hand-rolled PNG via zlib.
// The mark is the two-stroke braid from the logo sheet: mirrored waves that pinch at both ends.
// Run: node tools/make-icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CREAM = [0xf6, 0xf0, 0xe1];
const INK = [0x14, 0x16, 0x1a];
const CYCLES = 2.0;
const AMP = 0.34;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Two strokes, second phase-shifted, both tapered to the centreline at the ends.
function wave(samples, cycles = CYCLES, amp = AMP) {
  const a = [];
  const b = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const env = Math.pow(Math.sin(Math.PI * u), 0.6);
    const th = 2 * Math.PI * cycles * u;
    const x = 0.06 + 0.88 * u;
    a.push([x, 0.5 + amp * env * Math.sin(th)]);
    b.push([x, 0.5 - amp * env * Math.sin(th + 0.5)]);
  }
  return [a, b];
}

function distToLine(px, py, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    const d = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    if (d < best) best = d;
  }
  return best;
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = c ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size) {
  // Fewer, fatter lobes at 16px so the toolbar icon stays readable.
  const small = size <= 16;
  const [a, b] = wave(
    Math.max(72, Math.round(size * 2)),
    small ? 1.5 : CYCLES,
    small ? 0.38 : AMP,
  );
  const inset = size * (small ? 0.07 : 0.13);
  const w = size - inset * 2;
  const half = Math.max(1.1, size * (small ? 0.085 : 0.05)) / 2 / w; // half stroke, in mark units
  const r = size * 0.22;
  const px = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ux = x + 0.5;
      const uy = y + 0.5;

      const cx = clamp(ux, r, size - r);
      const cy = clamp(uy, r, size - r);
      const tile = clamp(0.5 - (Math.hypot(ux - cx, uy - cy) - r), 0, 1);

      let ink = 0;
      const nx = (ux - inset) / w;
      const ny = (uy - inset) / w;
      if (tile > 0 && nx > -0.05 && nx < 1.05) {
        const d = Math.min(distToLine(nx, ny, a), distToLine(nx, ny, b));
        ink = clamp((half - d) * w + 0.5, 0, 1) * tile;
      }

      const o = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) px[o + k] = Math.round(CREAM[k] * (1 - ink) + INK[k] * ink);
      px[o + 3] = Math.round(tile * 255);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // no filter
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Transparent, ink-only mark for use inside the popup and setup page.
function svg() {
  const [a, b] = wave(96);
  const d = (pts) =>
    'M' + pts.map(([x, y]) => `${(x * 120).toFixed(1)} ${(y * 48).toFixed(1)}`).join(' L');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 48" fill="none" stroke="#14161A" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <path d="${d(a)}"/>
  <path d="${d(b)}"/>
</svg>
`;
}

const ext = path.join(__dirname, '..', 'extension');
const out = path.join(ext, 'icons');
fs.mkdirSync(out, { recursive: true });
for (const size of [16, 48, 128]) {
  fs.writeFileSync(path.join(out, `icon${size}.png`), png(size));
  console.log('wrote', `icons/icon${size}.png`);
}
fs.writeFileSync(path.join(ext, 'logo.svg'), svg());
console.log('wrote', 'logo.svg');

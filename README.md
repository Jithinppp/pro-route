<div align="center">

<img src="extension/logo.svg" width="220" alt="Pro Route">

# Pro Route

**Send any tab's audio to any output device — without muting it.**

[![Manifest V3](https://img.shields.io/badge/manifest-v3-12a06f?style=flat-square)](extension/manifest.json)
[![Chrome 116+](https://img.shields.io/badge/chrome-116%2B-14161a?style=flat-square)](extension/manifest.json)
[![No telemetry](https://img.shields.io/badge/telemetry-none-12a06f?style=flat-square)](#privacy)
[![No servers](https://img.shields.io/badge/servers-none-14161a?style=flat-square)](#privacy)

</div>

<img src="store/screenshot-1.png" alt="Pro Route popup routing a tab to BlackHole 2ch">

Pro Route is a Chrome extension that routes one tab's audio to the output device
you choose instead of the system default. Keep music in your headphones while a
call plays on the speakers, send a tab into Loopback or BlackHole for a DAW, or
pipe it down a virtual cable into OBS.

## Why two engines

No single method moves every site's audio, so Pro Route ships both and lets you
pick per tab.

| | Device switch | Tab capture |
|---|---|---|
| How | `setSinkId` on the page's media | `tabCapture` → `AudioContext` → device |
| Page keeps its own audio | ✅ | taken over by the extension |
| Muted at any point | never | while capturing |
| Catches iframes, embeds, WebRTC | sometimes | always |
| Volume / pan | — | 0–400% and L/R |
| Survives extension crash | ✅ keeps playing | route ends |
| Best for | long sessions, music | stubborn players |

Start with **Device switch**. Reach for **Tab capture** when audio stays on the
default speaker — that's the signature of a player the patch can't reach.

## Features

- **Per-site memory.** Pick a device once and every page on that site keeps it.
- **Long-session safe.** The default engine has no stream to lose: nothing is
  captured, nothing is muted, and playback survives the extension being
  disabled or updated.
- **Explicit failure, never silence.** A badge, a desktop notification, and a
  close guard while capturing — so a dropped route is never a mystery. A dead
  capture can be resumed from the popup in one click.
- **One-time setup, then nothing.** Chrome only reveals device names after a
  single audio grant, which the extension walks you through once.
- **Local only.** No account, no servers, no analytics.

## Install

**From source (development):**

```sh
git clone https://github.com/Jithinppp/pro-route.git
```

1. Open `chrome://extensions` and enable **Developer mode**
2. **Load unpacked** → select the `extension/` folder
3. A **One-time setup** tab opens — click **Allow device access** and accept
   Chrome's prompt (or press **Finish setup** in the popup later)
4. Open a tab with audio, click the toolbar icon, pick an output device

**From the zip (not on the Chrome Web Store yet):** download
[`download/pro-route.zip`](download/pro-route.zip), unzip it, then **Load
unpacked** the unzipped folder instead of `extension/`. Chrome shows a
developer-mode warning at startup, and updates are manual.

## How it works

```
 popup ── pick device ──▶ storage.local (device per site)
   │                            │
   │ Tab capture                ▼
   └──▶ background ──▶ offscreen AudioContext ──▶ setSinkId(device)
             │                    │
             └── route state ─────┘  storage.session (per tab)

 device switch: page ──▶ media.setSinkId(device)      (no capture, no mute)
```

```
extension/
├── manifest.json
├── popup.html / popup.css / popup.js   UI, device list, capture gesture
├── background.js                       route state, badge, notifications
├── offscreen.html / offscreen.js       one AudioContext per captured tab
├── setup.html / setup.js               one-time audio grant
├── content/bridge.js                   isolated world: origin + chrome.storage
├── content/sink.js                     main world: patches media sinks
├── logo.svg, icons/                    generated brand mark
└── fonts/                              DM Sans, bundled
```

Sink routes live in `storage.local` keyed by origin, so they re-apply on every
page of that site. Capture routes live in `storage.session` keyed by tab, so
they're forgotten on restart — a capture needs a fresh click anyway.

## Limits (real, by design)

- **Cross-origin iframes and worklet-only players** can't be reached by device
  switch. Use Tab capture.
- **Protected pages** (`chrome://`, the Web Store, PDFs, DRM video) can be
  routed by neither engine.
- **Closing a tab cannot be blocked** by any extension. While capturing, Chrome
  shows its own *Leave site?* dialog first; otherwise you get a notification
  after the route ends.
- **Reloading the extension** orphans content scripts in open tabs — refresh the
  tab; the popup offers a button for it.
- **Capture is one `AudioContext` per tab**, so many simultaneous captures hit
  Chrome's context limit.

## Privacy

Everything stays in the browser. The extension stores your device choice per
site in local extension storage, reads the active tab's origin to apply it, and
makes no network requests. Audio is never recorded, saved, or transmitted.

Policy: [`privacy.html`](privacy.html) — also hosted at
`https://<your-vercel-project>.vercel.app/privacy`.

## Development

```sh
node tools/make-icons.js   # regenerate logo.svg + toolbar icons
node tools/preview.js      # write stubbed popup previews, then screenshot
node tools/shots.js        # write 1280×800 store screenshots
```

Build the store package:

```sh
cd extension && rm -f ../store/pro-route-*.zip \
  && zip -r -q ../store/pro-route-1.2.2.zip . -x '.*' && cd .. \
  && cp store/pro-route-1.2.2.zip download/pro-route.zip
```

`download/pro-route.zip` is what the landing page's **Download .zip** button serves; refresh it on every release.

Bump `version` in `extension/manifest.json` for every store upload.
Publishing checklist: [`store/listing.md`](store/listing.md).

---

<div align="center"><sub>Route it, don't mute it.</sub></div>

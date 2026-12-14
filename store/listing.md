# Pro Route — Chrome Web Store listing

Everything to paste into the developer console. Assets live next to this file.

## Package

- Upload `pro-route-1.2.2.zip` (manifest.json is at the zip root).
- Bump `version` in `extension/manifest.json` before every re-upload; the store rejects duplicates and downgrades.

## Basic info

- **Name** (75 max): `Pro Route — per-tab audio routing`
- **Short description** (132 max): `Send any tab's audio to the speakers, headphones or virtual device you choose. Two engines, one dropdown.`
- **Category**: Productivity
- **Language**: English
- **Store icon**: `../extension/icons/icon128.png`

## Detailed description

```
Pro Route sends a single browser tab's audio to the output device you pick,
instead of the system default. Built for people who keep music, calls or a
second app on a separate output: headphones and speakers at once, a Loopback
or BlackHole device into a DAW, a virtual cable into OBS.

Two engines, because no single method catches every site.

DEVICE SWITCH (default)
- Changes the output inside the page itself. Nothing is recorded, nothing is
  muted, and audio keeps playing if the extension is disabled or crashes.
- Survives navigation and long sessions.
- Remembers one device per site.

TAB CAPTURE
- Takes the tab's audio through the extension and plays it into the chosen
  device. Catches embedded players, iframes and WebRTC that ignore the switch.
- Adds volume from 0 to 400% and left/right pan.
- Warns you before the captured page unloads, notifies you if the route dies,
  and resumes it in one click from the popup.

Both engines:
- One dropdown: pick the device, done.
- No account, no servers, no analytics, no background uploads.

HOW TO USE
1. Click the toolbar icon.
2. Pick an output device.
3. If audio stays on the default speaker, switch to Tab capture.

PRIVACY
Nothing leaves your browser. Pro Route stores your device choice per site in
local extension storage and reads the active tab's origin to apply it. It has
no servers and no telemetry. Full policy: <PRIVACY POLICY URL>

NOTES
- Closing a tab ends its route; Chrome asks first while Tab capture is active.
- Some pages cannot be routed at all, such as chrome:// pages and DRM video.
- Requires Chrome 116 or newer.
```

## Graphics

| Field | File |
|---|---|
| Screenshot 1 (1280×800) | `screenshot-1.png` |
| Screenshot 2 (1280×800) | `screenshot-2.png` |
| Screenshot 3 (1280×800) | `screenshot-3.png` |
| Small promo tile (440×280) | `promo-440x280.png` |
| Store icon (128×128) | `../extension/icons/icon128.png` |

## Privacy practices tab

**Single purpose description**

```
Route the audio of a browser tab to an audio output device the user chooses.
```

**Permission justifications**

- `tabCapture`
  ```
  Captures the audio of the tab the user explicitly selects, so it can be
  played into their chosen output device. Started only by a click in the
  extension popup.
  ```
- `offscreen`
  ```
  Keeps one offscreen document alive so captured audio can be routed through an
  AudioContext after the popup closes.
  ```
- `storage`
  ```
  Stores the user's audio output device choice per site, locally in the browser.
  Nothing is transmitted anywhere.
  ```
- `tabs`
  ```
  Identifies which tab the popup belongs to and its origin, and detects when a
  routed tab closes so the route can be cleaned up.
  ```
- `notifications`
  ```
  Warns the user when a route ends because the tab closed or the audio stream
  died.
  ```
- `contentSettings`
  ```
  Selecting an output device from a page requires speaker-selection permission
  for that site's origin, which cannot be granted from a popup. The extension
  sets that permission to "allow" only after the user picks a device, and
  restores it to "ask" when the user presses Stop. No other site setting is
  read or changed.
  ```

**Remote code**: No — all code and the bundled DM Sans font ship inside the package.

**Data usage**

- Does the extension collect or use user data? **Yes.**
- Categories: **Web history** (tab URLs / origins are read to key the per-site
  device choice; stored locally only).
- Do you sell data to third parties? No.
- Is it used or transferred for purposes unrelated to the single purpose? No.
- Is it used to determine creditworthiness? No.
- Privacy policy URL: `https://<your-vercel-project>.vercel.app/privacy` (source: `../privacy.html`).

## Release

- Visibility: Public (use Trusted testers or Unlisted for a private round first).
- Regions: all.
- Submit for review. Expect extra scrutiny on `contentSettings` + microphone —
  the justification above is what answers it.

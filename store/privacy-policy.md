# Pro Route — Privacy Policy

Last updated: 14 December 2026

Pro Route is a Chrome extension that routes the audio of one browser tab to the
output device you choose. This policy describes exactly what the extension
handles. It has no servers and no analytics.

## What the extension handles

- **Your device choice, per site.** When you pick an output device in the popup,
  the device identifier and its name are saved in this browser's extension
  storage (`chrome.storage.local`), keyed by the site's origin.
- **The origin of the active tab.** Read when you open the popup, so the saved
  device can be applied to that site.
- **Tab identifiers.** Held in session storage (`chrome.storage.session`) while a
  tab is being captured, so the route can be updated or stopped.
- **Audio of a captured tab.** Only when you press "Tab capture". The audio is
  routed directly to the output device you selected. It is never recorded,
  stored, or transmitted.

## What it never does

- No data is sent to any server. The extension makes no network requests.
- No audio is recorded, saved or uploaded.
- No analytics, crash reporting, advertising or tracking.
- No data is sold or shared with third parties.
- No access to page content beyond the tab's origin and the media elements the
  routing requires.

## Permissions

- `tabCapture` — capture the audio of the tab you choose.
- `offscreen` — keep audio routing alive after the popup closes.
- `storage` — save your device choice per site, locally.
- `tabs` — identify the current tab and notice when a routed tab closes.
- `notifications` — tell you when a route ends.
- `contentSettings` — allow a site's origin to select an output device
  (required by Chrome for speaker selection). Set only after you pick a device,
  and reset to "ask" when you press Stop.

## Retention and deletion

All data stays in your browser and is removed when you uninstall the extension
or clear its data in Chrome. The per-site device choices are also removed when
you press Stop for that site.

## Contact

Questions about this policy: [your email address]

This policy applies to the Chrome Web Store listing "Pro Route — per-tab audio
routing".

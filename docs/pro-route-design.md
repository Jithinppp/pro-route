# Pro Route — design

2026-12-14 · approved in review.

## Intent

Route a Chrome tab's audio to a chosen output device, keeping the reliability of
the sink-id approach for long sessions and falling back to capture when a page
refuses it.

## Goals

- Pick an output device per tab; remember it per site.
- Two engines: sink-id patch (default) and tab capture (fallback).
- Volume 0–400% and L/R pan — capture only.
- Survive hours of playback; visibly warn when a route dies.
- Popup: device select, status row, engine switch, volume column.

## Non-goals

- Creating or installing virtual audio devices (BlackHole/Loopback do that).
- Recording, level metering, per-tab mixer beyond volume/pan.
- System-wide capture, native helper, Firefox support.

## Anti-goals

- Silently muting a tab. If capture starts, the user must be able to see it.
- Showing volume/pan controls that do nothing in sink mode.
- Lying about close protection we cannot provide.

## Approaches considered

1. **Sink-id only.** ~200 lines, no mute, but blind to embeds and WebRTC, and
   needs a mic grant per site.
2. **Capture only.** ~300 lines, catches everything, but the tab's audio lives
   and dies with the extension.
3. **Both, sink-id default.** Chosen: each engine covers the other's failure
   mode, at the cost of a mode switch in the UI.

## Decisions made

- Sink route keyed by origin; capture route keyed by tab id in
  `storage.session`.
- Volume/pan disabled and dimmed outside capture mode rather than hidden.
- Route loss detected via the capture track's `onended`, surfaced as a badge and
  a desktop notification. `beforeunload` warns before a captured page unloads;
  no attempt to block close — no such API.
- Content scripts run at `document_start` on all frames, one isolated (has
  `chrome.*`, knows the origin) and one in the main world (patches).
- Device ids are resolved by label inside the context that sets the sink, since
  ids are scoped to the document that enumerated them.
- Recording deferred: a blob URL from an offscreen document has no reliable
  download path.

## Left to the builder

- Multi-tab capture cap: add a soft limit if Chrome's context limit bites.
- Recording, if wanted: needs a chunk → `chrome.downloads` strategy decision.

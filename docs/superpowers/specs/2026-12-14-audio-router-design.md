# Audio Router — design

2026-12-14 · approved by user ("build it then") with UI reference from AuRo.

## Intent

Route a Chrome tab's audio to a chosen output device, the way AuRo and Audio
Router Switch do, but keep the reliability of the sink-id approach for long
sessions and fall back to capture when a page refuses it.

## Goals

- Pick an output device per tab; remember it per site.
- Two engines: sink-id patch (default) and tab capture (fallback).
- Volume 0–400% and L/R pan — capture only.
- Survive hours of playback; visibly warn when a route dies.
- AuRo-style popup: device select, status row, capture switch, volume column.

## Non-goals

- Creating or installing virtual audio devices (BlackHole/Loopback do that).
- Recording, level metering, per-tab mixer beyond volume/pan.
- System-wide capture, native helper, Firefox support.

## Anti-goals

- Silently muting a tab. If capture starts, the user must be able to see it.
- Showing volume/pan controls that do nothing in sink mode.
- Lying about close protection we cannot provide.

## Approaches considered

1. **Sink-id only** (AudioPick). 200 lines, no mute, but blind to embeds and
   WebRTC, and needs a mic prompt per site.
2. **Capture only** (Audio Router Switch). ~300 lines, catches everything, but
   the tab's audio lives and dies with the extension.
3. **Both, sink-id default** (AuRo). Chosen: each engine covers the other's
   failure mode, at the cost of a mode switch in the UI.

## Decisions made

- Sink route keyed by origin; capture route keyed by tab id in
  `storage.session`.
- Volume/pan disabled and dimmed outside capture mode rather than hidden.
- Route loss detected via the capture track's `onended`, surfaced as a badge
  and a desktop notification. No attempt to block close — no such API.
- Content scripts run at `document_start` on all frames, one isolated
  (has `chrome.*`, knows the origin) and one in the main world (patches).
- Recording deferred: a blob URL from an offscreen document has no reliable
  download path.

## Left to the builder

- Multi-tab capture cap: add a soft limit if Chrome's context limit bites.
- Recording, if wanted: needs a chunk → `chrome.downloads` strategy decision.

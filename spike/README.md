# Audio Route Spike (throwaway)

Proves three things before we design anything. Not production code.

## Load it

1. `chrome://extensions` → enable Developer mode → **Load unpacked** → pick this `spike/` folder.
2. Open a tab with audio you control (a YouTube video is fine).

## Test in this order, and write down the results

**1. List devices (no permission)** — do labels show, or only `(label hidden: …)`?
Tells us what the dropdown looks like before any permission.

**2. Grant mic + relist** — accept the prompt, check labels appear.
This is the one-time grant Chrome requires before device names appear.

**3. Capture this tab → device** — pick a non-default device first.
Watch:
- audio moves to that device?
- does the original tab go silent? (it should — capture takes over)
- `sinkId` in the log: `ok`, or `NotAllowedError` / `InvalidStateError`?

**4. Patch sinkId on this tab** — accept the *site* mic prompt.
Watch: does the audio move without any mute/handover? That's the difference.

## Facts each result settles

| Result | What it decides |
|---|---|
| step 3 `sinkId: ok` with no prior mic grant | offscreen doc can route freely → capture mode needs no permission at all |
| step 3 `NotAllowedError` | capture mode needs a mic grant in the extension origin first |
| step 4 works only after prompt | sink-id mode must ask per site → the real UX cost of that engine |

## Known limits of this spike

- One capture at a time, no state, no restore, no per-tab bookkeeping.
- `route-ended` only logs and sets a badge; nothing stops the close (nothing can).
- `patch` injects on demand, so it misses media created before the click.

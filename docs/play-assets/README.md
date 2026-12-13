# Play store assets

Built artefacts for the Google Play listing, with the source that made them so
a change is a re-render rather than a redraw.

| File | What it is |
|---|---|
| `contour-feature-graphic-1024x500.png` | The feature graphic. 24-bit RGB, no alpha, as Play requires. |
| `feature-graphic.source.html` | The page it is screenshotted from, at 1024×500, device scale 1. |

Re-render:

```bash
~/.venvs/diagram/bin/python -c "
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_context(viewport={'width':1024,'height':500},device_scale_factor=1).new_page()
    pg.goto('file://$PWD/docs/play-assets/feature-graphic.source.html'); pg.wait_for_timeout(500)
    pg.screenshot(path='/tmp/fg.png'); b.close()"
ffmpeg -y -i /tmp/fg.png -pix_fmt rgb24 docs/play-assets/contour-feature-graphic-1024x500.png
```

The `-pix_fmt rgb24` is not optional: Chromium writes RGBA, and Play wants a
24-bit PNG with no alpha channel.

## What the design is answering

Play Console Help, "Add preview assets to showcase your app", read 13 December
2026. **Required: "You must provide a feature graphic to publish your store
listing."** It is displayed as the cover image for the preview video, and in
the large-format app collections Google uses to merchandise apps across Play
and its other properties.

The first version of this graphic was built against an assumption rather than
that page, and got three things backwards. They are recorded because each is
the opposite of what looks sensible:

- **The cutoff zones are the left and right edges; the centre is the safe
  zone.** Google: "Keep prominent visuals and the focal point towards the
  center", and "avoid placing key elements (for example, brand logo, app name,
  primary slogan, and main UI) in the cutoff zones". The first version put the
  name and slogan hard left to dodge the play button. All key elements now sit
  between x=233 and x=791, and the background is restricted to the edges as the
  guidance asks. Some formats overlay UI regardless; failing the focal-point
  rule costs eligibility for those formats, which is most of the asset's value.
- **Do not lead with the app icon.** "Do not use prominent branding that is
  similar to your app icon, as this will cause duplications when shown in
  context with your app icon." The mark is therefore absent: the contour field
  is the branding element, an extension of the icon rather than a copy of it.
- **Not near-black** — with one deliberate exception, below. "Avoid using pure
  white or dark gray. These colors can blend in with the Play Store
  background."

## The art is the app's own entrance, not an invention

A version of this graphic used a field of generated contour lines: a literal
pun on the app's name, and a shape that appears **nowhere in the product**.
Roy named the real identity on 13 December 2026 — dark ground, a blue bloom
behind the mark, a rising price line — and he was describing something exact.
It is `packages/ui/src/TradingBackdrop.tsx`, the entrance backdrop, in three
layers:

```
bg-neutral-950
+ radial-gradient(120% 75% at 50% 28%, rgba(59,130,246,0.10), … 58%)
+ polyline LINE, #3b82f6, opacity 0.18
+ vignette
```

This graphic is those three layers, in that order, with **the polyline's points
copied from `TradingBackdrop.tsx` rather than redrawn** — the same rule the
mark follows with `generate-icons.mjs`, for the same reason: a second hand-made
copy is how two surfaces drift apart.

Two values are amplified, because a store thumbnail is not a phone held at
arm's length: the glow goes 0.10 → 0.54 and the line 0.18 → 0.55. The line
also moves below the wordmark. In the app it crosses the upper area behind a
login form; here that is where the name sits, and the app's line is near-flat
by design, so across a 1024×500 crop it read as a squiggle through the
lettering rather than as a chart.

**This is the deliberate departure from Play's colour advice.** The ground is
`#0a0a0a`, which is the "dark gray" the guidance warns blends into the store
background. It stands because the alternative — a bright blue plate — is a
world this app does not have, and the bloom at the centre is vivid enough that
the plate does not read as flat dark. If the listing ever looks lost in a
collection, raise the bloom before abandoning the ground.

**The line carries the breadth claim, not the refusals.** "No account, no ads,
no limits" is the position and is already the film's opening caption; the
graphic is the one surface seen *before* pressing play, so it answers "what is
this". Neither line uses a word Play's Metadata policy bans — see BRAND.md,
"Talking to people who are not the owner".

**If the mark is ever wanted here**, take it from `scripts/generate-icons.mjs`
including its `GROW = 512/474` windowing, never redrawn: `docs/play-release.md`
requires the geometry come from the generator so the store icon and the
launcher icon cannot drift.

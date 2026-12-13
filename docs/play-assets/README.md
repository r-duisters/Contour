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
- **Not near-black.** "Avoid using pure white or dark gray. These colors can
  blend in with the Play Store background." `BRAND.md` makes `#0a0a0a` the
  app's ground, and that is right inside the app and wrong here — the ground is
  brand blue, with the icon's own `#2563eb` at its heart.

**The field is the name.** `BRAND.md`: "A contour line joins points of equal
value, and a field of them is how a gradient is drawn on a flat page — which is
what this app does to a portfolio." The rings are generated from a closed polar
function, not drawn, so they are reproducible and carry no stock-art licence.

**The line carries the breadth claim, not the refusals.** "No account, no ads,
no limits" is the position and is already the film's opening caption; the
graphic is the one surface seen *before* pressing play, so it answers "what is
this". Neither line uses a word Play's Metadata policy bans — see BRAND.md,
"Talking to people who are not the owner".

**If the mark is ever wanted here**, take it from `scripts/generate-icons.mjs`
including its `GROW = 512/474` windowing, never redrawn: `docs/play-release.md`
requires the geometry come from the generator so the store icon and the
launcher icon cannot drift.

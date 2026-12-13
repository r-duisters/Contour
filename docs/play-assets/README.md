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

**Play draws a play button over the centre of this image** whenever the preview
video does not autoplay — this graphic *is* the video's cover art, not a
separate banner. So the centre is deliberately empty: every piece of content
ends by x=432, and a 100px button centred at (512, 250) clears it by 30px.
Measured rather than eyeballed — the play-button disc has a maximum luminance
of 24 out of 255, which is faint contour line and nothing else.

**The field is the name.** `BRAND.md`: "A contour line joins points of equal
value, and a field of them is how a gradient is drawn on a flat page — which is
what this app does to a portfolio." The rings are generated from a closed polar
function, not drawn, so they are reproducible and carry no stock-art licence.

**The mark is copied from `scripts/generate-icons.mjs`**, including its
`GROW = 512/474` windowing — `docs/play-release.md` requires the geometry come
from the generator so the store icon and the launcher icon cannot drift. Do not
redraw it here; if the mark changes, change the generator.

**Dark, not brand blue.** `BRAND.md` makes `#0a0a0a` the ground and blue the
accent, and the film opens on a dark frame — a blue cover cutting to a dark
video is a jolt the listing does not need.

**The line carries the breadth claim, not the refusals.** "No account, no ads,
no limits" is the position and it is already the film's opening caption; the
graphic is the one surface a viewer sees *before* pressing play, so it answers
"what is this" rather than "what are its terms". Neither line uses a word
Play's Metadata policy bans — see BRAND.md, "Talking to people who are not the
owner".

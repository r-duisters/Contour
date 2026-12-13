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
- **Do not lead with the app icon** — overruled, deliberately, below. "Do not
  use prominent branding that is similar to your app icon, as this will cause
  duplications when shown in context with your app icon." 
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

**Nothing is amplified.** An earlier version pushed the glow to 0.54 and the
line to 0.55 "because a thumbnail is not a phone held at arm's length", and it
stopped looking like the app — the blue became the subject rather than the
ground the mark sits on. The values here are the component's own. The line is
moved below the wordmark, which is the one change: in the app it crosses the
upper area behind a login form, and here that is where the name sits.

**Every size is an app token, not a judgement:**

| Element | Value | Source |
|---|---|---|
| Disc | 112px | `LOCK_DISC_PX`, which `SPLASH_DISC_PX` equals |
| Mark inside it | `0.86 × disc` | `MarkTile`: `ContourMark size={size * 0.86}` |
| Disc glow | `0 0 60px rgba(37,99,235,0.45)` | `MarkTile`'s `glow` |
| Wordmark | 42px / 600 / `-0.025em` | BRAND.md headline figure, the app's largest type |
| Sub-line | 16px, `#a3a3a3` | BRAND.md body + secondary text |
| Typeface | Geist | BRAND.md: "Geist Sans for everything" |

Geist is embedded as a base64 variable woff2 (latin subset, SIL OFL 1.1) taken
from the app's own Next font cache, so the graphic renders in the typeface the
app ships rather than a system stack that merely resembles it.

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

## The mark is here on purpose, against Play's advice

Play warns that prominent branding resembling the app icon duplicates when the
graphic is shown beside the real icon, and an earlier version left the mark out
for that reason. Roy overruled it on 13 December 2026: the disc and the mark
*are* the brand, a graphic that omits them is not this app's, and the duplicate
only occurs on surfaces that show both. **Consistency with what a person sees
when they open the app beats a highly-recommended note about a layout
collision.**

**The proportion is taken from the generator, not chosen.**
`scripts/generate-icons.mjs` builds the splash as
`markGroup(SPLASH_CANVAS_DP, DISC_DP * 0.86)` with `scale = size / 474`, so the
glyph is **0.86 of the disc diameter** and the `474` carries the same
`GROW = 512/474` windowing `ContourMark` uses. Reproduced here as an SVG of
width `0.86 × D` over a 512 viewBox with `scale(512/474)`, which puts the
ring's radius at 0.5806 of the disc radius — the splash's own number. Change
the generator if the mark changes; never retune these by eye.

The lockup is vertical because the splash is: a disc alone on a dark field with
the bloom behind it.

## The known cost of drawing it at app size

Play renders the feature graphic at roughly the device width — about 400px on
a phone, a scale of 0.39. **The 16px sub-line lands at about 6px there and
cannot be read.** The 42px wordmark lands at 16px and survives.

This is recorded rather than silently corrected, because the fix is a choice
and not a detail. Three ways out, cheapest first:

1. **Drop the sub-line.** The splash carries no text at all, so a graphic of
   mark plus wordmark is the *most* app-true version, not a compromise. The
   breadth claim is already in the listing and in the film's caption at 7.8s.
2. **Scale the whole composition by one factor.** Every ratio above is
   preserved exactly; only the canvas-relative size changes. k≈1.5 puts the
   sub-line at a readable 9–10px in the listing.
3. **Leave it.** It reads at full size on the Play web listing and in the
   large-format collections, which is where the asset earns its place.

# Play Store preview video — storyboard

The edit plan for Contour's store-listing video. `CAPTURE-BRIEF.md` §4 says what
to *record*; this says what the video *is* — order, length, on-screen copy, and
what gets left out.

Written 12 December 2026. Target build **497940 or later** (see Risks).

---

## What Play actually does with this video

From Play Console Help, *Add preview assets to showcase your app*, read
2026-12-12. These are the constraints the cut below is built around, and the
first three are the ones that change the structure:

- **It autoplays muted, and only the first 30 seconds.** Past 0:30 a viewer
  only sees it if they tap. So everything load-bearing happens before 0:30,
  and nothing may depend on sound.
- **When it does not autoplay, Play shows the feature graphic with a play
  button over it.** The 1024x500 graphic is this video's thumbnail. It is still
  an open decision — `CAPTURE-BRIEF.md` §6.
- **Real app footage in the first 10 seconds**, and at least 80% of the whole
  video representative of the experience. "Limit title screens, logos,
  cutscenes." No cold-open logo.
- No people interacting with the device — no fingers in frame.
- Portrait and landscape are both accepted on the listing page.
- A YouTube URL, public or unlisted, **monetisation off**, not age-restricted,
  embeddable, and no extra URL parameters such as a timecode.
- Localise per market where it matters, which argues for on-screen captions
  over a voiceover: captions are cheap to re-cut, a narrator is not.
- Do not repeat what the short description, screenshots and feature graphic
  already say — Play may show them side by side.

## What comparable listings actually do

Checked 12 December 2026, by reading each listing's own markup for the preview
video Play attaches to it. Play puts a "Play trailer" button over the feature
graphic when a listing has one, and the YouTube id sits beside the package
name — so this distinguishes a listing's own video from the ones belonging to
the similar apps further down the page, which is what a naive look would count.

| Listing | Preview video |
|---|---|
| Delta by eToro (`io.getdelta.android`, 1M+) | none |
| getquin (`com.getquin.app`, 100k+) | none |
| Parqet (`com.parqet`, 100k+) | none |
| Stock Events (`app.stockevents.android`, 500k+) | none |
| Proton Pass (`proton.android.pass`) | none |
| Obsidian (`md.obsidian`, 5M+) | none — 20 screenshots and no video |
| CoinStats (`com.coinstats.crypto.portfolio`, 1M+) | yes, **20 seconds** |
| Headspace (`com.getsomeheadspace.android`) | yes, **126 seconds** |

**Most of this category does not ship one at all.** Four direct competitors and
two of the best-known privacy-first apps have no preview video. Whatever we
make is therefore the only moving thing on any of these pages — an argument for
making it, and an argument against spending a fortnight on it.

**The one direct competitor who did, made it twenty seconds.** CoinStats'
"Track all your wallets & exchanges from one place" (2022) runs 0:20 and
carries no caption track at all, including none auto-generated — which on
YouTube means no detected speech, so it is music or silence with on-screen type.
Both of those choices are the ones below, arrived at independently.

**Headspace is the mistake to avoid**, and it is instructive because the money
was not the problem. "Using the Headspace App" runs 2:06, is narrated, and is
plainly a help video pointed at the listing rather than a store asset: 96 of
its 126 seconds are past the autoplay cutoff and will be seen by almost nobody.
That is the same error the capture brief's 45-to-60-second plan was about to
make, at twice the length.

The discovery content *around* these apps is not short at all — the top YouTube
results for Delta, getquin and Parqet are reviewer videos of 8 to 25 minutes,
none of them made by the developer. Useful to know, and a separate job from
this one.

## The one disagreement with the capture brief

`CAPTURE-BRIEF.md` calls beat 9 — the airplane-mode shot — "the pitch", and
then schedules it at **0:49–0:57 of a 45-to-60-second cut**. Autoplay has
stopped nineteen seconds earlier. The one thing a server-backed tracker cannot
show would be seen only by people who tapped.

So this cut is **28 seconds**, fits inside the autoplay window with headroom,
and puts offline at **0:08**. Markets, the setup wizard and the CSV import come
out of the master entirely and become the material for the short cuts.

---

## What the first takes show

Four clips came off the phone on 12 December 2026 — `b2-scroll`, `b4-asset`,
`b5-insights`, `b6-markets`. Five files arrived, but two are byte-identical
(`md5 af08a152…`), so `b4-asset` was uploaded twice rather than shot twice.

**They are the wrong shape, and it is not a crop away.** Every clip is
1080x2340 — the Samsung's own panel, not the 1080x1920 the brief asks for.
1080x2340 is 1:2.167, past the 2:1 ceiling Play documents for phone
screenshots, so these frames cannot ship as stills at all. For the video the
fix is a *pillarbox*, not a crop: scale to 886x1920 and pad to 1080x1920 on
`#0a0a0a`, 97px a side. A centre crop would have to choose between the status
bar and the tab bar, and the offline beat needs the status bar — the airplane
glyph is the whole proof — while every other beat needs the tab bar to show
there is an app around the screen. Padding keeps both and reads as deliberate
on a dark field.

**Three of the four are under-sampled.** Frames divided by duration:
`b2-scroll` 30.2fps, `b4-asset` 15.3, `b5-insights` 16.9, `b6-markets` 10.5.
`adb shell screenrecord` emits a frame when the screen changes, so a slow
scroll records as a slideshow. Only `b2-scroll` is at rate. The brief already
names the fix — `scrcpy --record` — and it is now the default, not the
fallback.

**What is in frame that should not be.**

- `b4-asset` carries `StaleNote` — "Showing values from 8:07:22 PM while
  refreshing…", seconds and all — under the header for about a second.
- `b4-asset`'s 1D chart prints its x-axis as `11   11   11`: three identical
  labels. Cosmetic, in shot, and worth a look regardless of the video.
- `b6-markets` opens on "Loading the board…" for about a second of dead screen.
- `b4-asset` never reaches the transaction rows. Six of its 9.7 seconds are a
  motionless page, which is why its frame rate collapsed.

**The real finding is that the sample portfolio loses.** `b5-insights` lands on
the benchmark table and it is a wall of red: *behind by $4,228.40*,
`-16.58%`, `-13.88%`, `-14.45%`, and an annualised `-88.98%/yr` that is
arithmetically fine over one month and reads as a broken app in a promo frame.
`b6-markets` then opens on Bitcoin `-33.23%` and Ethereum `-27.72%`. Honesty is
this project's whole pitch, and red numbers serve it — but a screen whose every
figure is negative does not read as honest, it reads as broken, and the
viewer has four seconds to tell those apart.

The portfolio reads well elsewhere, and that is where the cut should live:
`+$12,481.55 all time` over a rising chart, NVIDIA's `+$32.24` and realised
`$698.30`, and the concentration block that happens to sit in `b6-markets`'
opening frames — *Cash 49.5% / Stocks 36.5% / Crypto 14.0%, top three 62.5% of
value*. That one is the best-looking screen in the whole capture and nobody
shot it on purpose.

**All of it predates the fixes.** `b2-scroll` shows the sort control reading
"gain %" with NVIDIA at +49.6% ranked below Microsoft at +6.0% — issue #36,
live, in the hero shot. #35's blank dividend row is in the Ledger these clips
never reach. Whatever else is decided, this footage is a rehearsal: the frames
that ship come off a build that has both fixes, with the sample portfolio
removed and re-imported so the euro dividend carries a rate.

## The cut — 20 seconds, portrait

Shortened from 28 after watching CoinStats' 0:20 and seeing what the first
takes actually support. Twenty seconds is the only length in this category with
evidence behind it, and every second past it is a second nobody sees.

Captions are sentence case, British spelling, seven words or fewer, one per
beat, held for the whole beat, lower third, clear of the tab bar, over a short
bottom-up `#0a0a0a` scrim. `BRAND.md` governs the type.

| # | Time | Clip | On screen | Caption |
|---|---|---|---|---|
| 1 | 0:00–0:05 | `b2-scroll` | Portfolio open on the first frame: total, all-time gain, rising chart. Scroll until shares, crypto and cash are in one list. | *Everything you hold, in one list.* |
| 2 | 0:05–0:09 | `b9-offline`, first half | Airplane glyph in the status bar. Cold start. Every row draws with real values. | *In airplane mode.* |
| 3 | 0:09–0:13 | `b9-offline`, second half | To the Ledger, one short scroll. The amber "Prices from … ago" line visible throughout. | *No account, no server. It's on the phone.* |
| 4 | 0:13–0:16 | `b4-asset` (reshoot) | Tap NVDA, let it draw, scroll through to the transaction rows and stop there. | *Down to every trade.* |
| 5 | 0:16–0:18.5 | `b8-privacy` | Privacy mode on. Every figure masks; nothing moves. | *And a way to look at it in public.* |
| 6 | 0:18.5–0:20 | — | End card: the mark on `#2563eb`, the word Contour. | — |

**Beats 2 and 3 are the argument.** Beat 1 earns the right to make it and
beats 4 and 5 show there is a real app underneath. The end card is 1.5
seconds, so non-UI footage stays near 7% — well inside Play's 20%.

**Four beats left the cut**, and each for a reason the footage supplied:
the benchmark (`b5-insights`) and the markets board (`b6-markets`) because
their screens are wholly red; the timeframe sweep because it is the weakest
four seconds in a twenty-second film; and the currency switch because
re-denomination is a thing to read about, not to watch — a figure changing
from €2,500 to $2,661 means nothing without the sentence that explains it.
All four become screenshots, where a caption can do the work.

**Cuts, not transitions.** Hard cut everywhere, no device frame. One
exception: a 4-frame dip to `#0a0a0a` before beat 2, because the viewer has to
register that the app was restarted.

**Show taps on** for beats 4 and 5 (`Developer options → Show taps`). A tap dot
is not a finger, so Play's rule is untouched. My call; reverse it if it looks
cheap.

**Audio.** A quiet bed, no voiceover, no stingers. CoinStats' trailer carries
no speech at all, auto-captions included, which is the same choice.

**Format.** Capture with `scrcpy --record`, not `screenrecord`. Master at
1080x1920 / 30fps H.264, each clip scaled to 886x1920 and padded on `#0a0a0a`:

```
ffmpeg -i in.mp4 -vf "scale=886:1920,pad=1080:1920:97:0:#0a0a0a,fps=30" -c:v libx264 -crf 18 out.mp4
```

Upload unlisted, monetisation off, embeddable, bare watch URL into Console.

## The screenshots, which carry more weight than the video

Play shows up to eight phone screenshots, and the **first two appear in search
results** — they are seen by people who never open the listing, which is more
than the video will ever reach. They must be captured at 1080x1920 (an AVD, or
`scrcpy` plus a pillarbox), not on the 2340-tall panel.

Order matters; this is the argument in sequence:

| # | Screen | Why it is here |
|---|---|---|
| 1 | Portfolio, scrolled so shares, crypto and cash share the frame | The one-sentence pitch, and the strongest frame in the capture |
| 2 | Offline: airplane glyph plus a fully drawn portfolio | The claim nothing else on the shelf makes. Second, because search shows two |
| 3 | Asset page: NVDA tiles — since bought, average cost, cost basis, realised, fees | Depth. The screen that says this is not a price ticker |
| 4 | Insights → Balance between assets: the concentration block | The best-looking screen in the whole capture, and the only Insights frame that is not red |
| 5 | Ledger, including a non-USD row with its converted amount | What #35 was blocking, and the proof that currencies are handled |
| 6 | Privacy mode, mid-mask | Memorable, and unlike anything else on the shelf |
| 7 | Settings → display currency, with the list open | Where the thirty currencies become visible as a fact |
| 8 | Markets board | Last on purpose: it is the least distinctive thing the app does |

Every shot comes from the bundled sample portfolio, never Roy's own — capture
brief rule 1.1, and it does not relax for a still.

## What is deliberately not in it

- **Markets.** It is the one screen that does not argue the product: a ranked
  board of movers is what every tracker has, and it is the screen whose data
  comes from outside. Keeping it would cost three seconds of the offline beat.
- **The setup wizard** (`s1-setup`). An opening on a wizard asks the viewer to
  imagine the app instead of showing it.
- **The CSV import** (`s2-import`). It matters to someone already convinced.
- **Everything in `CAPTURE-BRIEF.md` §5**, unchanged: no real portfolio, no
  light mode, no risk metric off BTCUSDT, no Backtest, Analyze or Alerts, no
  system dialogs, no visible email address or file path.

## The two short cuts, from the same master

- **15 seconds, social.** Beats 1, 3, 4, 8. The offline claim and nothing else.
- **6 seconds, teaser.** Beat 3 alone, with the caption, and the end card.

---

## Risks, worst first

1. **Beats 3 and 4 depend on issue #33, which is fixed in code and unverified
   on a device.** Build 497940 is the one to test: install it, open it *with
   signal* so prices are remembered, force-stop, then airplane mode. If the
   values come back blank or the amber line is missing, this video has no Act 2
   and the structure has to change. Nothing else in the cut is at risk, and
   nothing is worth shooting until this is answered.
2. **Beat 4 shows the Ledger, where issue #35 draws the EUR dividend with no
   amount at all.** Same frame, different bug.
3. **Prices are live.** Shoot every beat in one sitting or the figures will
   disagree between cuts.
4. **The feature graphic is the poster frame** and does not exist yet.

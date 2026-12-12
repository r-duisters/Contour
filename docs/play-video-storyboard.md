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

## The cut — 28 seconds, portrait

Captions are sentence case, British spelling, seven words or fewer, one per
beat, held for the whole beat. They sit in the lower third, clear of the tab
bar, over a short bottom-up `#0a0a0a` gradient scrim so the type holds against
a chart. `BRAND.md` governs the type.

| # | Time | Clip | On screen | Caption |
|---|---|---|---|---|
| 1 | 0:00–0:04 | `b1-open` + head of `b2-scroll` | Portfolio already open — total value and day change in frame on the first frame. Slow scroll until shares and crypto are visible together. | *Everything you hold, in one list.* |
| 2 | 0:04–0:08 | `b3-timeframe` | 1M, then 1Y, then All. About a second each so the chart settles. | *Your own history, as far back as it goes.* |
| 3 | 0:08–0:11 | `b9-offline`, first half | Airplane-mode glyph in the status bar. Cold open of the app. The portfolio draws with real values on every row. | *In airplane mode.* |
| 4 | 0:11–0:15 | `b9-offline`, second half | To the Ledger and a short scroll. The amber "Prices from … ago" line is visible and stays visible. | *No account, no server. It is already on the phone.* |
| 5 | 0:15–0:18 | `b4-asset` | Tap NVDA, let the page draw, scroll once to the transaction rows. | *Every holding, down to its own trades.* |
| 6 | 0:18–0:21 | `b5-insights` | Benchmark, then scroll to contributors. | *What made the money, and what cost it.* |
| 7 | 0:21–0:24 | `b7-currency` | Settings, EUR to USD, back to Portfolio so the figures re-denominate on screen. | *Converted at the rate on the day you traded.* |
| 8 | 0:24–0:26.5 | `b8-privacy` | Privacy mode on. Every figure masks, the layout does not move. | *And a way to look at it in public.* |
| 9 | 0:26.5–0:28 | — | End card: the mark on identity blue `#2563eb`, the word Contour, nothing else. | — |

Beats 3 and 4 are the argument; everything before them earns the right to make
it, and everything after shows there is a real app underneath. The end card is
1.5 seconds, which keeps non-UI footage near 5% — well inside Play's 20%.

**Cuts, not transitions.** Hard cut on every boundary. No wipes, no zooms, no
device frame. One exception: a 4-frame dip to `#0a0a0a` between beat 2 and beat
3, because the viewer has to notice that the app was restarted.

**Show taps on** (`Developer options → Show taps`) for beats 2, 5, 6, 7 and 8.
Without it, a timeframe changing itself reads as a stock animation rather than
as the app responding. A tap dot is not a finger, so Play's rule is untouched.
My call, not the brief's — reverse it if the dots look cheap in the edit.

**Audio.** Nothing is needed for the autoplay, but a silent video reads as
broken when someone taps it. A quiet bed, no voiceover, no stingers on the cuts.

**Format.** 1080x1920 at 30fps, H.264 MP4. Portrait because every frame is a
portrait phone screen — letterboxing it into 16:9 would spend two thirds of the
frame on black. Upload unlisted first, monetisation off, embeddable, and paste
the bare watch URL into Play Console.

---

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

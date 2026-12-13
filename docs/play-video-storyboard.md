# Play Store preview video — storyboard

**`BRAND.md` is the authority for everything said on screen**, under "Talking
to people who are not the owner": the position, the claims that may not be
made, the reading floor, and the rules for naming somebody else's product.
This file is the edit record for one film.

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

**The frame rates look alarming and are not.** Frames divided by duration
gives `b6-markets` 10.5fps, `b7-currency` 1.7 and `b8-privacy` 1.5, which reads
as a slideshow and is not one: `screenrecord` emits a frame when the screen
changes, and 92 to 95% of the frames in every clip sit under 50ms from the
next. The motion is captured at 20 to 60fps throughout. What the low average
measures is *stillness* — every clip opens with a two-second static hold, and
most carry another three to four seconds of it in the middle.

That is still worth knowing, because it says how much film there actually is.
`b4-asset` is 9.7 seconds long and holds about 3 seconds of motion;
`b7-currency` holds 0.7; `b8-privacy` holds 0.4. The beats below are cut to
what exists rather than to what the durations suggest, and `screenrecord`
stays — there is nothing wrong with it. Give the encoder a constant rate on
the way out (`fps=30`) so the still stretches become duplicate frames rather
than long-held ones.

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

**The currency switch and privacy mode arrived next, and both work.**
`b7-currency` turns `$31,197.45` into `€28.836,23` with European separators
throughout, every row converted, the chart's own axis with it — and takes
about 700ms end to end. `b8-privacy` masks every value to `•••••` while
keeping each percentage and each weight (`USD · ••••• · 32.1%`), with the
layout unmoved, and the toggle relabels itself from "Hide amounts" to
"Amounts hidden / Percentages still show". Both are better than the storyboard
assumed. `b5-insights` was sent a second time and is the same bytes as the
first; there is no new take of it.

**And the currency switch flashes the first-run empty state.** Between the
save and the converted figures, `PortfolioScreen` draws *"Nothing here yet.
Create a portfolio to start tracking…"* — measured at 85ms here, followed by
about 550ms of the old USD figures. The cause is not the currency change:
`portfolios` is `useState([])` and the empty state is guarded only by
`!selectedId && portfolios.length === 0`, so it renders in the gap before any
list resolves. That gap exists on every launch too. It is filed separately;
for the capture it is one more reason the currency beat is a still.

**All of it predates the fixes.** `b2-scroll` shows the sort control reading
"gain %" with NVIDIA at +49.6% ranked below Microsoft at +6.0% — issue #36,
live, in the hero shot. #35's blank dividend row is in the Ledger these clips
never reach. Whatever else is decided, this footage is a rehearsal: the frames
that ship come off a build that has both fixes, with the sample portfolio
removed and re-imported so the euro dividend carries a rate.

## The cut — 25 seconds, portrait

Opens on the splash and makes room for import and export, both asked for on
12 December. Twenty-five still sits inside the thirty that autoplay, which is
the only hard line here.

Captions are sentence case, British spelling, seven words or fewer, one per
beat, held for the whole beat, lower third, clear of the tab bar, over a short
bottom-up `#0a0a0a` scrim. `BRAND.md` governs the type.

| # | Time | Clip | On screen | Caption |
|---|---|---|---|---|
| 1 | 0:00–0:01.5 | `b0-splash` | The mark on `#0a0a0a`, resolving straight into the portfolio. No cut between them — the app's own handoff is the transition. | — |
| 2 | 0:01.5–0:06 | `b2-scroll` | Total, all-time gain, rising chart. Scroll until shares, crypto and cash are in one list. | *Everything you hold, in one list.* |
| 3 | 0:06–0:10 | `b9-offline`, first half | Airplane glyph in the status bar. Cold start — the same splash as beat 1, now with the glyph above it. Every row draws with real values. | *In airplane mode.* |
| 4 | 0:10–0:13.5 | `b9-offline`, second half | To the Ledger, one short scroll. The "Prices from … ago" line visible throughout. | *No account, no server. It's on the phone.* |
| 5 | 0:13.5–0:18 | `b10-import-export` | More → Portfolio data. Pick a Delta CSV, let the rows land in the Ledger. Then the export button, and the share sheet opening. | *Bring your history in. Take it out again.* |
| 6 | 0:18–0:21 | `b4-asset` (reshoot) | Tap NVDA, let it draw, scroll through to the transaction rows and stop there. | *Down to every trade.* |
| 7 | 0:21–0:23.5 | `b8-privacy` | Privacy mode on. Every value masks to `•••••`; every percentage stays; nothing moves. | *And a way to look at it in public.* |
| 8 | 0:23.5–0:25 | — | End card: the mark on `#2563eb`, the word Contour. | — |

**The splash costs the most valuable second in the film**, and is worth it
twice over: it is what the app really does, and it sets up beat 3, where the
identical sequence replays under an airplane glyph. The viewer recognises the
second one because they saw the first. Keep it to 1.5 seconds — `b0-splash`
should be trimmed to the mark and its resolve, not the whole entrance. If it
ever reads as dead air, cut it to 1.0 and give the time to beat 5.

**Beats 3, 4 and 5 are the argument.** Offline says the data is yours;
import and export says it stays yours — a portfolio you can walk out with is
the other half of a portfolio no server holds. Together they are nine of the
twenty-five seconds, which is the right proportion.

**Three beats left the cut**, each for a reason the footage supplied: the
benchmark and the markets board because their screens are wholly red, and the
currency switch because re-denomination needs a sentence to mean anything and
because it flashes the first-run empty state on the way (see above). All three
become screenshots, where a caption can do the work.

**Cuts, not transitions.** Hard cut everywhere, no device frame. Beat 1 into
beat 2 is not a cut at all — let the app's own splash-to-portfolio handoff
carry it. One dip to `#0a0a0a`, 4 frames, before beat 3, because the viewer has
to register that the app was restarted.

**Show taps on** for beats 5, 6 and 7 (`Developer options → Show taps`). A tap
dot is not a finger, so Play's rule is untouched. My call; reverse it if it
looks cheap.

**Audio.** A quiet bed, no voiceover, no stingers. CoinStats' trailer carries
no speech at all, auto-captions included, which is the same choice.

**Format.** Master at 1080x1920 / 30fps H.264. Each clip scaled to 886x1920 and
padded on `#0a0a0a`, and forced to a constant rate so the still stretches
become duplicate frames:

```
ffmpeg -i in.mp4 -vf "scale=886:1920,pad=1080:1920:97:0:#0a0a0a,fps=30" \
       -c:v libx264 -crf 18 -pix_fmt yuv420p out.mp4
```

Upload unlisted, monetisation off, embeddable, bare watch URL into Console.

## The capture list, for whoever shoots it

Everything below comes from the bundled **sample portfolio**, never Roy's own —
capture brief rule 1.1, and it does not relax for a still. Shoot on a build
carrying the #35 and #36 fixes, with the sample portfolio removed and
re-imported so the euro dividend carries a rate.

`adb shell screenrecord` is fine — see the note above about frame rates. Hold
two seconds of stillness before and after each action; that headroom is what
the edit cuts into.

| Clip | What to do | Must be in frame |
|---|---|---|
| `b0-splash` | Force-stop, then launch. Stop recording once the portfolio has drawn. | The mark, and the handoff into the portfolio with no black gap |
| `b2-scroll` | Already shot and usable. Reshoot only for the sort-label fix. | Total, all-time gain, and shares + crypto + cash in one list |
| `b9-offline` | Airplane mode on. Force-stop. Launch. Let the portfolio draw fully, then go to the Ledger and scroll once. | The airplane glyph for the whole clip; real values on every row; the "Prices from … ago" line |
| `b10-import-export` | More → Portfolio data. Import a Delta CSV and let the rows land. Then tap an export and let the share sheet open. | The file picker, the rows arriving, the export button, the share sheet |
| `b4-asset` | Tap NVDA from the portfolio. Let the page draw. Scroll all the way to the transaction rows and stop on them. | The cost tiles **and** the transaction rows — the previous take never reached them |
| `b8-privacy` | More → Hide amounts. Close the sheet. Let the masked portfolio sit. | The masked portfolio, held for two seconds. Previous take gave it 0.4s |

Spares worth having: the Insights concentration block (*Balance between
assets*), and a Ledger scroll that includes the euro dividend row.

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

The currency switch earns slot 7 rather than a beat because `€28.836,23` means
nothing beside `$31,197.45` without the line that explains it — and a caption
is exactly that line.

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

## The cut that exists

Built 12 December 2026 with HyperFrames, from the 498031 emulator footage.
The project is **`/home/roy/contour-play-trailer`** — outside this repository,
because it holds ~45 MB of MP4 and the codebase should not. `index.html` is the
whole composition; `cuts/` holds the seven trimmed beats and `footage/` the
originals.

**22.6 s, 1080×1920, 30 fps, silent.**

| # | At | Beat | Caption |
|---|---|---|---|
| 1 | 0.00 | Splash, the mark on the app's ground | — |
| 2 | 1.15 | Portfolio: total, all-time, the curve | Shares, crypto and cash in one total. |
| 3 | 3.15 | Shares, cash and crypto in one list | ″ |
| 4 | 6.15 | Offline, rows still priced, airplane glyph | Your numbers never leave the phone. |
| 5 | 10.75 | Bring data in / take data out | Bring it in from anywhere. Take it out again. |
| 6 | 14.75 | One holding's cost, basis, realised, fees | Every cost, down to the fee. |
| 7 | 17.75 | Values masked, percentages intact | Values hidden, percentages kept. |
| 8 | 19.95 | End card: mark and the name | — |

Three decisions worth keeping:

- **The footage is never scaled.** A push-in on a screen recording resamples
  the UI's text and softens it. Hard cuts only; the captions carry the rhythm.
- **Every beat was re-cut to constant frame rate first.** `screenrecord` writes
  VFR, and a browser seeking a VFR file lands on the nearest *preceding* frame —
  which put the More sheet back on screen in the privacy beat, 1.3 s after it
  had closed. The `cuts/` files are exact; `footage/` is not seekable.
- **The captions sit inside TikTok's and Reels' bottom safe zone** and say so
  with `data-layout-allow-safe-zone`. Clearing those zones would push the type
  over the holdings. This is a Play listing, not a Short.

**It has no sound.** There is no licensed track in the project and an unlicensed
one on a store listing is not worth the risk. A bed can be dropped in as one
`<audio>` element whenever a licence exists.

### Why the captions read as they do

The first set were five feature labels and nothing accumulated: a viewer at
second twenty knew no more about what this is than at second three. Worse, the
strongest claim the app can make was spent as a connectivity footnote — "still
works with no signal" treats on-device storage as a nice-to-have rather than
the thing the whole app is built on.

They now carry one argument, and it is **ownership**: it is all your stuff
(1) → it is on your device, not a server (2) → you can leave with it (3) → it
is exact (4) → it is private (5).

Two are factual claims rather than descriptions, and both are load-bearing:

- **"Your numbers never leave the phone"** — checked against the source, not
  assumed. The device answers every screen from its own SQLite; nothing in
  `packages/data/src/sources` or `services` POSTs anything. Four hosts are
  contacted, all reads: Binance, Yahoo, Frankfurter/ECB, CoinGecko. There is no
  analytics, telemetry or crash-reporting SDK anywhere in the tree — the single
  grep hit for "firebase" is a comment in `device-alerts.tsx` explaining why FCM
  is *not* used. **Numbers** is the exact word: values, quantities and cost
  bases stay; the ticker names go out to fetch prices, and always will.
- **"No account needed"** — true: no account, no telemetry, no sign-up.

If either ever stops being true, the caption is the first thing to change.
Also: all five are declarative. The earlier "Hide the amounts." was an
imperative, which in a trailer reads as an instruction to the viewer rather
than a description of the app.

### Two moments of motion, and why only two

The footage carries its own movement, so the film adds motion in exactly two
places, both of which do a job no caption can.

**The ring on the airplane glyph** (6.65 s, held 3 s). Android draws that glyph
at about 40 px in a 1080 px frame; at the size Play renders a listing card it is
invisible. The caption claims the numbers stay on the phone and the glyph is the
only proof on screen, so the proof is pointed at. It arrives once, holds, and
goes. Overlaying a ring resamples nothing — the rule that the footage is never
scaled still holds.

**The mark's line drawing itself on** (20.42 s, 0.62 s). The end card used to
scale a flat PNG up, which is the generic move. The mark is two paths in
`android/.../ic_launcher_mark.xml` — a closed level curve and a line rising
inside it — so the film now carries those paths as SVG and draws the line.
BRAND.md says *the ring stays quiet*; it does, and only the line moves. That
makes the one authored moment the brand's own idea rather than an imposed one.

The five caption entrances are deliberately identical. They are a subtitle
system, not five opportunities for invention, and varying them would read as
decoration.

**"Open source · AGPL-3.0" on the end card** is a fact, not a tagline — the
repository is public at `github.com/r-duisters/Contour` and the licence file is
AGPL-3.0. It is there because it is the only line in the film a sceptical
viewer can check for themselves, which is what makes the privacy claim worth
more than a promise.

### The splash, and why it could not simply be held longer

The splash reads as a still, but it is not: the disc is static for about 0.6 s
and then blooms a blue glow as Android hands over to the app. Freezing a frame
in the middle of that bloom would have been visible. There is also no more of
it — `b0-splash` has 1.13 s of real splash before a black frame and the
empty-state flash that `docs/carried-forward.md` tracks as #37.

So the cut holds the **opening still frame** for a second with `tpad`, then lets
the real bloom play out at full speed: 2.1 s, all of it genuine footage, with
the only invented part being a repeat of a frame that was already motionless.

Frame 0 is also deliberately not a fade-up from black. The first frame is the
poster on every player, and `check` fails a film whose first frame is empty.

### Blur crossfades, not dissolves

The beats used to hard-cut. They now blur-crossfade over 0.30 s, which was not
the first thing tried: a plain opacity dissolve between two holdings lists is
unreadable mush, because both layers stay sharp and you see double text at the
same size in the same place. Defocusing both layers while they trade places is
what makes the overlap read as a transition rather than a fault — it is the
catalog's "blur crossfade", and it exists for exactly this case.

Outgoing and incoming animate at the same instant. A fade-out followed by a
fade-in is a cut with a dip in it, not a transition.

The 2% scale shift happens only under 18 px of blur, so the rule that the
footage is never scaled still holds where it matters: every frame a viewer
actually reads is unscaled and pixel-crisp.

**The end card dips rather than blurs.** It is a different kind of surface and
should arrive clean.

### The captions are boxes, not text on a wash

The captions used to be white type on a 760 px gradient scrim. It was the
half-measure: holdings rows, and their green and red figures, read straight
through the letters. They now sit in a panel, and two things about it were not
obvious.

**A near-black panel on a near-black app is not a panel.** The first attempt
used `rgba(10,10,10,0.93)` — the app's own ground — so only the hairline said
anything was there. The surface is now `rgba(26,26,26,0.97)`, plainly lighter
than the app behind it, and it reads as a sheet laid over the screen rather
than a hole cut in it.

**The width is fixed at 896 px, not hugged to the text.** An inline box that
hugs its content gives five captions five different widths, and they jump
about as the film runs. One fixed width makes them one object appearing five
times.

The panel also sits lower than the old caption line — `bottom: 210px`, just
above the tab bar. That was not only composition: at the old height the box
covered **Cost basis $988.00** and **Realised $698.30** on the asset beat,
which is the one beat whose caption promises exactly those figures.

### The third caption is about lock-in, not about accounts

It read "Import it, export it. No account needed." That is true and it is also
the smaller claim. The argument this app actually has against a tracker you
would otherwise use is that **it does not hold your data hostage**: you can
arrive from Delta, Binance, Coinbase, Kraken, Trading 212 or DEGIRO, and you can
leave again with a backup or a CSV, and the whole round trip happens on the
phone.

So the caption is now **"Bring it in from anywhere. Take it out again."** —
which is the screen's own two headings, `BRING DATA IN` and `TAKE DATA OUT`,
said back. The beat was already showing the evidence; the caption was naming
something smaller than what was on screen.

"Lock-in" itself stays out of the copy. It is industry vocabulary for a feeling
the two sentences above already give someone without a word for it, and the end
card's `Open source · AGPL-3.0` is the stronger version of the same promise.

"No account needed" is not lost: the beat before it says the numbers never leave
the phone, which cannot be true of something that has an account.

## The second cut, and why the first one hopped

The first cut held still and then jumped, and the reason was not the
transitions. Measuring motion across the raw recordings - mean frame-to-frame
difference at 2 Hz - showed **three of six beats sat on windows where nothing
moved**:

| Beat | Window cut | Where the motion actually was |
|---|---|---|
| offline | `b9-offline` 23.7 +4.9s | one second at 23-24, then four seconds frozen |
| portfolio | `b2-scroll` 0.05 +2.3s | 1.5-7.0; the first second is still |
| asset | `b4-asset` 13.1 +3.3s | the page is static there; it moves 24-41 |

A still frame followed by a cut makes the cut do all the work, which is what
reads as a hop. No transition fixes that, and the blur crossfade had been
papering over it.

**The offline beat is gone.** It was the worst of the three and it was also the
weakest argument - a motionless list with a small aeroplane glyph, asking the
viewer to notice an icon in order to get the point.

### The splash was being thrown away

`b0-splash` is 4.5s and contains the whole launch: home screen, black, the disc,
its blue bloom, and **the portfolio arriving**. The first cut took 2.25-3.40 of
it - the black and the first still disc - and then crossfaded to separate
portfolio footage, inventing a transition the recording already had.

The beat now runs from 2.95, holds the disc's own still frame for 1.4s, and
plays through the bloom into the app. The hand-off from splash to portfolio is
the app's, not the editor's.

### One push, and only one

The portfolio's last frame shows **NVIDIA Corporation $1,020.24**. The asset
page opens on **Holding $1,020.24**. The push-in is aimed at that row and lands
on that figure, so the move is a match rather than a flourish.

It blurs 9px where a crossfade blurs 18, because the point of a push is that
you can see where you are going. It is the only authored camera move in the
film: the footage has none of its own, and a second one would make the first
mean nothing.

### The end card is round

The app's splash - the frame this film opens on - draws a **round** disc. The
end card drew a rounded square. Two shapes for one mark inside twenty seconds
is the kind of thing only the person who made it fails to see.

The card also now carries the claim and its proof on the same frame: *Your
numbers never leave the phone.* above *Open source · AGPL-3.0*. That pairing is
the whole argument - the claim is checkable, and the licence line is how.

The film is **20.8s**, down from 24.8s, with more happening in it.

## The storyboard, as it now stands

Five beats and a card, 21.2s. Each caption advances one step of an argument
rather than labelling what is on screen - the first cut's captions were five
feature names, which is why the film described the app without ever making a
case for it.

| # | Beat | Footage | Caption | What this step is doing |
|---|---|---|---|---|
| 1 | Splash | `b0-splash` 2.95, still frame held 2.2s then the bloom at 0.45x | — | The brand, and the only frame that is allowed to be still |
| 2 | Portfolio | `b2-scroll` 1.30 +3.3s | Shares, crypto and cash. One total. | **What it tracks** — the one thing a listing viewer must learn |
| 3 | Asset | `b4-asset` 12.60 +2.0s, push-in, then 33.60 +2.8s | Every holding, down to the fee. | **How deep it goes** — the caption sits over the literal `fee $1.00` |
| 4 | Data | `b10-export` 2.60 +4.4s | Come from any app. Leave with everything. | **You are not locked in** |
| 5 | Privacy | `b8-privacy` 9.90 +2.6s | No account. Your figures stay on the phone. | **It is yours** |
| 6 | Card | — | Open source, so you can check. · AGPL-3.0 | **And you need not take our word for it** |

The chain matters: step 5 makes a claim and step 6 is the reason to believe it.
That pairing is the whole pitch, and in the first cut both halves were crammed
onto the end card where neither had room to land.

### Two claims checked against the code before they were written

**"Leave with everything"** - `Backup (JSON)` is described in the app itself as
"Everything, and the only file Restore reads back", so the strong form is the
true one.

**"Your figures stay on the phone"** and not *nothing leaves the phone*.
`CLAUDE.md` is explicit: values, quantities, cost bases and history never leave,
**but the tickers do** - pricing a portfolio means naming it. "No cloud" would
have been an overclaim and was cut for that reason.

### The splash, third attempt

It now holds the disc's own still frame for 2.2s, then plays the blue bloom at
**0.45x** so it reads as the moment it is, and dissolves over 0.6s - twice an
ordinary blend - into the loaded portfolio.

It stops at the bloom's peak and does **not** carry on into the app, though the
recording does. The real cold start flashes *"Could not work out what this
portfolio is worth"* and *"0 transactions"* before the data lands - this is #37
in `docs/carried-forward.md` - and slowing the footage down to make the bloom
readable only made that error more legible. Fix #37 and this beat can play the
app's own hand-off, which is the better version of it.

## The entrance the recordings never had

`docs/android-launch.md` describes an opening none of the footage contains:
after a hold, "the backdrop fades up over `GROUND_MS`, the disc brightens once
with it over `BLOOM_MS`, and the name follows at `ARRIVAL_MS`", and the
fingerprint sheet is requested the moment the entrance lands.

Every screen recording was made on an **unlocked** build. They hold pictures 2
and 3 - a bare blue disc on near-black - and never picture 4, where the world
arrives behind the mark. So the film kept opening on a disc with nothing behind
it, and no amount of re-cutting was going to fix that: the frames do not exist.

Roy supplied a screenshot of the locked app, and it turned out to be
**dimensionally compatible**, which is the only reason this works:

| | mark diameter | mark centre |
|---|---|---|
| footage (1080×1920 emulator) | 294 px | (540.5, 960.5) |
| screenshot (1080×2340, S24) | 336 px | (539.5, 1169.5) |

The screenshot's figure is exactly what `android-launch.md` records as measured
on that device. Scaled by **0.875** and seated, the two marks coincide within
half a pixel, so the wash, the market line behind it, the name and the
fingerprint button fade up **around a mark that never moves**. That is the rule
the whole document exists to defend: *the entrance is one picture, not four that
replace each other.*

Two things were taken off the plate. The **status bar** carried a different
clock and battery from every other beat, and was nobody's business. The
**three-button nav bar** is this phone's, where the rest of the film is on
gesture navigation; it is masked to the ground colour.

**The ripple is authored, and that is the honest limit of a still.** Tapping
that button is how the app unlocks, so nothing is invented about the behaviour -
but the real unlock animation and the real hand-off into the portfolio are not
in the plate. A four-second recording of a cold start on a locked phone would
replace both, and is the best remaining upgrade to the opening.

### The opening is now real device footage, and what was excluded from it

Three recordings were supplied. Only one is in the film.

**`Screen_Recording_20260829_215205` — not used, wrong build.** Its mark travels
about 600px and comes to rest at y=563 where the current app puts it at
**1169**, dead centre. That is the journey `docs/android-launch.md` records as
removed on 2026-12-12: *"every frame in between existed only to disguise"* a
resting place that did not match the handover. It also reads "Waiting for your
fingerprint…" with no tappable button. Shipping it would advertise an entrance
the app no longer has.

**`Screen_Recording_20261213_010715_Contour` — used, 0.9s to 8.8s only.** From
about 9s it shows a **real portfolio**, and from about 10s a quick-settings
panel carrying the carrier, the Wi-Fi SSID and Bluetooth device names. The cut
stops before the unlock for that reason.

**`Screen_Recording_20261213_010647_One_UI_Home` — not used.** From about 6.5s
it is the recent-apps switcher with a private conversation legible in it. Its
home screen also shows a finance-apps folder naming the owner's brokers and
exchanges.

### What the good recording revealed

The real cold start is: disc at centre, bloom, **about three seconds of black**
while the WebView paints, then the lock resolving. The black is cut out and the
two halves joined. Because the mark is at y=1169 in both, the join is invisible
*on the mark* and the wash, the name and the fingerprint button appear around
it — the rule `android-launch.md` exists to defend.

Seated into the film (crop the status bar, scale 0.875, seat, mask the
three-button nav), the mark measures **294px at (540.5, 960.5)** — identical to
every other beat.

**The ripple is the one authored thing in the opening.** The recording stops
being usable exactly at the unlock, because what the unlock reveals is real
data. So the film rings the button the way a thumb would and dissolves to the
sample portfolio. Tapping that button is how the app unlocks; only the finger
is invented.

To get the real unlock as well, the capture has to **load the sample portfolio
first** and then record the cold start straight through. That removes the
conflict entirely and would replace both the ripple and the dissolve.

### Seating a 20:9 phone in a 16:9 frame

The first seating put the mark at **50.03%** of the film frame - dead centre,
and measurably so - and it still read as sitting low. The measurement was not
wrong; it was answering the wrong question.

The frame had **16px of black masked at the top and 165px at the bottom**,
because the nav bar had to go and the status bar was already cropped. So the
*visible phone screen* was centred at y≈885 while the mark sat at 960. The eye
centres on the lit rectangle, not on the file's dimensions, and against that
rectangle the mark was 75px low.

The fix is to choose the crop **around the mark** rather than cropping the ends
and hoping. The largest window centred on the mark that still clears the status
bar above and the nav bar below is 1030.5px either side:

```
crop=1080:2062:0:139, scale=1006:1920, pad=1080:1920:37:0
```

That fills the full height - no letterbox at all - and puts the mark at
**(538.5, 960.0)**. The visible screen and the frame now have the same centre,
which is the only arrangement where both the measurement and the eye agree.

Two 60px side masks go on at the same time. The right one is only symmetry; the
left one covers Samsung's **Edge panel handle**, a thin white bar on the screen
edge that the first seating left visible in the margin.

### The app beats are captured in a browser, not filmed off a phone

Three faults in the device footage had the same cause, and no amount of
re-cutting fixes any of them: a thumb on a real phone **overshoots, bounces,
and keeps scrolling after the page has ended**, and a screen recorder also
catches the status bar, the nav bar, the launcher wallpaper behind the launch
window, and whatever is in the portfolio at the time.

The app is a Next.js web app whose screens are the same `packages/ui`
components the device renders. So the app beats are now captured by driving it
in Chromium:

- **A throwaway database.** `DATABASE_URL` points at a scratch SQLite file and a
  second dev server runs on **3100**; the owner's real database is never opened,
  and the data on screen is the app's own bundled sample portfolio.
- **The phone layout at native resolution.** A **360x640 CSS viewport at
  device-scale 3** rasterises to exactly 1080x1920. That is the mobile layout -
  bottom tab bar, no desktop nav - and it is never resampled, so the UI's own
  type stays as sharp as the app draws it. Scaling a 390px viewport up to 1080
  would have softened every figure.
- **Scroll is a function of the frame number.** Each frame sets `scrollTop` to
  an eased position and screenshots. The curve is power2.inOut, the same one the
  film's dissolves use, with a still head and tail. It cannot overshoot, bounce,
  or scroll past the end, because no thumb is involved.

What this buys beyond smoothness: no status bar to mask, no nav bar to black
out, no wallpaper leak, no 20:9-into-16:9 seating problem, and **no possibility
of real holdings reaching a frame**.

**The entrance stays device footage.** The lock screen and its fingerprint
button are what an Android cold start does, and a browser has no fingerprint
reader to show.

### HyperFrames drives the film; what it caught that Remotion did not

The cut now lives in `/home/roy/contour-play-trailer/index.html` as one
composition: six `.clip` videos on a single paused GSAP timeline registered at
`window.__timelines["main"]`, plus the fingerprint ripple, four captions and
the end card. `npx hyperframes check` passes with **0 errors** across lint,
runtime, layout, motion and contrast.

Its checks are opinionated in a way a frame compositor is not, and one finding
was a real defect:

- **`line_unread`.** "No account. Your figures stay on the phone." is eight
  words and was on screen **2.07s**, against a floor of 0.5s + 0.3s a word =
  **2.90s**. Nobody could finish it. The beat had been cut to fit the clip
  rather than to fit the line. The browser rig made the fix a parameter rather
  than another take: the privacy capture was re-run one second longer, and the
  caption now holds 3.00s.
- **`outside_safe_zone`** on the end card's claim and licence, against TikTok,
  Reels and Shorts overlay furniture. The deliverable is a Google Play listing,
  which draws no chrome over the video, so both are marked
  `data-layout-allow-safe-zone` rather than moved.
- **`film_silent`** is the known gap: no licensed track. A bed drops in as one
  `<audio>` element.
- **`nested_structure_needs_subcomposition`** on `#tap` and `#endcard` is a
  Studio-timeline ergonomics convention, not a render fault. Left as is.

**One deliberate difference from the Remotion cut.** That one used Inter
through `@remotion/google-fonts`, which fetches at render time. HyperFrames
lints a named family with no local `@font-face`, and Inter is not installed on
this machine, so the composition uses the system sans stack. Shipping the
woff2 into the project and declaring it is the fix if the type has to match.

## The end-card mark, and the captions that did not sell

Two notes from Roy on the HyperFrames cut: the mark on the last frame was not
the same as the splash, and the captions were not selling the app.

**The mark was drawn at the wrong proportion, not the wrong shape.** The paths
in the end card are the right ones — the 512-space ring and tick that
`scripts/generate-icons.mjs` emits — but they were sized by eye. The splash
(`android/app/src/main/res/drawable/contour_splash_icon.xml`) draws that glyph
at `scaleX/scaleY 0.203207` inside a blue disc of radius 56, which makes the
**ring 0.58059 of the disc's radius** and fixes both stroke weights against
the same number. The end card's blue tile is 320px across, so the glyph must
render at `297.3/512` of the viewBox, not the `200/448` it had — a ring of 92.9
instead of 71.4. The proportion is now derived from the splash's own transform
rather than chosen, so the two cannot drift apart by taste.

**The captions described the screen instead of selling the app.** Each old line
named what was visible; none said why a person would want it. The replacements
lead with what the viewer gets:

| Beat | Was | Now |
|---|---|---|
| Portfolio | Shares, crypto and cash. One total. | No account. No ads. No limits. |
| One holding | Every holding, down to the fee. | See what each holding actually made you. |
| Import/export | Come from any app. Leave with everything. | Already in Delta, DEGIRO or Coinbase? Bring it across. |
| Privacy | No account. Your figures stay on the phone. | Your figures never leave your phone. Only you control them. |

Every line still clears the 0.5s + 0.3s-a-word reading floor, and each one now
**ends inside its own shot** rather than across a join — the second caption was
moved from 13.00 to 12.30 for that reason alone. The starts and durations live
twice, on the clip and in the timeline array, which is a drift waiting to
happen; the array carries a comment saying so.

**The import line names three sources, and the screen shows the rest.** I
first wrote this line as Delta-only, on the strength of `delta-csv.ts` and the
app's empty states, and that was wrong: `packages/core/src/import-formats.ts`
carries seven readers — Delta, Binance, Coinbase, Kraken, Trading 212, DEGIRO
and a generic column mapper — and the captured frame shows all eight tiles plus
"Or choose a file and let Contour work out what it is". Checking one importer
and concluding there was one importer is the mistake worth recording: the
module that would have corrected me was one `grep` away, and the caption that
resulted would have undersold the app to every DEGIRO user who saw it.

The line that replaced it names **Delta, DEGIRO and Coinbase** — a tracker, a
broker and a crypto exchange, one of each kind, so the three read as a range
rather than a list. It poses the objection ("already using something else")
instead of describing the screen, and the grid underneath does the naming for
the other five. Caption and image do different work; a caption that reads the
screen aloud is a wasted one. "Bring it all across" also echoes the page's own
heading, BRING DATA IN.

**"Import", never "upload".** The privacy beat four seconds later says the
numbers never leave the phone. *Upload* means sending a file somewhere, so the
two captions would contradict each other on screen — and the claim being
undermined is the strongest one the app has. Nothing is uploaded; a CSV is read
on the device.

## The claim that could not go in the privacy line

The line asked for was "no account, no server, no third parties". The first two
are true. **The third is not, and this project has already made that exact
mistake once.** `CLAUDE.md:64` records it:

> Values, quantities, cost bases and history never leave the phone. **The
> tickers do** — … it is written here rather than glossed because the stronger
> claim, that nothing about the portfolio leaves, was made for months and was
> not true.

Checked against the code rather than the note: `packages/data/src/sources/`
reaches nine third-party hosts — `api.binance.com`, `query1`/`query2`
`.finance.yahoo.com`, `api.coingecko.com`, `api.frankfurter.dev`,
`api.twelvedata.com`, `www.alphavantage.co`, `api.alternative.me`. Pricing a
portfolio means naming it, and the background runner repeats that every half
hour with the app closed.

A docs overclaim is a thing to correct. **The same sentence on a store listing
has to agree with the Data safety declaration filed beside it**, and a listing
that contradicts its own data form is a takedown risk — on the one claim this
app's whole pitch rests on.

The shipped line keeps the rhythm with three true negatives — **no account, no
server, no tracking** (no telemetry, no analytics, no crash payloads) — and
ends on **figures**, which is the precise word: amounts, costs and history
never leave, while the tickers do.

Noting the near miss in the other direction too. "Your *financial information*
never leaves your phone" was adopted earlier in the same session as the
stronger phrasing, and it is — and it is also less accurate, because what you
hold is financial information and it does go out. "Figures" was the defensible
word all along.

**The beat was re-captured rather than the line cut.** Twelve words need 4.10s
against the 0.5s + 0.3s-a-word floor; the privacy clip went from 114 frames to
141 (4.70s), the end card moved to 23.467, and the film is 28.4s — inside the
thirty that autoplay. On the browser rig that is a parameter, which is the
argument for the rig restated: the copy decided the length of the shot, instead
of the shot deciding the copy.

## Three wording styles, and why the shipped script is a mix

Three complete four-beat scripts were drawn over real frames with the caption
at the film's own proportions, each line scored against the reading floor
before it was offered — a line that cannot be held long enough is not an
option, it is a wish.

- **A, plain benefit.** Full sentences stating what you get. Capable, not urgent.
- **B, bare labels.** The register the app's own UI uses. **Not shipped**, and
  the reason is worth keeping: `BRAND.md`'s "bare labels everywhere else" is
  written for a person already *inside* the app, who has the screen to supply
  the context. A store listing has a stranger with four seconds. "Every trade.
  Every fee. Real profit." asks them to assemble the claim themselves. It is
  the right voice in the wrong room.
- **C, switch-led.** Opens on the problem rather than the feature.

**The shipped script takes C for beats 1 and 3 and A for beats 2 and 4.** C's
opening is the only line that gives a browsing stranger a reason to stop — it
names a problem they have instead of a feature we have — and its import line is
tighter for the same job. A wins beats 2 and 4 because C's second line
describes where A's promises: "see what each holding actually made you" beats
"every holding down to the fee".

| Beat | Shipped line | Words | Floor | Held |
|---|---|---|---|---|
| Portfolio | Three apps for one portfolio? | 5 | 2.0s | 2.40s |
| One holding | See what each holding actually made you. | 7 | 2.6s | 2.70s |
| Bring data in | Already in Delta, DEGIRO or Coinbase? Bring it across. | 9 | 3.2s | 3.60s |
| Privacy | No account, no server, no tracking. Your figures never leave your phone. | 12 | 4.1s | 4.10s |

## The caption box, and the rule every surviving treatment obeys

Eight treatments were drawn over the portfolio rows — the hardest plate in the
film, because text and figures sit directly under the caption.

**Every option still standing is opaque, and that is a finding rather than a
preference.** The cut's first attempt was a gradient scrim, and it failed for a
reason that generalises: a gradient *dims* the interface without removing it,
so the viewer gets two competing texts and reads neither. A plain subtitle with
no box fails harder and for the same reason — the UI underneath is itself white
text, so the caption stops being a layer and becomes another row. A shadow
cannot fix a same-colour collision.

The two translucent candidates are instructive. **Frosted glass is the
handsomest treatment of the eight and the only one whose legibility is a
function of the frame behind it** — over the import grid's bright tiles it
thins out. A caption that is beautiful on six beats and marginal on the seventh
is worse than a plain one identical on all eight. **A solid brand panel** clears
AA at 5.2:1 and has the most stopping power on a muted autoplay, but every
accent already on screen is that same blue, so it reads as part of the UI
rather than over it.

**The box that won: near-black, almost square, one brand line along the top.**
Twelve treatments were drawn over the portfolio rows and the chosen one keeps
the app's own card grammar — a hairline border and a restrained radius, rather
than the softer pill the caption used to be — so the captions look like they
came out of the product instead of out of an editor. The 8px brand edge does
what a solid blue panel would do, over about 2% of the area, and so does not
compete with the blue accent already on every screen.

Two details worth writing down. **The mock was drawn at half scale**, in a
540-wide stage, so its 1px border and 1.6% radius are 2px and 14px in the
1080-wide composition; copying the mock's numbers straight across would have
produced a hairline nobody could see. And the panel is **#0d0d0d, barely
lighter than the app's own #0a0a0a ground** — which works only because the
border carries the separation. If it ever reads as mushy against a dark beat,
the fix is the border, not the fill.

Styles 9 and 5 are the two worth remembering as rejected. **A pill that shrinks
to its text is a different size every beat**, so the eye re-finds it four times
instead of learning where it lives — consistency beats charm in something on
screen for two seconds. **Frosted glass was the handsomest of the twelve and
the only one whose legibility is a function of the frame behind it**: over the
import grid's bright tiles it thins out. A caption that is beautiful on six
beats and marginal on the seventh is worse than a plain one identical on all
eight.

## The repositioning, and what it cost the script

The film opened on fragmentation — *"Three apps for one portfolio?"* — because
that is what I argued for. Roy overruled it on 13 December, and the reason the
argument failed is worth keeping: **it mistook our interest for the reader's.**
Plenty of people hold one broker account and no coins at all, and a line about
three apps says nothing to them. Everyone browsing this category, though, has
been asked to make an account, shown ads, or told they have reached a limit.

So the film now states its terms first and its proof last:

| Beat | Line |
|---|---|
| Portfolio | No account. No ads. No limits. |
| One holding | See what each holding actually made you. |
| Bring data in | Already in Delta, DEGIRO or Coinbase? Bring it across. |
| Privacy | Your figures never leave your phone. Only you control them. |

The pairing is better than either line was alone. Beat 1 states the terms and
beat 4 states the control, so **"No account" no longer appears twice** — which
it did while beat 1 carried the fragmentation line and beat 4 carried the full
triple.

**"No limits" is doing work the other two do not.** The category's free tiers
cap portfolios, holdings or transactions and open a paywall at the edge;
checked before it went in frame, there is no cap in the source, no billing
permission in the manifest and no ads SDK in the build. It is also the closest
a store asset may come to the word *free*, which Play's Metadata policy treats
as promotional language — and that policy covers the preview video and the
feature graphic, not only the description.

**Still undecided:** whether beat 3 keeps naming Delta, DEGIRO and Coinbase.
Naming an import format in a feature list is descriptive use; "Already in X?"
addresses that app's users, which is nearer displacement marketing, and Play
lists "data comparison of apps or brands" among its violation examples. With
ownership now leading, it is the only competitive-adjacent line left in the
film, which makes it more conspicuous rather than less. `docs/play-listing.md`
carries the three phrasings in descending order of force.

## A fifth caption, and the dead air that made room for it

Naming Binance and Coinbase in the import beat creates a risk the beat itself
cannot answer: a viewer who sees two crypto exchanges may conclude this is a
crypto tool. **The answer is breadth, and the film had a five-and-a-half-second
hole to put it in.** The asset beat runs 6.8s to 15.3s and carried one caption,
at 12.30 — everything before that was silent.

So: *"Coins, shares and ETFs in one ledger."* at 7.80 for 3.00s. Seven words
against a 2.6s floor. It costs nothing, because the time was already being
spent; it lands one second after the viewer leaves a list holding Apple, Shell,
Ethereum and Microsoft, so the claim is evidenced by the shot they just saw.

**It is phrased as our capability, never as their limitation.** "Binance only
tracks crypto" is true, is the more forceful line, and is a claim about
somebody else's product — the "data comparison of apps or brands" Play names as
a violation. "Coins, shares and ETFs in one ledger" says the same thing about
us and costs the listing nothing. `BRAND.md` carries the rule.

ETFs are safe to name: `packages/data/src/sources/search.ts` restricts Yahoo
results to `EQUITY` and `ETF`, so both resolve deliberately rather than by
accident.

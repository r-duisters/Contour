# Brand and layout guide

For anyone — human or agent — writing UI or copy for this app. It describes
what the app already is, not an aspiration. When a rule here and the code
disagree, the code is probably right and this file needs updating.

## The name

**Contour.** A contour line joins points of equal value, and a field of them is
how a gradient is drawn on a flat page — which is what this app does to a
portfolio. It descends from the app's first name, Nabla (∇, the gradient
operator), and keeps that idea while dropping a word already used by a
healthcare company and a crypto-forex platform.

Write it **Contour**. Never "Contour App", never a tagline.

The mark is a white level curve with a white rise inside it, drawn on the
brand-blue tile (`#2563eb`). The ring is a closed level curve — what the name
means — and the line is the price rising inside it. Both are white because the
blue has moved from the line to the tile: the colour now carries the identity,
and the mark itself is one clean white shape.

Four details are load-bearing, each of them a failure found by drawing it:

- **The ring stays quiet.** The app frames the mark in a circle twice — the
  unlock disc in `BiometricLock`, and Android's adaptive mask, which most
  launchers render round and which cannot be overridden. A ring at that
  frame's weight and brightness competes with it and reads as a misalignment;
  a thin white stroke is clearly subordinate, and the nesting reads as
  deliberate instead. **Weight and contrast decide this, not whether the shape
  is closed** — an earlier version of this rule banned closed containers
  outright and was wrong.
- **One white, not a grey.** Ring and line are the same white so the mark
  reads as a single shape on the tile, and it has to survive at 24px on the
  top bar and 48dp in the launcher. The breathing (`.breath` in `globals.css`)
  is its only motion, and it is in-app only — the launcher icon is a static
  PNG.
- **The blue is on the tile, not the line.** Putting the colour on the
  container gives the app a single, findable footprint on any wallpaper. This
  reverses the older "blue on the line" rule, and was accepted on the launcher
  icon where a black tile vanished into a dark wallpaper (Direction A, #49).
- **It rises.** The line climbs; a descending or inverted mark reads as a loss
  whatever the colour.

**The mark is white on blue, so green, amber and red have no place in it.**
Gain, degraded data and loss keep their meanings on the screen beside it; the
mark never changes colour.

The mark lives in two places that must stay in step: `ContourMark.tsx` for the
screen, and `scripts/generate-icons.mjs` for every icon file. Change one and run
`node scripts/generate-icons.mjs` to redraw the rest.

**The disc is 112dp on every entrance surface** — the Android splash, the app's
own splash, the lock screen — and in one place, the screen's centre, because
Android's splash puts it there and cannot be argued out of it. So opening the
app is one picture rather than four that replace each other, and the mark does
not move at all. Holding the system splash to that size
takes a trick that is invisible in the artwork and easy to delete by accident;
`docs/android-launch.md` has the measurements and the reasoning, and is required
reading before changing any icon file.

## What the app is

A private portfolio tracker for one person, on their own hardware. Crypto and
listed securities side by side, priced in the currency the owner actually
spends. It also runs one trading indicator, which is a feature of the app, not
its identity.

Two consequences that decide most design arguments:

- **No customers, no funnel.** Nothing persuades, upsells or celebrates. There
  is no onboarding to optimise and no engagement to drive.
- **The owner is the only reader.** They know what a cost basis is. Do not
  explain finance to them — explain *this app's* choices when they are not
  obvious.

## Voice

Plain, exact, unhurried. Full sentences in explanatory text; bare labels
everywhere else.

- **Say what a number is, not how it was computed.** "no live price", never
  "no Binance USDT market". Provider names belong in Settings, nowhere else.
- **Be honest about uncertainty.** An unpriced holding shows "—" or "no price"
  and is excluded from totals, with a note saying how many. Never substitute
  zero for unknown. Never clamp a negative balance to make it look tidy.
- **Name the caveat where the number is.** "Value movement over the period.
  Money added or withdrawn in that time counts towards it." — on the figure,
  not in a distant help page.
- **British spelling** for prose ("realised", "unrealised") — but keep code
  identifiers as they are; do not rename fields to chase this.
- Sentence case for headings and buttons: "Add transaction", not "Add
  Transaction".
- Destructive buttons say what they destroy: "Delete portfolio…", "Remove
  CSV-imported transactions…". Trailing ellipsis means a confirmation follows.

### Prose for a reader outside the app

The README, the store listing and the public notes under `docs/` are read by
people deciding whether to trust this. They get one more rule, because the thing
that loses that trust fastest is prose that reads as machine-written.

- **The em dash is the tell.** On 2026-12-13 the README carried 37 across about
  2,700 words, seven of them the same `- **Label** -- description` bullet. A
  reader recognised the file as generated before reading a claim in it. Use a
  comma, a colon, a semicolon or a full stop; the sentence is almost always
  better for it. The budget is one per five hundred words, and
  `scripts/public-prose.test.ts` enforces it per file. **The README sits at
  zero.**
- **Make the point once.** That README argued the same thing twice, in two
  sections, in near-identical sentences. A claim restated is a claim the reader
  starts skimming.
- **End on a fact, not a maxim.** "A tool you can leave without losing anything
  is the only kind worth trusting with a decade of records" sounds like a
  conclusion and tests nothing. Stop at the most concrete sentence already
  there. The preceding line, "If Contour stops suiting you, export and go", was
  the better ending and was already written.
- **Say the thing instead of saying how to take it.** "That is worth saying
  plainly", "it is honest to say so", "that is the thing to know first" all
  label a point rather than making it. Cut the label; if the sentence then says
  too little, the missing fact goes in that spot.
- **One "not X but Y" per document, at most.** "Private by design, not by
  policy" was followed by two sentences drawing exactly that distinction, which
  did it better. The positive statement usually excludes the alternative on its
  own.

The engineering notes are a different register and the dash rule relaxes there,
which is why their budgets are pinned at what they are rather than at zero. Only
prose written to convince somebody holds the strict line.

## Talking to people who are not the owner

Everything above assumes the reader is already inside the app. **"No customers,
no funnel" is true of the product and false of the store listing**, and that is
not a contradiction — they are two rooms with two readers. This section is the
second room: the Play listing, the preview video, the feature graphic, the
README. Written 13 December 2026, after a caption script was drafted in the
in-app register and had to be thrown away.

**What flips.** Persuasion is the job. The reader knows nothing about this app
and owes it four seconds. *Bare labels stop working* — the rule above works
because the screen supplies the context, and a stranger scrolling a store has
no screen. "Every trade. Every fee. Real profit." is correct in the app and
asks a stranger to assemble the claim themselves.

**What holds, and gets stricter.** Plain, exact, unhurried. British spelling,
sentence case. And *be honest about uncertainty* — which outside the app is not
a style rule but an exposure: an overclaim in the product annoys the owner, an
overclaim in a listing is a policy violation and a takedown risk.

### The position

> **No account, no ads, no limits — and only you control the data.**

Lead with the three refusals, because **everyone browsing this category has
met all three** — been asked to make an account, shown ads, or told they had
reached a limit. Control is what they learn second. Portability is what stops
them leaving.

**"No limits" is the one that does unexpected work**, and it is the closest a
store asset may legally come to the word we may not use. The category's free
tiers cap portfolios, holdings or transactions and open a paywall at the edge;
there is no such edge here — no cap in the source, no billing permission in the
manifest, no ads SDK in the build. Check those three before repeating it.

**Fragmentation is a feature, not the thesis.** "Shares, crypto and cash in one
ledger" was tried as the lead and overruled on 13 December 2026: plenty of
people hold one broker account and no coins, and the line says nothing to them.
It belongs in the second paragraph.

**But breadth is the answer to the apps we name, and must appear somewhere.**
An exchange app shows what is on that exchange. Contour holds coins, shares and
ETFs in one ledger with the cash that moves between them, and `search.ts`
restricts Yahoo results to `EQUITY` and `ETF` precisely so both resolve. State
it **as our capability, never as their limitation** — "Coins, shares and ETFs
in one ledger" is a description of this app; "Binance only tracks crypto" is a
claim about somebody else's product, which is the "data comparison of apps or
brands" Play names as a violation. The second says nothing the first does not,
and costs the listing.

### The claim that may never be made

**Never write "fully offline", "nothing leaves your phone", "100% private" or
"no third parties".** `CLAUDE.md` records that the stronger claim was made for
months and was not true: pricing a portfolio means naming it, so the tickers go
to Binance, Yahoo, the ECB and a logo source, and the background runner repeats
that every half hour with the app closed.

The honest version is better copy, because **specificity is what a privacy
claim is worth**: *your figures stay on the device; the ticker symbols are sent
to public price endpoints, because pricing a portfolio means naming it.* That
sentence survives scrutiny from exactly the audience most likely to apply it.

Two rules follow, and neither is optional:

- **The caveat travels with the claim**, in the same block, always. "Not copied
  to any third-party server" is accurate for the data and is good copy — and it
  is only accurate while the "what does leave" paragraph sits beside it.
- **Where there is room to qualify, the word is *figures*, not *financial
  information*.** Amounts, costs and history genuinely never leave; what you
  hold is financial information and it does. The stronger-sounding phrase is
  the less defensible one.
- **Where there is no room — a short description, a caption, a graphic — make
  it a claim about *storage*, not about *transmission*.** "Your portfolio
  never leaves your phone" is false, and narrowing the noun to "figures" to
  rescue it costs the sentence its force. "Your portfolio is **stored only
  on** your phone" is true of the whole portfolio, tickers included: there is
  no account, no server copy and no sync, and a transient price request is not
  storage. The verb is what carries the accuracy here, which is why three
  attempts at finding a safe noun all failed. Once the verb is right, the
  broad noun is safe again: "Your financial details are stored on your phone"
  is both generic and true.
- **"Not shared" is defensible; "never leaves" is not.** This guide briefly
  said the opposite, on a misreading corrected 13 December 2026 — the claim
  was that Play's Data safety form defines sharing as any transfer to a third
  party, so naming a ticker to Binance would contradict the form. It does not.
  Play exempts **ephemeral processing**: data transmitted off device, held
  only in memory and kept no longer than the request needs, is not disclosed
  in the Data safety section, and their worked example is a weather app
  sending a location to fetch a forecast. A price request is that shape. And
  *"sharing refers to transferring user data **collected** from your app"* —
  what is not collected is not shared.

  The distinction that survives: **asking a question is not handing over a
  record.** Contour never sends a quantity, a cost or a value; it asks what a
  ticker is worth. So "your financial details are never shared" is true, while
  "your financial details never leave your phone" is still false, because the
  request itself does leave. Write what is never *sent* or what is never
  *shared*; do not write that nothing leaves.

A listing claim must also agree with the **Data safety declaration** filed
beside it. An inconsistency there is its own policy problem, on the one claim
this app's whole pitch rests on.

### Words Play will not accept

In store metadata — which includes the **preview video and the feature
graphic**, not only the description:

- **"Free"** — promotional language. "Free software under the AGPL" is a
  licence statement and defensible; nothing else is. State the properties
  instead: no account, no ads, no limits. They are more specific anyway.
- **"No subscription"** — arguably price information.
- "Best", "#1", "Top", "New", "Discount", "Sale", download counts, any call to
  action, emoji, special characters, repeated punctuation, capitals for
  emphasis.

### Naming somebody else's product

**Naming an import format is description; addressing its users is marketing.**
"Reads exports from Binance, Coinbase and Trading 212" is what the parser
actually does and is checkable. "Already in Binance, Coinbase or Trading 212?"
addresses those apps' users, which is nearer to displacement marketing — Play
lists "data comparison of apps or brands" among its violation examples.
Defensible, more exposed; decide it deliberately each time.

**Pick which names to use by Play install base, not by category range.** The
preview video first named Delta and DEGIRO — chosen as one tracker and one
broker, for breadth — which are the two *smallest* of the six supported, while
the two largest went unnamed. A reader infers nothing from a category they were
not shown; they recognise their own app or they do not. Measured 13 December
2026: Binance 100M+, Coinbase 50M+, Trading 212 10M+, Kraken 5M+, DEGIRO 1M+,
Delta 1M+. Keep one shares name in any list of three, so it does not read as
crypto-only.

**Comparative copy belongs in the README and in a Show HN post**, where it is
normal and no policy applies. It costs something in a listing beyond the policy
risk: Contour declares **non-trader**, and Google's trader criteria include
managing publishing "as a business". An app with no payment path and a hobby
posture is a strong non-trader record; the same app running
competitive-displacement marketing is a weaker one, and the declaration is what
keeps a home address off the listing.

The grievance worth answering is not "that app got expensive" but **"it changed
under me and I had no recourse"**. State the structural answer — the data is on
the device, the export exists, the licence is AGPL — and it lands harder than
the dig, because it is checkable.

### Copy that appears on screen

For the preview video, the feature graphic and anything else read rather than
clicked:

- **A line needs 0.5 seconds plus 0.3 seconds a word.** Eight words is 2.9
  seconds. A line held for less than its floor has not been read, however good
  it is; size the shot to the sentence, never the sentence to the shot.
- **Caption panels are opaque.** A gradient scrim dims the interface without
  removing it, so the viewer gets two competing texts and reads neither. This
  was tried and rejected in the real cut.
- The current instances live in `docs/internal/launch/play-listing.md` (the
  listing copy) and `docs/internal/launch/play-video-storyboard.md` (the film),
  both internal rather than published. This file governs; those are where it
  has been applied.

## Layout

Mobile first, and mobile means a 390 px phone held one-handed.

| | Phone | md and up |
|---|---|---|
| Page shell | `px-3 py-4` (data-dense) or `px-4 py-5` | `p-8` |
| Max width | full | `max-w-5xl` — every primary screen, and `TopNav`. `max-w-xl` settings · `max-w-4xl` forms |
| Headings | `text-xl` | `text-2xl` |
| Body bottom padding | `pb-20` (clears the tab bar) | `pb-0` |

The bottom padding is applied once, by the shell in `layout.tsx`, not by each
page. A page that adds its own is doubling it.

Portfolio, Markets, Insights, Ledger and Chart share one column, and `TopNav` shares it
too, so the mark sits directly above the page label. Per-type widths were tried
and abandoned: they put the widest shell around the holdings *list* and the
narrowest around the ledger's five-column *table*, and on a desktop the four
screens visibly failed to line up. A page whose content genuinely wants less
room still narrows inside the column rather than shrinking the shell.

**The detail pages share it as well** — an asset, one exchange, Portfolio data.
`TopNav` renders on every desktop page, so any shell narrower than the column
starts its heading to the right of the mark, and moving from a list to the
thing it lists shifts the whole page sideways. They were `max-w-4xl` and
`max-w-3xl` and did exactly that.

The exceptions are the two named above and no others: **settings** and **forms**
are narrow on purpose, because a 1024px-wide form is a worse thing than a
misaligned one.

The chart is the one exception, and only half of one: its bar takes the column
so the eyebrow aligns, while the two panes keep the whole window. Letterboxing
1460 daily bars to match a text column would cost the page the thing it exists
to show.

Rules that keep it coherent:

- **The first screenful is data.** Administration, settings and destructive
  actions live behind More. If a control is not read every day, it does not
  belong on the portfolio page.
- **One question per page.** Portfolio: *what is it worth and what has it done
  over the chosen period* — value and change, nothing else. Insights: *how has
  it performed, and against what* — benchmarks, allocation, contributors,
  activity. Ledger: *what went in, what came out, what it cost* — cost basis,
  unrealised, realised, fees, cash, net invested by year, and the January
  valuation. Markets: *what is the market doing, whether or not you hold it*
  — movers and the largest by market cap. More: *everything else*, the
  indicator chart among them. If two pages answer the same question, one is
  wrong.
- **Progressive disclosure over density.** Rows expand or link; forms hide
  behind a button; timeframes beyond the everyday five hide behind "More" on
  phones and appear inline on desktop.
- **Shared units, not copies.** `StatTile` is the labelled figure,
  `RangePicker` the timeframe control, `PageLabel` the page identity,
  `SubHeading` the tier below a section heading,
  `StaleNote` the "these figures are from a moment ago" line, `EmptyState` the
  muted one-liner standing in for absent rows, `Button` the filled action, and
  `field()` the class every text input, date, number and select wears. Each existed three to thirteen times over with small
  differences before it was extracted; a new local copy is a bug, not a
  variation, and `packages/ui/src/shared-units.test.ts` now fails the build
  rather than waiting for the next audit to count them.
  - `Button` is `variant="primary"` (blue) or `"secondary"` (neutral), with
    `block` for a full-width submit. It always dims when disabled — that used
    to be a coin flip decided by which line the class was copied from — and
    has no hover state, because this guide never gave it one.
- **Never block the screen on the network.** Show cached values immediately and
  say they are stale; let slow parts (charts, history) fill in behind.

## Colour

Dark only. Every surface is painted explicitly; nothing relies on the
browser's colour scheme — `globals.css` sets the ground to `#0a0a0a`
unconditionally. It did not until 2026-08-23: the properties defaulted to
white and went dark only under `prefers-color-scheme`, so a machine set to
light drew every one of these tokens on the wrong ground. This section used to
claim no component read those properties; `body` did. A light mode is tracked
as issue #2 and is a palette, not a ground.

| Role | Token |
|---|---|
| Page ground | `#0a0a0a` (`bg-neutral-950`) |
| Raised surface — card, tile, input | `bg-neutral-900` |
| Hairline, divider | `border-neutral-800` · `divide-neutral-800` |
| Input border | `border-neutral-700` |
| Primary text | `text-white` · `text-neutral-100` |
| Secondary text | `text-neutral-400` |
| Label, caption — the workhorse | `text-neutral-500` |
| Footnote | `text-neutral-600` |
| Action, accent, "you" on a chart | `#3b82f6` — `bg-blue-600` for buttons, `text-blue-500` for active |
| Gain | `text-green-500` (`#22c55e`) |
| Loss | `text-red-500` (`#ef4444`) |
| Warning, degraded data | `text-amber-500` |
| Benchmark, "them" on a chart | `#eab308` |

Three consequences that an audit of the strategy screens had to correct:

- **A state is not a gain.** An enabled alert, a saved file, a completed
  action: none of these are green. They take the accent or stay neutral.
- **A direction is not a sign.** A buy is not a gain and a sell is not a
  loss, so the backtest's trade list colours the cash movement, not the side.
- **The analyser's severities map onto the app's meanings**, not onto a
  generic red/amber/green ladder: a warning is amber (the degraded-data
  colour), information is blue, a suggestion is neutral. Red is reserved for
  money lost, so a red lint row read as a loss.

Green and red mean money moved, never "success" and "error". A destructive
button is red text, not a red block: serious, not alarming. Sign-colour
helpers take the number, not a boolean, so zero reads neutral — a portfolio
that has made exactly nothing has not made a gain.

Chart series take hex, not classes, because `lightweight-charts` accepts
strings. Grid `#171717`, axis text `#d4d4d4`, ground `#0a0a0a`. This listed
two greys for the grid until an audit found one chart of three using the
other — a guide that offers a choice is a guide that produces drift.

## Type and numbers

**Geist Sans** for everything, values included. **Geist Mono** is for
*identifiers and code only* — ticker symbols, rule ids, PineScript source,
alert expressions. Both are loaded in `layout.tsx` and
exposed as `--font-geist-sans` / `--font-geist-mono`. Never set a
`font-family` on `body` that competes with them — an `Arial` fallback sat
there for months and silently beat both, so the app downloaded two fonts and
rendered in neither.

| Use | Class |
|---|---|
| Headline figure | `text-[34px] md:text-[42px] font-semibold tracking-tight` |
| Page label | `text-sm font-semibold uppercase tracking-widest text-neutral-500` |
| Section heading | `text-sm font-semibold uppercase tracking-wide text-neutral-400` |
| Sub-heading (`SubHeading`) | `text-xs font-semibold uppercase tracking-wide text-neutral-500` |
| Body, rows | `text-sm` · row primary `text-base` |
| Any figure in a column | add `tabular-nums` |
| Labels, metadata | `text-xs` |
| Sub-lines, chart annotations | `text-[11px]`, in `text-neutral-400` |

The sub-heading is the section heading stepped down twice — smaller and
dimmer, with weight, case and tracking held constant. That is what makes it a
tier rather than a fourth idiom. It is for a heading *over a group*: "Best"
and "Worst" inside "What made the money", "Headlines" in an asset panel. A
small uppercase label *on a figure* is a different thing and keeps its own
spelling — the ledger's row labels, the analyzer's severity line.

**11px secondary text is `text-neutral-400`, and never `text-neutral-500` or
`text-neutral-600`.** On `#0a0a0a`, `neutral-500` is 4.18:1 and `neutral-600` is
2.53:1, both under the 4.5:1 WCAG AA minimum for text this small; `neutral-400`
is 7.85:1. `neutral-500` stays the colour for 12px and larger labels, icons and
sub-headings. A count badge inside a `neutral-500` button names `neutral-400`
itself, since it would otherwise inherit the failing grey.
`packages/ui/src/small-text-contrast.test.ts` enforces both greys, not only the
one the app happened to use most: the `neutral-600` footnote was the
worst-contrast small text in the app and a sweep looking for `neutral-500` alone
walked straight past it.

**Nothing below 11px.** A 10px control was drawn once and rejected: it fails
on a 390px phone held at arm's length. This one is now enforced —
`packages/ui/src/shared-units.test.ts` fails the build on `text-[10px]` and
below, because Markets shipped four of them past the prose above.

### A list row

Every list of assets — holdings, market movers, the cap ranking — is the same
row at two densities, and the parts do not move between them:

| Part | Class |
|---|---|
| Icon | `CoinIcon`, `size={40}` on a portfolio row, `size={20}` in a dense list |
| Primary | `text-base font-medium truncate` (dense: `text-sm`) |
| Figure | same size as the primary, plus `tabular-nums tracking-tight` |
| Sub-line | `text-[11px] text-neutral-400 tabular-nums truncate` |
| Ticker, inside the sub-line | `font-mono tracking-wider` |
| Change | `text-[11px]`, `text-green-500` or `text-red-500` |

**A ticker names the asset, never the market it was bought on.** `ETH`, not
`ETHUSDT` — the suffix is a Binance product name, and showing it tells a person
their own holding is called something it is not. `pricingPair()` builds the
pair for a request; it never reaches a screen. The one place a pair is right is
the alerts list, where the thing being watched genuinely is a market.

The ticker is the only part set in mono, and it is mono because it is an
identifier — not because it is short. A price beside it is a figure and takes
`tabular-nums` in the sans face, per the rule above. The Markets index cards
had it the other way round for one commit: a mono price and a 10px label.

**Gain is `text-green-500` and nothing else.** `emerald-500` is a second green
four shades away that reads as identical in isolation and wrong beside a real
one; it reached two Markets figures before the guard existed. Same for
`rose` against `red-500`.

### A market card

The index strip's card, which is a row turned on its side:

| Part | Class |
|---|---|
| Index name | `text-[11px] text-neutral-400 truncate` |
| Price, coins only | `text-[11px] text-neutral-400 tabular-nums` |
| Line | `Sparkline`, 34px, no axis |
| Change | `text-xs tabular-nums`, green or red |
| Window | `text-[11px] text-neutral-400` |

An equity index carries no price: "S&P 500 7,674" is a level almost nobody
reads, and the percentage is the whole message. A coin's price people do
know.

Numbers:

- **The currency symbol leads**, always — `€142.580,42`, never `142.580,42 €`.
  `Intl` puts it last for a euro in a German locale, which reads as an
  afterthought down a column, so `money()` places it by hand while grouping
  and the decimal mark still follow the locale.
- **A symbol of more than one character takes a space after it** — `kr 142 580,42`,
  `CHF 1.00`, against `$142.58` and `€1,00` closed up. The app displays in any of
  the thirty currencies the ECB publishes a rate for, and several of them write
  their symbol as a word. `$142.58` is how a dollar is written; `kr142 580,42` is
  how nothing is written, and the space is what makes a leading word read as a
  symbol rather than a prefix. The symbol still leads in every currency — that is
  the rule the column depends on, and the space does not break it.
- **A currency's decimals are the currency's to decide.** A yen has none, so
  `money()` writes `￥142,580` and never `￥142,580.00`. `money(n, 8)` still
  gets eight for a coin priced in millionths; what changed is that the default
  is no longer two everywhere.
- **Figures are set in the sans face with `tabular-nums`**, not in mono.
  Monospace was doing one useful job — keeping digits in a column from
  shuffling — and `font-variant-numeric` does that job without the typewriter
  texture. Any right-aligned numeric column gets it: holding values, table
  cells, chart annotations.
- **Format through `lib/display`.** `money()`, `quantity()`, `percent()`,
  `axisMoney()`. A bare number with a hardcoded symbol bypasses privacy mode,
  which is the whole reason the layer exists.
- **A figure that is not the owner's money is the one exception**, and it is
  narrow: the backtest simulates in whatever asset the pair is quoted in, so
  its equity is neither in the display currency nor worth masking. It is
  grouped, carries no symbol at all rather than a wrong one, and the screen
  says what it is denominated in. Never reach for this to dodge the layer on
  an actual holding.
- **A chart with no price axis owes the reader a way to read one.** Press and
  hold: `ValueChart` prints the value and its date top-left, `ComparisonChart`
  retargets its own legend so both lines and the gap between them speak about
  the moment under the finger. Lift to dismiss. A phone has no hover, so this
  is the only reading available — see `useChartReadout.ts`, and note that the
  figure is masked by privacy mode like every other amount.
- Percentages: two decimals for returns, one for shares and quick reads.
  Always signed.
- Quantities: up to 8 decimals, never padded.
- Dates in prose use the reader's locale; dates in exports and inputs use ISO.

## Charts

`lightweight-charts`, one convention across all of them, and
`packages/ui/src/chart-theme.ts` is where it lives. Four charts hand-wrote the
same `layout` and `grid` block, which is how one drifted onto a different grid
grey and how all four spent a year setting their axis labels in **Trebuchet
MS** — the library's default, which nobody had overridden and which never
looked wrong enough to notice. `chartTheme()` resolves the family off `body`,
because a canvas cannot read `var(--font-geist-sans)`.

- **A value or price line takes the period's direction**: `#22c55e` if it
  ended above where it opened, `#ef4444` if below, with a wash of the same hue
  at 28% fading to nothing before the baseline. `directionColors()` owns the
  pair. This overrides the older rule that the accent blue is "you on a
  chart" — that now applies only to the benchmark comparison, where two
  colours separate two *series* and direction has nothing to say.
- **The high and the low sit at `text-neutral-500`**, one step dimmer than
  they were, matching the Markets cards. One grey for both: they do the same
  job, and two greys for one pair reads as a hierarchy that is not there.

- **Curved lines** (`lineType: LineType.Curved`), and **thin dense series** to
  roughly one point per three pixels. Curving alone does nothing when there
  are more points than pixels: the all-time view packed 3,455 points into
  360px and the drawn line travelled twelve times the width it spanned.
  Averaged into buckets, never sampled — a dropped point takes a peak with it.
  First and last observations pass through exactly, so the endpoint always
  equals the figure printed beside the chart.
- **No chart carries a price axis.** The value is printed above every one of
  them, and the column spent a fifth of a 390px screen restating it. The asset
  price chart was the exception on the grounds that a price is read against
  its levels — but the levels are the high and low in the corners, which it
  now shows, and the exception was really a second chart idiom in an app with
  four charts.
- **Where the axis is hidden, label the high and low** in the chart's corners.
  A shape without a scale can flatter or alarm: a 2% wobble and a 40%
  drawdown draw the same curve. (`createPriceLine` does not solve this — its
  label renders on the axis that was removed.)
- **`vertTouchDrag: false`** on every chart, or the page cannot be scrolled
  past it on a phone.
- Fit to content on load and on data change; never leave the viewport drifted
  off the data.
- **`Sparkline` is the one line not drawn by `lightweight-charts`.** The
  Markets strip draws up to eight at 34px, and eight canvases plus a charting
  library on a page that loads none otherwise is a lot of machinery for a line
  with fourteen segments. It keeps the rules that matter — thinned to
  `shapePoints`, averaged not sampled, endpoints exact, curved — and skips the
  library. Anything larger than a strip card uses the real thing.
- **No TradingView logo on the charts.** `attributionLogo: false` on all four,
  because the licence's link requirement is met by the credit on the More page
  instead. The two are one decision: remove that credit and the four charts
  become a licence breach.
- **The indicator chart is the exception, deliberately.** `/chart` draws
  candlesticks, which cannot be curved, and a risk metric read against the
  fixed threshold lines it plots at 0.25 and 0.80. Curving would bend the line away from levels
  the whole strategy is defined by, and thinning would drop the bar a signal
  fired on. It keeps its axis, its raw points and its straight segments.

## Icons

**An asset's logo sits on a white disc, unless it is measured not to.** Most
logos fill the circle with their own artwork and never show the disc at all;
of those that do, some are pale marks that wash out on white and some are
black-on-transparent marks that vanish without it. Neither ground serves both,
so the choice is per logo and computed from the artwork —
`scripts/logo-disc.mjs` writes the list and `CoinIcon` reads it. Do not set a
disc colour by hand: run the script.

Lucide. `size={12}` inline with small text · `size={14}` in buttons ·
`size={16}` in circular icon buttons and lists · `size={18–20}` beside a page
label. Always `aria-hidden`; the label carries the meaning.

A bare icon button is allowed only where the target is unmistakable and an
`aria-label` is set: the top bar's add and insights controls, and the tab bar
(which keeps its text labels anyway).

## Components already established

Reuse these before inventing anything. A new local copy is a bug, not a
variation — every one of these existed three or four times over with small
differences before it was extracted.

- **`ContourMark`** — the logo. Geometry is duplicated in
  `scripts/generate-icons.mjs`; change both, then run it.
- **`StatTile`** — labelled figure on a raised surface. `signed` for
  gain/loss colour and arrow, `big` for headline figures, `sub` for a
  secondary line. It sets `tabular-nums` itself; tiles are always in a grid,
  so no call site should be adding it.
- **`RangePicker`** — the timeframe control. Renders the canonical list in
  `lib/ranges.ts`; a screen narrows it with `only`, which is a filter over
  that list and never a second list of its own.
- **`Segmented`** — a pill switch between two or more mutually exclusive
  views, as on Markets. It shares `RangePicker`'s shell and deliberately not
  its behaviour: a range picker hides its rarer periods behind "More" on a
  phone, which would turn a page's other half into a setting. Two components,
  one look, and the guard allows exactly those two to spell it.
- **Change chip** — the tinted percentage beside the portfolio's headline
  change: `text-[13px] tabular-nums rounded px-1.5 py-0.5`, with
  `text-green-500 bg-green-500/10` for a gain and `text-red-500 bg-red-500/10`
  for a loss. It is a *rounded rectangle* (`rounded`, not `rounded-full`) so
  it never reads as a `Segmented` pill or a `RangePicker` button; "pill" is
  reserved for those. It is a label, not a control: it takes no tap and is used
  only for the one percentage that qualifies a headline figure. A holding row's
  percentage stays plain coloured text, undimmed — `opacity-70` took red-500
  to about 3.0:1 on `#0a0a0a`, under the 4.5:1 minimum for small text.
- **`CoinIcon`** — circular asset icon, proxied through `/api/icon` so no
  third party learns the holdings.
- **`TxForm`** — add a transaction. `lockedSymbol` fixes the asset on a
  detail page, where offering a picker invites recording against the wrong
  holding.
- **Holding row** — borderless, separated by space (`space-y-7`), 40px icon,
  then two aligned lines: name against value, ticker · quantity · share
  against the period change. No card, no chevron.
- **`PageLabel`** — how a page says which page it is: an 18px icon in
  `text-neutral-500` beside the page label. Every screen uses it and no screen
  leads with a large title. Four of them once did it four different ways — a
  title here, a subtitle there, an icon at two sizes in two greys, and no
  identity at all on the chart. The icon comes from the nav's mapping in
  `TabBar`/`TopNav`, never a second list.
- **An icon-only button is a bordered circle** — `iconButton()`, or
  `deleteButton()` for a destructive one. Two sizes and no more: 44px in a
  page header, 36px inside a list row. A 16px glyph goes in either.

  Not decoration. A glyph with padding has no edge, so it sits wherever its
  own box puts it and reads as floating beside the content rather than
  belonging to the row; put one next to a control that *does* have a shape — a
  switch, a select — and the two stop looking like controls of the same kind.
  The border is also what makes the target visible: a 16px icon in a 44px
  button looks like a 44px button, and an icon alone looks like 16px of
  nothing much. The alerts list shipped a bare bin in `text-neutral-700` whose
  only signal that it destroyed anything was a hover state, which a phone does
  not have.

  An icon *beside a word* is a labelled button and takes the button styles.
  The exceptions are the ones already inside another control — the chevron in
  a `SymbolPicker` field, which is what a `<select>` draws in its own box —
  and the entrance surfaces' filled discs. `icon-buttons.test.ts` fails on a
  fourth spelling, and on an exception with no written reason.
- **Top bar** — `PageLabel` on the left, circular icon buttons on the right.
  The page label is subordinate to the value beneath it. The row is each
  page's own: the portfolio hangs a picker and an add button off it, the chart
  keeps it inside a bordered bar so the panes lose no height, and a page with
  no controls just renders the label. Only the label pair is shared.
- **Disclosure** — a text button that toggles a panel. Used for Manage, the
  transaction form and closed positions.
- **Empty state** — `EmptyState`: one muted sentence saying what to do, never
  an illustration. Say the thing to do, not merely that there is nothing:
  "No passkeys yet — add one above to unlock with a fingerprint", not "No
  passkeys yet". Where nothing can be done, say why it is empty in words the
  reader can act on later — "Nothing has gained yet", not "Nothing here yet".
  Padding belongs to the caller: an empty state stands in for rows, so it
  takes the spacing of the rows it replaced.

## Navigation

One structure, two renderings, never both visible at once.

- **Phone** — `TabBar`, fixed to the bottom, four slots: Portfolio, Markets,
  Insights, More. Every page carries `pb-20` to clear it.
- **More is a menu, not a destination.** The fourth slot opens `MoreMenu` over
  the page — a sheet from the bottom on a phone, a dropdown under the control
  on a desktop — because its contents are a handful of links, and making
  someone load a screen to read a list of links, then go back when none of
  them was it, spends a navigation on a decision. One component renders both,
  so the two cannot list different things; `more-menu.ts` holds the list.
  The sheet ends *above* the tab bar rather than behind it, and the More slot
  stays lit, so it is visibly the bar's own drawer.
- **`/more` survives for what a menu cannot hold**: the portfolio manager and
  its import. It is titled "Portfolio data", which is what it is — and holds
  only that. The Android build and the TradingView credit sat here too, and
  were there because this screen inherited whatever the menu could not carry;
  they belong to Settings → About, which is where a person looks for a version
  and a licence.
- **`md:` and up** — `TopNav`, sticky at the top, the mark at the left and the
  destinations inline: Portfolio, Markets, Insights, Ledger, Alerts, then
  More.

**More is a phone compromise, not an idea.** It exists because four slots do
not hold the app's destinations; a wide screen has the room, so the desktop
bar lists them rather than mirroring the constraint. Reaching Settings should
not cost two clicks on a screen with space for it.

A page-level shortcut that duplicates a nav destination is `md:hidden` — the
portfolio's Insights button is there for the phone, where the tab bar has no
slot for Insights beyond its own.

Pages claim `min-h-screen md:min-h-[calc(100vh-3.5rem)]`: the top bar is
3.5rem, and a page claiming a whole viewport beneath it leaves that much dead
scroll on every desktop screen.

## Timeframes

One canonical list, in `lib/ranges.ts`. Everyday periods (1D 1W 1M 1Y All)
stay inline; the rest collapse behind **More** on a phone and sit inline from
`md:` up. **The selected period never collapses** — hiding the active choice
leaves a row with nothing selected, which reads as a bug rather than as
tidiness.

Screens may offer a subset. Insights starts at 1M because a time-weighted
return over a single day says nothing. A subset is a filter, never a second
list with its own spelling: four different spellings of the same control is
what this replaced.

## Privacy mode

A toggle at the top of More hides every amount — money and quantities — while
percentages, tickers and shares stay visible, so the app can be read in public
without showing what it is worth.

On Android the window is also marked `FLAG_SECURE` while the app is
backgrounded, so the recents card shows a blank rather than whatever was on
screen. That snapshot is taken by the system and predates any toggle, so it
cannot be solved in the web layer.

**Design every screen twice, with figures and without.** Anything revealing
size must respect it, including chart annotations and axis labels, not just
body text. Format through `lib/display` and it happens automatically.

## Motion

Almost none, deliberately. `animate-pulse` on loading skeletons,
`transition-opacity` on hover-revealed controls, and the pull-to-refresh
gesture below is the whole vocabulary. No page transitions, no entrance
animations, no number tickers.

**Pull-to-refresh is the one gesture that moves content**, added 2026-09-14
and deliberately an exception rather than a precedent. It earns it by being
the only motion here a person is *driving*: the content tracks their finger, so
the movement is feedback about their own hand rather than decoration the app
chose. The rules that keep it from becoming a general licence:

- It follows a touch. Nothing animates on its own.
- One transition only — the spring home, 260ms — and it exists because a
  finger that has let go still needs the content returned.
- Under `prefers-reduced-motion` the content does not move at all. The
  indicator and the refresh are unchanged, so the feature is whole without it.

`packages/ui/src/pull-to-refresh.ts` holds the thresholds and the reasoning.
A second gesture wanting the same exemption needs its own argument, not this
one.

**The launch is the one entrance that animates**, and it is an exception for a
reason no other screen can borrow: a person opening the app is already looking
at a picture the system drew, and something has to get from that picture to the
app. The rule above — no entrance animations — is what stops every *other*
screen arguing it is special. This one is not styling; it is a handover.

What keeps it from becoming a licence:

- **The mark does not move, change size, or change shape.** Android fixes the
  first frame, so the only honest motion is in what surrounds the mark: the
  backdrop fading up, and one beat of light on the disc. Anything that animates
  the mark's own geometry has to begin from a state other than "finished",
  which is the jump this rule exists to prevent.
- **It runs once, on a cold start only.** Returning from another app replays
  nothing; `BiometricLock` takes that path straight to `unlock`.
- **It is over in 940ms**, and the fingerprint prompt is requested at exactly
  that moment — the animation may never be the reason a person waits. It is
  still shorter than the entrance it replaced; an entrance that grows past that
  is spending a person's time, not the project's.
- **Under `prefers-reduced-motion` it does not play, and does not charge.**
  Both the motion and the wait collapse; `splashFloor` holds that.

`docs/android-launch.md` has the measurements and the four pictures. A second
screen wanting an entrance needs its own argument, not this one.

Hover-only affordances must be `md:`-gated. There is no hover on the phone,
which is the primary target.

## Anti-patterns

Things previously removed from this app. Do not reintroduce them.

- A `font-family` on `body` that overrides the loaded Geist variables.
- Light-mode surfaces, or relying on `prefers-color-scheme`.
- Gradient fills and card shadows. A gradient logo was tried and dropped.
  Three exceptions survive on purpose, and they share a reason — each is doing
  a job a flat fill cannot: the sentiment scale runs red through neutral to
  green because the value it encodes is continuous; the login backdrop is
  deliberate art on the one screen with no data to show; and the symbol
  picker's dropdown casts a shadow because a popover has to float above the
  content it covers. A card still never does.
- A mark that reads as a checkmark — that is a verification badge — or one
  that points downward, which reads as a loss whatever its colour.
- A mark whose own container matches the weight or brightness of the frames
  the app puts around it. The unlock disc and Android's adaptive mask are both
  circles; a ring may nest inside them, but only a quiet one.
- Type below 11px.
- A control with nothing behind it. A "More" button was once generated with no
  hidden items; a dead control is worse than a missing one.
- A local copy of a shared component, or a second list backing a shared
  control.
- Admin controls on the portfolio page.
- A second navigation list duplicating the tab bar.
- The indicator advertised on the money screen.
- Provider or protocol names in user-facing copy.
- A spinner *instead of* content — where a cached value could be shown. The
  rule is about spinners standing in for data, which is why the three screens
  that cache a valuation show yesterday's figures rather than a wait. It does
  not forbid one reporting an action a person just took over content that
  never left the screen: pull-to-refresh spins while the figures it will
  replace are still readable behind it. Narrowed 2026-09-14, when the gesture
  landed; the original wording would have banned it by accident.
- Money formatted inline instead of through `lib/display` — it defeats
  privacy mode.
- A percentage whose baseline makes it meaningless (all-time return against a
  first purchase) — show the absolute figure instead.
- Fake precision: a total that silently omits unpriced holdings without saying
  so.
- Marketing furniture of any kind — heroes, feature grids, testimonials, CTAs.

## Checklist before shipping UI

1. Does it read on a 390 px screen without horizontal scroll?
2. Is the first screenful still data?
3. Does every number say what it is, and admit when it is unknown?
4. Does the currency symbol lead, and does the figure go through `lib/display`?
5. Colour used only for meaning, gain/loss the right way round, zero neutral?
6. Icons paired with labels or given an `aria-label`, `aria-hidden` set?
7. Nothing below 11px, and every control has something behind it?
8. Does it use `StatTile` and `RangePicker` rather than a local copy?
9. Does it still read with every amount masked?
10. Does anything block on the network that could show a cached value first?
11. Does this page still answer only its own question?

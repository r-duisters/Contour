# Play Store listing — the copy we ship

The title, short description and full description for Contour's Google Play
listing, plus the positioning they come from. Written to `BRAND.md`'s voice —
plain, exact, unhurried, British spelling, sentence case — and checked against
Play's Metadata policy, which bans more words than people expect.

Supersedes the listing copy in the throwaway working brief. That brief lives in
a scratch directory a reboot can clear; this file is the one to edit.

**`BRAND.md` is the authority**, under "Talking to people who are not the
owner": the position, the claim that may never be made, the words Play will not
accept, and the rules for naming somebody else's product all live there. This
file is that guidance applied to one surface. When the two disagree, BRAND.md
is right and this file needs updating.

Rewritten 13 December 2026, after the preview video was cut. **The listing and
the video now tell the same story in the same order**, which they did not
before: the video opened on fragmentation and the listing opened on privacy.
Play shows them on one page, and a page that argues two ways argues neither.

---

## Positioning

> **No account, no ads, no limits — and only you control the data.**

Ownership is the hook, not fragmentation. *(Decided 13 December 2026, by Roy,
overruling the draft below it that led on "shares, crypto and cash in one
ledger". That line is now a feature, not the thesis.)*

**The reasoning that was wrong.** I argued that privacy does not make anyone
install a portfolio tracker, it makes them keep one — so the listing should
lead with the problem of holdings spread across a broker, an exchange and a
notes app. That reads well and it mistakes *our* interest for the reader's.
Plenty of people hold one broker account and no coins, and the fragmentation
line says nothing to them. **Everyone browsing this category has been asked to
make an account, shown ads, or told they have reached a limit**, and every one
of those is a thing Contour does not do.

**"No limits" is the part that does work nobody expects.** The category's free
tiers cap portfolios, holdings or transactions and open a paywall at the edge.
Contour has no such edge: no cap on portfolios, holdings or transactions
anywhere in the source, no billing permission in the manifest, and no ads SDK
in the build. It is the closest we may legally come to saying the thing we
cannot say, and it is a capability statement rather than promotional language,
so it survives the Metadata policy.

**Three pillars now, in this order.**

### Pillar 0 — there is nothing to sign up for

No account, no sign-in, no sync service. No advertising, and no advertising SDK
to change its mind later. No cap on how many portfolios, holdings or
transactions you keep. Nothing is held back behind a payment, because there is
no payment path in the app at all.

**The word "free" may not appear** — Play's Metadata policy treats it as
promotional language, and the policy covers the preview video and the feature
graphic as well as the description. State the properties instead; they are more
specific than the adjective anyway.

### Pillar 1 — only you control the data

Holdings, quantities, cost bases, transaction history and valuations live in a
database on the phone and are not copied to any third-party server. No account,
no sign-in, no sync service, no analytics, no telemetry, no crash reporting, no
advertising.

**The caveat that must travel with it.** Pricing a portfolio means naming it,
so the ticker symbols go to public price endpoints, and each held asset's logo
is fetched once. Those services learn which tickers are being priced — never
the amounts, the cost bases or the totals.

The two paragraphs are one claim. **Never ship the first without the second**,
and never reach for "fully offline", "nothing leaves your phone" or "100%
private": `CLAUDE.md:64` records that the stronger claim was made for months
and was not true. A docs overclaim gets corrected; the same sentence in a
listing has to agree with the Data safety declaration filed beside it, and an
inconsistency there is its own policy problem.

### Pillar 2 — and nothing stops you taking it away

**Contour ships an exporter for a competing open-source tracker.** That one
fact is the whole argument, and it is checkable rather than claimed — the code
to leave for Ghostfolio is in the repository. Lead with it.

Seven readers in (`import-formats.ts`), listed here by Play install base
rather than by the order the code declares them: Binance, Coinbase,
Trading 212, Kraken, DEGIRO, Delta, and a generic column mapper for anything
else. Three
writers out (`export.ts`): plain CSV, a versioned JSON backup that restores,
and Ghostfolio CSV.

Underneath that, the structure: the database is a file on the device, the
source is AGPL-3.0-or-later, there is no account to close and no server to
switch off from the other end.

---

## The copy

### Title

**Contour: Portfolio Tracker**

26 of 30 characters. The brand first, then the exact phrase people type into
Play search.

**This overrules a brand rule, knowingly** *(decided 13 December 2026, by
Roy)*. `BRAND.md` says "Write it Contour. Never 'Contour App', never a
tagline", and the argument against a subtitle was recorded here: a brand rule
broken for distribution is a brand rule you have stopped having. What changed
is that the cost was measured rather than assumed. The title is the
highest-weighted of Play's three indexed fields, `Contour` spends 7 of its 30
characters, and nobody searches for a word that means nothing to them yet. The
rule still governs the product: inside the app, in the splash, on the icon and
in every sentence of this listing it is Contour, with no tagline. The store
title is the one surface where the name has to be found before it can be
read.

### Both ranking fields, decided

Settled 13 December 2026, after a check pass and a count of which terms the
listing carried. Both are above with their reasoning. The options not taken,
kept because the next person to touch these will reach for them:

    Contour                        ( 7)  brand rule intact, no discovery
    Contour: Private Portfolio     (26)  the positioning, less search volume
    Contour — Crypto & Stocks      (25)  names both worlds, omits the category

    No account, no ads, no limits. Your financial details are stored on your phone   (78)
    No account, no ads, no limits. Your portfolio is stored only on your phone       (74)
    No account, no ads, no limits. Your financial details are never shared           (70)

**The line that was live lost a word.** When the noun changed to "financial
details", the **only** went with it, and "stored on your phone" without it is
compatible with "and also on our server", which is what every cloud tracker in
this category does. Anything that returns to a storage claim here has to put
the exclusivity back.

### Short description — 80 characters

    Private portfolio tracker. No account, no ads, no limits, nothing to sign in to

79 characters. The category first, then three refusals and a fourth that spells
out the first.

**The keyword came in deliberately** *(decided 13 December 2026, by Roy)*. The
line this replaced spent all 78 of its characters on refusals and named nothing
anyone types into Play search, in the second-highest-weighted field there is.
"Private portfolio tracker" is three words that are a search term and the
positioning at the same time, so the cost is one refusal's worth of space, not
the position itself.

**The fix was the verb, not the noun** — found 13 December 2026, after three
attempts at the noun failed. The line read "Your portfolio never leaves your
phone", then "Your figures never leave your phone"; "your information" and
"your investments" were both proposed and both have the same defect.
"Portfolio", "investments" and "information" all mean, to a reasonable reader,
*which assets are held* — and the tickers do leave, every half hour, with the
app closed. BRAND.md's rule is that the egress caveat travels with the claim in
the same block, and **a short description has no block**: 80 characters cannot
carry a qualification, so a claim made there has to be true unqualified.

Narrowing the noun to "figures" made it true and made it dry. **Changing
"never leaves" to "is stored only on" makes the broad noun true**, because the
two are different claims: transmission versus storage. Nothing about the
portfolio is *stored* anywhere but the device — no account, no server copy, no
sync — and that holds for the whole of it, tickers included. The transient
price requests are transmission, and the full description's "What does leave,
and why" is where that belongs.

Any claim written here must be a storage claim for this reason — and once it
is one, the broad noun is safe. "Financial details" is as generic as the line
can be said and stays true, because nothing in that description is *stored*
anywhere but the device.

**"Never shared" was called the most dangerous phrasing here, and that was
wrong** — corrected 13 December 2026 after Roy pointed out that requesting a
price is not transferring a record. Play exempts *ephemeral processing*: data
transmitted off device, held only in memory and kept no longer than the
request needs, is not disclosed in the Data safety section, and their own
example is a weather app sending a location to fetch a forecast. Sharing is
also defined as transferring data *collected* from the app, and this is not
collected. Contour never sends a quantity, a cost or a value — it asks what a
ticker is worth.

So **"never shared" is available** and is the strongest true line of the ones
tried. "Never leaves your phone" remains false, because the request leaves
even though nothing is handed over.

Alternatives, all storage claims:

    No account, no ads, no limits. Your financial details stay on your phone      (72)
    No account, no ads, no limits. Your financial information stays on your phone (77)
    No account, no ads, no limits. Your portfolio is stored only on your phone    (74)

### Full description

Play renders limited HTML and allows 4,000 characters. This uses 3,999 — count
it before editing, because every change now has to pay for itself.

**The repository URL also belongs in the listing's own link field**, not only
in the prose. `https://github.com/r-duisters/Contour`, confirmed public on
13 December 2026; the lowercase spelling redirects to it. Two reviews called
its absence the most damaging thing on the page: "open source" with no link is
what closed apps say, and a reader who cannot check downgrades every other
claim by a notch — including the true ones.

---

Contour is a private, offline-first portfolio tracker for crypto, stocks, ETFs
and cash that keeps your ledger on your own phone. No account, no sign-in, no
advertising, and no cap on how many portfolios, holdings or transactions you
keep.

**Features**

- Crypto, stocks, ETFs and cash in one portfolio, with the cash moving between
- Holdings, total value, day change and a history chart over any period
- A page per asset, with cost basis and realised and unrealised gain
- A full ledger you can type into: dividends, interest, deposits, transfers
- Insights: benchmark performance, what made the money, and how concentrated
  the portfolio has become
- Markets: ranked movers, the day's winners and losers, a page per exchange
- Price alerts, checked by the device itself; no server watches for you
- Import a CSV from Binance, Coinbase, Trading 212, Kraken, DEGIRO, Delta or
  Ghostfolio, or map any other; export as CSV, JSON or Ghostfolio
- Thirty display currencies, each transaction converted at its own date's rate
- Portfolio, ledger and insights work offline from the local database
- No account, no server, no analytics: the ledger is a database on your phone
- Locked behind your fingerprint or face unlock, with a privacy mode that
  masks every figure on screen

**No account, no server, no analytics**

It only asks for network access, notifications and your fingerprint unlock. Not
your location, your contacts, your files or anything that identifies you. The
permission list on this page is where you check that.

Your holdings, quantities, cost bases, history and valuations are stored in a
database on the phone. There is no server behind this app, no account, no
sign-in and no sync, so there is nowhere for them to be copied to. No analytics,
no telemetry, no crash reporting, no advertising. The app opens behind your
fingerprint or face unlock, and a privacy mode masks every figure on screen.

**What does leave, and why**

Pricing a portfolio means naming it. To fetch prices, Contour sends the tickers
you hold to public endpoints: Binance for crypto, Yahoo Finance for stocks and
ETFs, the European Central Bank for currency rates. It repeats that about every
half hour, including while the app is closed, so a price alert can fire.

Those requests go from your phone straight to those endpoints: there is no
server of ours in between, and nothing of ours to log them. Those services
learn which tickers are being priced. They are never told how much you hold,
what you paid, or what any of it is worth.

**If you lose your phone**

Android's backup is told to leave this app's data alone: the database is kept
out of Google backup and out of phone-to-phone transfer, so it is not in
anyone's cloud. That cuts both ways: if the phone goes and you have no copy,
the ledger goes with it. A switch in Settings
puts an export, not the database, into Google backup if you prefer; it is off
until you turn it on. Or write a JSON backup any time and restore it into a
fresh install.

**Nothing stops you leaving**

Your ledger imports from a CSV and exports back out as one, and it reads and
writes the format another portfolio tracker, Ghostfolio, uses, so it moves
between them in either direction. That last one is
deliberate. If you stop liking this app, the way out is already built and
tested, in a format someone else reads.

**If this project stops**

Your ledger is a file on your own device or a CSV export away, and neither
needs this app to stay readable. Contour is open source under the GNU Affero
General Public License v3 or later, so you can read exactly what it sends and
where: github.com/r-duisters/Contour

No account to close, no server to switch off. Your copy keeps working, and
anyone is free to continue it.

**Crypto, stocks and ETFs in one ledger**

An exchange account shows what is on that exchange; a broker shows what is at
that broker. Contour holds all of it, with the cash moving between, so the
total at the top is the whole of what you own.

---

## Words to keep out

Play's Metadata policy bans these in store metadata, and the first two are the
ones you would reach for naturally.

- **"Free"** — promotional language. "Free software under the AGPL" is a
  licence statement and defensible; "free alternative" is not. **This applies
  to the preview video and the feature graphic too**, which are store assets
  under the same policy — so the trailer's end card says "No account. No ads."
  rather than "Free".
- **"No subscription"** — arguably price information. The factual "no account
  to create and no server behind it" says the same thing and survives.
- Also banned: "Best", "#1", "Top", "New", "Discount", "Sale", download counts,
  any call to action, emoji, special characters, repeated punctuation, and
  capitalisation for emphasis.

## Naming a competitor

Play lists **"data comparison of apps or brands"** among its examples of common
violations, so there is no comparative framing anywhere in the listing.

**Naming an import format is not a comparison.** "Reads exports from Delta,
Binance, Coinbase, Kraken, Trading 212 and DEGIRO" is descriptive use — it is
what the parser actually reads, it is checkable, and it reaches the people
searching for it without claiming anything about anyone.

**The preview video names the three largest, and that was measured.** Its
third caption reads "Already in Binance, Coinbase or Trading 212? Bring it
across." The names were chosen by **Play install base**, read from the store on
13 December 2026 — the right proxy, because the person seeing the caption is
already on Play:

| App | Installs |
|---|---|
| Binance | 100,000,000+ |
| Coinbase | 50,000,000+ |
| Trading 212 | 10,000,000+ |
| Kraken | 5,000,000+ |
| DEGIRO | 1,000,000+ |
| Delta | 1,000,000+ |

**The caption previously named Delta and DEGIRO — the two smallest — and left
out the two largest.** They had been picked for *range*, one tracker and one
broker and one exchange, which is a sound idea and the wrong one: a caption
that names your app is addressed to you, and nobody infers coverage from a
category they were not shown. Two of the three now reach a hundred times more
people, and Trading 212 keeps a shares name in the line so it does not read as
crypto-only.

**The residual policy question is unchanged.** Play lists "data comparison of
apps or brands" among its violation examples, and "Already in X?" addresses
that app's users rather than merely describing a format. The descriptive
alternative — *"Imports from Binance, Coinbase, Trading 212 and three more."* —
keeps the recognition and drops the address, at a small cost in force. Current
reading: the naming is defensible, and the fallback is one caption edit away if
a reviewer disagrees.

## The subscription grievance, and where it belongs

"Your free app became a paid subscription? Use this" is the most motivating
sentence available for this audience, and it cannot go in the listing: it is a
brand comparison and a call to action, two violations at once.

It also costs more than it looks. Contour declares **non-trader**, and Google's
trader criteria include managing publishing "as a business". An app with no
payment path and a hobby posture is a strong non-trader record; the same app
running competitive-displacement marketing is a weaker one. The declaration is
worth more than the slogan — it is what keeps a home address off the listing.

The real grievance is not "that app got expensive". It is **"it changed under
me and I had no recourse"**. The "It cannot be taken away from you" block above
answers that completely, and it is checkable rather than snide.

The direct version belongs in the GitHub README, where comparative discussion
is normal and no policy applies:

> I built this after a tracker I relied on moved to a subscription and took my
> ten years of transactions with it. Contour keeps the ledger on your own
> device, exports it on demand, and is licensed so that nobody — including me —
> can put it behind a paywall later.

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

**Contour**

`BRAND.md`: "Write it Contour. Never 'Contour App', never a tagline." Play
allows 30 characters and most would ship "Contour: Portfolio Tracker" for
discovery. That is a tagline welded to the name, and a brand rule broken for
distribution is a brand rule you have stopped having. The short description and
the category carry discovery instead.

### Short description — 80 characters

    No account, no ads, no limits. Your financial details are stored on your phone

78 characters. Three refusals and the reason for them — the whole position in
one line, and not a word about what the app tracks, because every competitor's
line is already about that.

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

Play renders limited HTML and allows 4,000 characters. This is well under.

---

There is no account to create, nothing to sign in to, and no advertising.
There is no cap on how many portfolios, holdings or transactions you keep.

Contour tracks shares, crypto and cash in one ledger, priced in the currency
you actually spend, and it does all of it on your own device.

**Coins, shares and ETFs in the same ledger**

An exchange account shows you what is on that exchange. A broker account shows
you what is at that broker. Contour holds all of it together — crypto, listed
shares, ETFs, and the cash that moves between them — so the total at the top of
the screen is the whole of what you own, not one slice of it.

**Only you control your data**

Your holdings, quantities, cost bases, transaction history and valuations are
stored on the phone. They are not copied to any third-party server. Contour
collects no analytics and no telemetry, reports no crashes to anyone, and
carries no advertising. There is no account and no sync service.

**What does leave, and why**

Pricing a portfolio means naming it. To fetch prices, Contour sends the ticker
symbols you hold to public market endpoints: Binance for crypto, Yahoo Finance
for shares, and the European Central Bank's published rates for currency
conversion. It also fetches each held asset's logo once. Those services learn
which tickers are being priced — not how much you hold, not what you paid, and
not what any of it is worth.

**Nothing stops you leaving**

Your transactions arrive from a CSV and leave as one. Contour reads exports
from Binance, Coinbase, Trading 212, Kraken, DEGIRO and Delta, and will map the
columns of any other CSV you have. It writes your ledger back out as plain CSV,
as a complete JSON backup you can restore, and in the format another portfolio
tracker, Ghostfolio, imports.

That last one is deliberate. If you stop liking this app, the way out is
already built, already tested, and written to a format somebody else reads.

**It cannot be taken away from you**

The database is a file on your own device. The source is published under the
GNU Affero General Public License, version 3 or later, so you can read exactly
what it sends and where. There is no account that can be closed and no server
that can be switched off from the other end. If this project ever stops, or
changes in a way you dislike, your copy keeps working and anyone is free to
continue it.

**What it does**

- Holdings, total value, day change and a history chart over any period
- A page per asset, with cost basis and realised and unrealised gain
- Insights: performance against a benchmark, which holdings made the money,
  and how concentrated the portfolio has become
- A full ledger, including dividends, interest, deposits and transfers
- Thirty display currencies, each transaction converted at the rate on its own
  date rather than today's
- Price alerts, checked by the device roughly every half hour when Android
  allows it, and immediately whenever you open the app
- A privacy mode that masks every figure on screen
- Opens and answers every screen from its own database with the network off;
  prices go stale, and it says so rather than hiding it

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

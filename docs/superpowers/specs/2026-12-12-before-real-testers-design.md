# Before real testers: alerts, feedback, and an empty app

**Status:** proposal, awaiting Roy's decision. Nothing here is built.

**Why now:** a closed test puts the app in front of people who did not write
it, cannot read the code to find out what it meant, and will not file a
careful bug report. Three things will generate nearly all of the noise, and
two of them are not bugs — they are the app failing to say what it is doing.

---

## 1. Alerts will be the loudest complaint, and the fix is mostly honesty

### The problem, precisely

`CLAUDE.md` already states the constraint: thirty minutes is the floor on a
phone, Android treats a periodic job as a suggestion, and
`apps/mobile/public/runner/alerts.js` may be deferred indefinitely on a
battery-optimised phone. The foreground pass in `device-alerts.tsx` is the only
guaranteed check.

That is a correct design. The problem is what a tester experiences: they set an
alert, nothing arrives, and **a notification that never arrived looks exactly
like a market that did not move.** They cannot tell the two apart, so they
report "alerts are broken" — and they are not wrong from where they stand.

Samsung, Xiaomi, Oppo and Huawei are the aggressive ones, and Samsung is the
most likely phone in a Dutch test group.

### Approaches

**(a) Shorten the interval.** Rejected, and `CLAUDE.md` already rejects it:
it spends battery and data to make the same promise less often kept, and every
check names the tickers held.

**(b) Per-manufacturer setup instructions.** The existing
`BatteryOptimizationPlugin` opens Android's battery-optimisation list, but on a
Samsung the setting that actually matters is a *different* one — Battery →
Background usage limits → Never sleeping apps. Generic wording sends people to
the wrong screen.

**(c) Make the invisible visible: show when the last check happened.**
`LastChecked.tsx` and `describeLastChecked` already exist in `packages/ui`.
Surfacing the last successful alert check on the alerts screen converts "alerts
are broken" into "the last check was six hours ago" — which is a true statement
about their phone, diagnosable, and actionable.

### Recommendation: (c) first, then (b), and never (a)

(c) is the highest value per line of code in this whole document. It does not
make alerts more reliable; it makes their reliability *legible*, which is what
turns an unanswerable complaint into a support conversation. It also tells
**us** whether the runner works at all on real phones — evidence we do not
currently have from anywhere.

Then (b), narrowed: detect `Build.MANUFACTURER` and show instructions for that
one phone, with Samsung written first because it is the likely case. A generic
list of four manufacturers is a wall of text nobody reads.

And the alerts screen should say plainly, where an alert is created, that a
check happens about every half hour and the phone may delay it. Writing it on
the screen is cheaper than writing it four hundred times in reply to emails.

---

## 2. A feedback channel: GitHub, with one problem to solve

### The constraint nobody can opt out of

Play **requires** a support email address in the store listing. That is not a
design choice; it exists whatever else we build. So there is already going to
be an email channel, and the question is only what sits beside it.

### Approaches

**(a) GitHub Issues, linked from the app.** Right place for the project —
public, searchable, already where #67 lives. Problem: it needs a GitHub
account, and most testers will not have one. For them the link is a dead end
that looks like a brush-off.

**(b) Email only.** Works for everyone, reaches no one else, and every report
arrives without the version or device it happened on — which is the information
that makes a report worth having.

**(c) Both, with the in-app link prefilling what we need.** A "Report a
problem" row in Settings → About that opens a prefilled GitHub issue, plus
the support email in the listing for anyone who would rather write one.

### Recommendation: (c), and the prefill is where the care goes

Prefill **only**: app version, versionCode, Android release and API level,
device model, and WebView version. Those five answer most of what a reply would
otherwise have to ask for — and finding 2 in today's review is precisely a
question about WebView version against API level, so a tester report that
carries both is worth a great deal.

**It must carry nothing about the portfolio.** Not a count of holdings, not a
ticker, not a total. A crash report that ships a payload is ruled out by the
project's own direction, and this is the same rule wearing a different hat. The
mechanism keeps that honest by construction: it opens a URL in a browser with
the text visible, and the person presses submit. Nothing is sent by the app.

### What this also needs, and it is not code

A written support policy: what a tester can expect. "I read these, I may not
reply to each one, and this is a personal project, not a company" is a fine
answer. An unanswered channel is worse than no channel.

---

## 3. Testers start empty, and an empty portfolio tracker shows nothing

### The problem

Every screen is derived from transactions. With none, a tester sees four empty
screens and has no way to judge the app — they would have to type in real
holdings before finding out whether they like it, which is the wrong order and
asks for trust the app has not earned yet.

### Approaches

**(a) A demo mode toggle.** Rejected: a mode is a second state for every
screen to be wrong in, and `docs/carried-forward.md` already carries enough of
those.

**(b) Seed the real portfolio with example rows.** Rejected, and this is the
important rejection. A tester who forgets the rows are fake and buys something
real on top has a ledger that mixes invented cost bases with their own. There
is no clean undo, and the figures would be wrong in a way that looks right.

**(c) A separate "Example portfolio", offered in the setup wizard.**
`Store.portfolios` is already first-class — `list/get/create/rename/remove` —
so a demo portfolio is one object the tester can delete in one action, and it
can never mix with real holdings because a transaction belongs to exactly one
portfolio.

### Recommendation: (c), as a third option on the wizard's import step

`SetupScreen`'s `STEPS` are `["currency", "name", "import", "alerts"]`. The
import step already offers a Delta CSV or skipping. A third choice — "Start
with an example portfolio, so you can see what the app does" — fits where a
person is already deciding where their data comes from.

### The one real design question in this section

**Fixed historical dates, not dates relative to install.** A purchase dated
"two years ago" at a made-up price claims a trade at a price that never
happened, and then the insights screen attributes a gain to a market move that
did not occur. Fixed dates with roughly real prices make every derived
screen — attribution, round trips, the benchmark comparison — show something
true about the past.

The rows should be chosen to light up every screen rather than to look tidy:
two crypto and two equities so the asset-type split is visible, one of them
non-USD (`ASML.AS`) so the currency attribution has something to attribute, a
completed round trip so Insights has a realised figure, a dividend so the
income path is exercised, and enough spread in dates that the history chart has
a shape. Roughly eight to ten rows.

**It must be labelled in the app, not only in the wizard.** The portfolio's
name carries it — "Example portfolio" — and that is probably enough given it is
selectable and deletable. If it is not, a line on the portfolio screen is the
fallback.

---

## What I am not proposing

- Any analytics, crash reporting with a payload, or telemetry. Ruled out by the
  project's direction, and a tester group is exactly when it would be tempting.
- Shortening the alert interval.
- A feedback form inside the app that posts somewhere. That would need a server
  this project does not run, and it is the one thing here that would quietly
  make a server required.

## Decisions that are Roy's, not mine

1. **The support policy wording** — what a tester is promised. Needed for the
   listing regardless.
2. **The account route**: personal versus the organisation (whose D-U-N-S is issued).
   `docs/play-release.md` chose the organisation route to avoid the 12-tester
   gate; that choice is unresolved against the premise and nothing else can be
   finalised until it is.
3. **Whether the example portfolio ships at all** — it is the largest piece of
   new code here, and a closed test could run without it.

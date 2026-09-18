# Security testing plan — 2026-09-09

`docs/security-review-2026-08-30.md` read the app. This plan **runs** it.

That distinction is the whole reason this document exists. The review was
careful and it found real things, but almost every conclusion in it was reached
by reading source, Gradle files and `aapt2 dump badging` output. Its own
closing section says so: the traffic was never captured, no dependency scan was
run, and the web app was reviewed "second and less deeply". Since then the two
high findings were answered — H2 by a release keystore, H1 by backup *rules*
rather than by turning backup off — and the manifest now carries a comment
explaining that the rules "exclude everything except a directory that is empty
until somebody opts in".

**Nobody has ever checked that they do.** That sentence is the plan in
miniature. This project's habit is to turn a security property into a test that
fails when it stops holding — `scripts/android-manifest.test.ts`,
`exact-alarm.test.ts`, `runner-notify.test.ts` all exist because a property that
is merely written down is a property that silently regresses. What follows
extends that habit from the manifest to the claims the manifest makes.

## The principle, and what it rules out

**A claim is worth testing in proportion to how badly it would fail silently.**
Not by how likely it is to be wrong. The app's central promise — values stay on
the phone, tickers leave — fails invisibly: nothing crashes, no screen changes,
and the owner has no way to notice. That ranks above bugs that announce
themselves.

This is testing of software on hardware its owner controls, so:

- **No third-party services are targeted.** Yahoo, Binance, CoinGecko, jsDelivr
  and the ECB are other people's servers. We observe what *we* send them. We do
  not probe, fuzz or load them.
- **The receiver end of a webhook is out of scope** — it is documented as the
  owner's to authenticate, and testing someone's Home Assistant is not this.
- **No findings are published before they are fixed.** The repository is public
  (`r-duisters/Contour`), so a test that finds something real goes into a
  private note and a fix, not into a commit message.

## Phase 1 · Capture the traffic

**The one test that can falsify the app's central claim, and the one never
run.** Everything else here is hygiene by comparison.

The egress list in the review was derived from code and from strings in the
bundle, which by construction cannot see what a *dependency* reaches for. Three
Capacitor plugins, a background runner and a WebView are exactly the places a
surprise would live.

Method: `scripts/emulator.sh` already boots an Android 16 image; boot it behind
`-http-proxy` into mitmproxy with its CA installed as a system certificate.
Then drive four scenarios and keep the flow log for each:

1. **Cold start with a portfolio loaded** — the four paints
   `docs/android-launch.md` describes.
2. **Idle, foregrounded, thirty minutes** — the alert check on its own cadence.
3. **Backgrounded overnight, off charge** — the background runner's own path,
   which is where the notification-deferral bug lived and where a second
   surprise would be least visible.
4. **Aeroplane mode, then restored** — retry behaviour, and whether anything
   queues up a burst.

What the flows are read for, in order of seriousness:

- **Any request body containing a quantity, a value, a cost basis or a
  transaction.** This is the claim. A single hit is a release-blocking finding.
- **Any host not on the review's list.** Especially one this code never names.
- **Whether the ticker set leaves as one batch or one request per asset.** The
  docs say Binance takes the whole coin set in one `ticker/price?symbols=[…]`
  and Yahoo takes one request per equity. A per-request pattern is a stronger
  correlation signal for an observer than a batch, and the privacy note should
  say whichever is true.
- **TLS everywhere, and no certificate pinning bypass being needed** — if
  mitmproxy sees a request the app made without complaint, note whether that
  request *should* have been pinned.

Output: a flow inventory committed as prose in the review doc, plus — where a
host is unexpected — an issue. The inventory is the evidence
`docs/security-review-2026-08-30.md` says it lacks.

## Phase 2 · The device at rest

The threat here is not a network attacker; it is somebody holding the phone, or
holding a backup of it.

- **Backup rules actually exclude the database.** Run a real backup pass
  (`adb shell bmgr backupnow`, and the D2D/cloud path where the emulator image
  allows it), then inspect what the transport received. The property under test:
  the SQLite database and its `-wal`/`-shm` companions are absent, and the
  opt-in directory is the only thing present. **This is H1's actual fix.**

  **Done — and this item was wrong when written.** It said the fix was
  "asserted by a comment"; the review already carried a controlled pair from
  2026-08-30 (rules removed → a 4.45 MB blob with the database in it; rules in
  place → no blob). The gap that did exist was narrower: that pass ran on a
  debug APK. Re-run against the signed release build on 2026-09-18 — `_full`
  empty, `PFTBT: Transport rejected backup … skipping`. Recorded under H1.
- **What a non-root adb can read.** `adb backup`, `run-as`, and the debug-build
  path that a release build should close. Confirm the release APK is genuinely
  `debuggable=false` (H2's fix) by trying, not by reading the Gradle file.
- **Which APK the web app actually hands out.** H2 was closed by adding a
  release signing config to `android/app/build.gradle`, but
  `apps/web/src/app/api/app/download/route.ts` still names
  `outputs/apk/debug/app-debug.apk` — one hardcoded path, never updated. So
  "Settings → the Android build" plausibly still serves a debug-signed,
  `debuggable=true` APK to the phone, which would mean H2's fix exists in the
  build system and not in the artefact anybody installs. Note that this is also
  the likeliest mechanism behind **issue #21** ("the first signed release cannot
  install over a debug build"): the two are the same signing-key collision seen
  from opposite ends. Verify by downloading through the route and reading the
  signer off what arrives. **This is the one item here that is already a
  suspected live finding rather than a hypothesis** — a fix probably belongs
  ahead of the rest of the plan.

  **Confirmed and fixed, 2026-09-18.** It was exactly this. The route served
  `CN=Android Debug`, `debuggable=true`, while a signed `app-release.apk` had
  been in the build output since 2026-09-14. Issue #21 reproduced on the same
  emulator run: the release APK would not install over the debug one
  (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`), which confirms the two are one bug.
  The route now prefers the signed build and marks a debug fallback; the choice
  is pure and tested in `apps/web/src/app/api/app/download/apk.test.ts`.
- **The database at rest is plaintext, and how far that goes.** M2 is a known
  deferral, not a finding to re-discover. What is worth establishing is the
  blast radius: pull the file off a device with the screen lock on and see
  exactly what a person who has the handset ends up with. That figure is what
  should decide M2, and right now it is a guess.

  **Still worth doing, but no longer what decides M2.** Once the download route
  stopped serving a debuggable build (above), `run-as` closed, and the decision
  turned on key custody rather than on blast radius — the reasoning is written
  out under M2 in the review, and the answer is that only a key gated on user
  authentication beats the device lock. The measurement is now a way to say how
  much the remaining exposure is worth, not the thing the decision waits on.
- **The biometric lock is a UI gate, not a data gate** (L1, known). Test that
  it cannot be walked around *within the app* — process death and restore, back
  navigation from a notification tap, the recents screen. The notification-tap
  route is the interesting one: it lands on an asset page by design.
- **Exported components.** `MainActivity` is `exported="true"` (it must be, it
  is the launcher). Check nothing else is, including what the three plugins and
  the background runner merge in — the same merger that quietly contributed
  `SCHEDULE_EXACT_ALARM` and a location permission before.
- **FileProvider paths** (L2, known-broad). Confirm what is actually reachable
  through the provider rather than what the paths file implies.

## Phase 3 · The web app's authorisation surface

The web build is the one with an attacker-reachable surface at all, and the
review admits it got less attention. It is also the build where a mistake is
cheap to make: **the middleware protects everything by default and an
allowlist carves holes in it**, which is the right shape, but the holes are
load-bearing.

The allowlist is eleven entries (`packages/core/src/session.ts`). Three deserve
active testing:

- **`/api/cron/evaluate`** is public and "guarded by its own bearer token" —
  compared with `===` (L3, known, and dismissed as non-exploitable because the
  route is on a trusted network). Worth confirming what the route does with a
  *missing* or empty token, which is a different question from timing.
- **`/api/webauthn/login/*`** are public because the challenge and signature are
  verified in-route. That is the correct design and also the one place where a
  verification mistake means a full authentication bypass. Test: replayed
  challenge, wrong origin, wrong RP ID, a signature over a different challenge,
  and a credential ID that belongs to no registered passkey.
- **`/_next/` and `/icons/` as prefixes.** A prefix match is a broader
  statement than an exact match. Confirm nothing sensitive is served beneath
  them, and that path traversal or encoded separators cannot use the prefix to
  reach a protected path.

Then a mechanical sweep: **every route under `apps/web/src/app/api/`, with no
cookie, must answer 401** — twenty-three route groups, and the ones that write
matter most (`transactions/[id]` PATCH/DELETE, `portfolios/*` restore and
import, `settings` PUT, `scripts/[name]` save). This is a script, and it is the
single highest value-per-hour item in the plan because it is exhaustive,
cheap, and repeatable as a test in CI.

**CSRF is the open question this raises.** Session cookies are `sameSite=lax`,
which does not protect a cross-site `POST` in every browser and does not
protect a top-level form navigation at all. Every mutating route should be
tested from a cross-origin page. If `lax` turns out to be doing the work, that
needs to be written down as a deliberate reliance rather than a default nobody
examined.

## Phase 4 · What the app does with what it is given

Input handling, ordered by what a hostile input could reach:

- **The two routes that touch the filesystem by name.**
  `lib/pinescript/library.ts` guards with a `SAFE_NAME` regex before
  `join(DIR, name)`, and `api/icon` builds a cache path from a validated
  ticker. Both are correct-looking and both are exactly where a traversal
  lives when it lives anywhere. Test with encoded separators, Unicode
  normalisation, null bytes, absolute paths, and long names — and pin the
  result as a test beside `getScript`.
- **SSRF through the webhook URL.** `webhookUrl()` resolves the two stored
  fields and rejects anything not absolute http(s), which stops a relative path
  posting alerts back to Contour itself. It does not stop `http://169.254.169.254`
  or `http://localhost:8123`. On a self-hosted box that is arguably the
  *feature* — Home Assistant is on localhost — so the test is not "can it reach
  internal hosts" but "does it do anything with the response, and can it be set
  by anyone other than the owner". The second half is a Phase 3 authorisation
  question about `PUT /api/settings`.
- **The Delta CSV importer**, which parses attacker-supplied text into rows
  that become money. Not a memory-safety target in TypeScript; the risk is
  quantity/price fields that survive parsing as `Infinity`, `NaN`, `-0` or
  exponent notation and reach the portfolio maths. Fuzz it against
  `packages/core/src/delta-csv.ts` and assert every produced row is finite.
- **Zod at the edges** is claimed as a convention. Verify it is universal by
  listing route handlers with no schema, rather than trusting the claim.

## Phase 5 · Dependencies

The cheapest phase, and the one with a real chance of a finding, because
nothing here is written by us.

`npm audit` across all four workspaces, plus a Gradle dependency check for the
Android side. Two things make this non-routine for this repository:

- **`patches/@capacitor+background-runner+3.0.0.patch`** means one dependency is
  locally modified. An advisory against that package needs reading against the
  patch, and an upgrade needs the patch re-applied — `scripts/runner-notify.test.ts`
  pins that, which is the right guard, but a human still has to read the diff.
- **A vulnerability's reachability differs per build.** A finding in a
  server-only package does not touch the APK, and `scripts/offline-tree.mjs`
  already computes the offline import graph — so it can answer "is this
  dependency even in the device build" mechanically.

Record the result as a dated line, not as a clean bill of health: an audit is a
statement about one day.

## What this plan deliberately does not do

- **It does not re-derive the 2026-08-30 findings.** M1 (pricing discloses the
  tickers) is a property of the design, documented in `CLAUDE.md`, and no test
  changes it. M2 and L1–L3 are known and ranked.
- **It does not test the strategy tooling for authorisation depth.** It is
  server-only, desktop-only, and behind the same middleware; the sweep in
  Phase 3 covers it at the level that matters.
- **It does not attempt to defeat Android's platform security.** Rooting the
  emulator to prove the database is readable proves something already conceded.

## Order, and why this order

| # | Phase | Why here | Rough cost |
|---|---|---|---|
| 1 | Route authorisation sweep (Phase 3, first half) | Exhaustive, scriptable, becomes a CI test the same day | Hours |
| 2 | Traffic capture (Phase 1) | The claim the whole project rests on, and the acknowledged gap | A day, mostly setup |
| 3 | Backup rules (Phase 2, first item) | H1's fix is currently a comment; the manifest argued against the safer option on its strength | Hours |
| 4 | Dependency scan (Phase 5) | Cheap, and stale the day after, so not first | An hour |
| 5 | WebAuthn verification (Phase 3) | Highest severity if wrong, lowest likelihood, most fiddly to test | Half a day |
| 6 | Input handling (Phase 4) | Real but bounded; the traversal guards look right | Half a day |
| 7 | The rest of Phase 2 | Confirms known limits rather than finding new ones | Half a day |

The sweep is first because it is the only item that finishes as a permanent
guard rather than as a finding. The traffic capture is second and not first
only because it needs an emulator, a proxy and a system CA before it can say
anything at all.

## What "done" looks like

Not a clean report. A clean report is what the 2026-08-30 review would have
produced for H1 if it had only read the manifest comment that exists today.

Done is: **the sweep and the backup check running in CI**, the flow inventory
written into the review doc with a date on it, and every claim in
`CLAUDE.md`'s privacy section either demonstrated or reworded to what the
capture actually showed. The last of those is the one to watch — the project has
already had to correct a privacy claim once, and the correction is the reason
that section is trusted now.

# Security and privacy review — 2026-08-30

Contour's pitch is that a portfolio does not leave the phone. This is a review
of whether the shipped artefacts keep that promise, weighted towards the
standalone APK because that is the build the promise is about.

Everything below was checked against **the built APK and the source**, not
against the documentation. Where a claim rests on something I could not run,
it says so.

**Two findings are serious and both are one-line fixes in the manifest.** The
rest is either sound, or a limit of the design that the docs currently
overstate.

## What holds up

- **No analytics, crash reporting or telemetry of any kind.** No Firebase, no
  Sentry, no Crashlytics, no Segment — checked against the Gradle files and
  every `package.json`. The stated direction is kept.
- **No location permission.** It was pulled in transitively by
  `@capacitor/background-runner` and is removed with `tools:node="remove"`;
  `aapt2 dump badging` confirms it is absent from the built APK. The permission
  set is `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`,
  `USE_BIOMETRIC`/`USE_FINGERPRINT`, and four that the background alert check
  needs (`SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`,
  `FOREGROUND_SERVICE`) plus `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
- **Logos were bundled, not fetched.** 274 PNGs shipped inside the APK, so no
  icon CDN learned which assets were held. **This is no longer true as of
  2026-08-31** and the review's claim is left standing rather than quietly
  edited: the bundle redistributed artwork this project has no licence to, so
  the device now fetches each held asset's logo once, from jsDelivr, CoinGecko
  or parqet, and caches it. Those CDNs learn the tickers held, on the same
  terms Binance and Yahoo already do. Fetching the whole set instead would have
  leaked nothing and was not chosen; `docs/asset-logos.md` has the argument.
- **No remote content in the WebView.** `server.url` is unset for the
  standalone build, so the bridge is only ever exposed to local assets.
  External links carry `target="_blank"` and leave for the system browser.
- **API keys never reach an error message.** `CapacitorNet` logs origin and
  path but never the query string, because provider credentials travel as query
  parameters and two routes hand `e.message` back to the caller. That is a
  control that had to be thought of.
- **Web auth is properly built.** scrypt with a per-password random salt and
  `timingSafeEqual`; session cookies `httpOnly`, `sameSite=lax`, `secure` when
  the request arrived over https; a 429 on repeated login attempts; middleware
  matching everything except `_next/static` and `_next/image`, with a short
  explicit public list. `.env` is git-ignored and no `.env` is tracked.

## Findings

### H1 · The portfolio database is eligible for Google Drive backup

`android/app/src/main/AndroidManifest.xml` sets `android:allowBackup="true"`,
and there is **no `fullBackupContent` and no `dataExtractionRules`** — `ls
android/app/src/main/res/xml/` returns only `config.xml` and `file_paths.xml`.

That is the Android default, and the default is: everything in the app's data
directory, the SQLite database included, is eligible for Android Auto Backup —
which uploads to the user's Google Drive.

So an app whose entire premise is that the portfolio stays on the device ships
configured to copy that portfolio, unencrypted, to Google. Backup is
transport-encrypted and tied to the user's account, so this is not an exposure
to strangers; it is an exposure to exactly the party the product says is not
involved.

**Fixed and verified on an emulator**, 2026-08-30. Both rules files now exclude
every domain and include one empty directory for the opt-in of issue #60. The
verification was a controlled pair, because an empty backup proves nothing on
its own — a backup that never ran is also empty:

| build | on-device database | backup result |
|---|---|---|
| rules removed | `contourSQLite.db`, 45,056 B | **4.45 MB blob** containing `db/contourSQLite.db` *and* the WebView's Local Storage |
| rules in place | the same file | no blob; `PFTBT: Transport rejected backup … skipping` |

The blob is what would have reached Google Drive, and it carried more than the
database: the WebView's Local Storage holds the app's price and valuation
cache.

**Re-confirmed against the release build**, 2026-09-18, because the first pass
ran on a debug APK and the rules are manifest attributes a release build
processes differently — `lintVitalRelease` had already refused one version of
this file, so "it held for debug" was not transitive. Signed release APK
installed on the API 36 emulator, setup walked through until
`databases/contourSQLite.db` existed at the same 45,056 B, then
`bmgr fullbackup`: `_full` empty, and `PFTBT: Error -1002 backing up
app.contour.standalone` / `Transport rejected backup … skipping`. H1 is closed
on the artefact people actually install, not only on a bench build.

**Original fix, for the record:** `android:allowBackup="false"`, or a
`dataExtractionRules` that excludes the database. The first is more honest about the product's claim; it
also means a phone-to-phone migration must go through the app's own export,
which is the mechanism the design already provides.

### H2 · The shipped APK is a debug build, signed with the Android debug key

`aapt2 dump xmltree` reports `android:debuggable=true`, and `apksigner
--print-certs` reports `CN=Android Debug, O=Android, C=US`.

**Confirmed on the emulator**, 2026-08-30: `adb shell run-as
app.contour.standalone ls -la databases/` lists `contourSQLite.db` and its
size, without root. That is the whole of it — one command, no exploit.

Two consequences. `debuggable` lets `adb shell run-as app.contour.standalone`
read the app's private data — including the unencrypted database — on any
device with USB debugging on, **without root**, and lets a debugger attach to
the running process. And the debug signing key is the conventional one with
publicly documented passwords; a debug-signed APK is not something to
distribute or to build an update path on.

**Fix:** a release build with a real keystore before the APK is offered to
anyone. This matters more once the public repository lands.

**Closed in the build system on 2026-08-30 and in the artefact on 2026-09-18**,
and the eleven weeks between those two dates are the finding worth keeping.
`android/app/build.gradle` grew a release signing config, and that was recorded
as the fix — but `apps/web/src/app/api/app/download/route.ts` named
`outputs/apk/debug/app-debug.apk` in a `const`, and nobody changed it. So
"Settings → the Android build" went on serving a debug-signed,
`debuggable=true` APK for as long as the fix was believed to be in place. A
signed `app-release.apk` had been sitting in the build output since 2026-09-14,
unserved.

Verified on the emulator, 2026-09-18:

| build | signer | `debuggable` |
|---|---|---|
| `app-release.apk` | `CN=Contour, O=Contour, C=NL` | absent from the manifest |
| `app-debug.apk` | `CN=Android Debug, O=Android, C=US` | `true` |

**Issue #21 is the same bug from the other end, and it reproduced on the way
in.** Installing the release APK over the already-installed debug one failed
with `INSTALL_FAILED_UPDATE_INCOMPATIBLE: Existing package … signatures do not
match newer version`. There is no upgrade path from a debug install to a signed
one: anybody who installed through that link has to uninstall first, losing the
device database with it, so tell them to export before they do.

The route now picks the signed build whenever one exists and marks the debug
build as such when it falls back — `apk.ts` holds the choice and states why
recency deliberately does not decide it.

### M1 · Fetching prices discloses the portfolio, by construction

This is not a defect. It is the gap between what the code does and what the
documentation says, and the documentation is the part that is wrong.

- **Binance** receives the exact set of held coins in a single request:
  `GET /api/v3/ticker/price?symbols=[…]`.
- **Yahoo** receives one request per held equity:
  `GET /v8/finance/chart/{symbol}`.
- The background runner does the same, every 30 minutes, with the app closed —
  reaching `api.binance.com`, `query1.finance.yahoo.com` and
  `finance.yahoo.com`.
- **Since 2026-12-12 it also happens before the person has authenticated.**
  The device asks for the last-seen portfolio's valuation and day changes as
  soon as SQLite opens, which is during the launch animation and while the
  lock is still on screen. No new host and no new field: the same two requests
  the portfolio screen made a second later, moved earlier so the screen opens
  on prices instead of filling in. What changed is the timing, and it is
  written here because "the app fetches prices when you open it" and "the app
  fetches prices while it is still locked" are different sentences to a person
  deciding whether to trust it. A locked phone whose owner never authenticates
  has still named its tickers; the background runner already did that every
  half hour with the app closed, so this widens no exposure that was not
  already there.

The full egress list from the shipped bundle is `api.binance.com`,
`query1`/`query2`/`feeds`/`fc.finance.yahoo.com`, `api.coingecko.com`,
`api.frankfurter.dev`, `api.alternative.me`, and — only if the user configures
them — `api.twelvedata.com` and `www.alphavantage.co`. **Since 2026-08-31 add
`cdn.jsdelivr.net`, `coin-images.coingecko.com` and `assets.parqet.com`**, one
request per held asset the first time its logo is drawn, then never again while
the cache survives. Every other host found
in the bundle (`nextjs.org`, `react.dev`, `w3.org`, `json-schema.org`,
`github.com`, `gnu.org`, `www.tradingview.com`) is licence text, a type
declaration or a credit link, not a request.

Two things sharpen this. The User-Agent is a fixed, distinctive string —
`Contour/1.0 (+self-hosted portfolio tracker)` — which is honest but narrows
the anonymity set to "Contour users". And Yahoo's cookie-and-crumb handshake
means those per-symbol requests carry a cookie that persists in the app's jar,
so they correlate over time rather than arriving as unlinked one-offs.

**What is true:** the portfolio's *values*, quantities, cost bases and history
never leave the device. **What is not true:** that nothing about the portfolio
leaves it. The set of tickers does, necessarily, to anyone who prices them.

**Fix:** state it. `CLAUDE.md` line 65 says "Nothing about the portfolio leaves
the phone", which is too strong — the README does not make the claim at all.
The honest version names what does leave and why it cannot not.

If the composition matters more than the convenience, the options are decoy
symbols, batching everything through one provider, or a proxy the owner runs —
all real costs, none obviously worth it, and all decisions for a person rather
than defaults to change quietly.

### M2 · The database is unencrypted, and SQLCipher is already in the APK

`apps/mobile/src/lib/deps.ts` opens the connection with `false` for encryption
and `"no-encryption"` for the mode. The reasoning in the comment is sound as
far as it goes — "a key this app invented would have to live beside the data it
protects" — but the APK ships `libsqlcipher.so`, so the capability is present
and unused, and Android has somewhere to put a key that is not beside the data:
the Keystore, which can hold a key the app cannot export and which can be gated
on device unlock.

On a locked, non-rooted, non-debuggable phone the current position is
defensible. It stops being defensible in combination with H1 and H2, each of
which produces a copy of the file somewhere the device lock does not reach.

**Fix:** fix H1 and H2 first — they are cheaper and they remove the paths that
make this matter. Then reconsider encryption on its own merits.

**Reconsidered on 2026-09-18, and still deferred.** H1 and H2 are now both
closed on the shipped artefact, which was the precondition. What remained was
the question this note always deferred: on a locked, non-rooted phone running a
non-debuggable build, what does SQLCipher add over the device lock?

The threat worth designing against is somebody holding the handset. Against
that, key custody decides everything, and there are only three answers:

- **A Keystore key the app can fetch unattended** protects a file copied off a
  powered-off device and almost nothing else. In particular it does *not*
  answer `run-as`, because `run-as` is a shell running as the app and can ask
  the Keystore for the same key. On a non-debuggable build `run-as` is already
  gone, so this option's remaining value is close to nil.
- **A Keystore key gated on user authentication**
  (`setUserAuthenticationRequired`, released by the prompt `BiometricLock`
  already raises) is the only option that genuinely improves on the device
  lock, because it makes the data unreadable without a person. It is also the
  only one that turns L1 from a UI gate into a data gate. It is not small: the
  database cannot open until the person authenticates, which reorders the cold
  start `docs/android-launch.md` measured, and it needs an answer for a
  re-enrolled biometric invalidating the key.
- **A passphrase** is strongest and costs a second secret, a recovery story,
  and a prompt on every cold start. For a self-hosted tracker that is a high
  price for a threat the device lock mostly covers.

So the next move, if this is picked up, is the second option and the launch
sequence is the hard part — not the cipher, which is already in the APK.

Two things to carry into that work:

- **Encrypting SQLite would not encrypt everything.** The background runner has
  no access to the database and reads `CapacitorKV` instead, which
  `device-alerts.tsx` fills with the expanded alert rules — and those name the
  held tickers. The WebView's Local Storage holds the price and valuation
  cache, as H1's blob showed. A design that encrypts the database and calls the
  device data encrypted would be the same overclaim M1 records.
- **It does not need to block on this.** Nothing above is a reason to stop
  shipping; it is a reason not to describe the database as protected.

### L1 · The biometric lock does not protect the data

`BiometricLock` is an overlay over a page that has already rendered. It stops a
person picking the phone up and reading the screen, which is what it is for and
what its comments claim. It does not gate the database, so it contributes
nothing against any of H1, H2 or M2. Worth stating plainly so it is not
mistaken for data protection.

### L2 · FileProvider paths are broader than needed

`res/xml/file_paths.xml` declares `<external-path path="."/>` and
`<cache-path path="."/>` — Capacitor's defaults, covering the whole of external
storage and the whole cache directory. The provider is not exported and grants
are per-URI, so this is not an exposure by itself; it is more surface than the
export feature needs.

### L3 · The cron bearer token is compared with `===`

`apps/web/src/app/api/cron/evaluate/route.ts` compares
`header === \`Bearer ${cronSecret}\``, which is not constant-time. Over a
network, against a JavaScript string comparison, this is not practically
exploitable, and the route is on a trusted network by design. Noted for
completeness rather than as something to fix now.

## Not tested

- **The traffic was not captured.** The egress list is derived from the code
  and from strings in the shipped bundle, so anything reached by a dependency
  rather than by this code would not appear in it. The emulator can now answer
  this — boot it with `-http-proxy` — and has not been asked yet.

  H1 and H2 *were* since observed on it. `scripts/emulator.sh` runs an Android
  16 image at the S24's 1080×2340 at 3x; it uses `sg kvm` so it works in a
  shell that started before the group was granted.
- **No dependency vulnerability scan.** `npm audit` and a Gradle equivalent are
  worth running separately; they answer a different question from this review.
- **The web app was reviewed second and less deeply.** It is designed for a
  trusted network — the Home Assistant webhook is unauthenticated by design,
  which is a property of webhooks and documented as such.

## In order

1. `android:allowBackup="false"` (H1). One line, and the largest single gap
   between what the app claims and what it does.
2. A release keystore and a non-debuggable build (H2), before the APK is
   offered to anyone.
3. Correct the privacy claim in `CLAUDE.md` (M1) so it says what is true:
   values stay, tickers go. The README makes no such claim and needs nothing.
4. Revisit database encryption (M2) once 1 and 2 have removed the paths that
   make it urgent.

**As of 2026-09-18 all four are done**, 4 having been answered with a reasoned
"not yet" rather than an implementation — see M2 for what the next move would
be and why it is a launch-sequence problem rather than a cipher problem.

What 2 taught, and it generalises past this document: a fix recorded against
the build system is not a fix until something serves it. H2 read as closed for
eleven weeks while every phone that followed the download link got the
vulnerable build. Where a finding's fix and its delivery live in different
files, the delivery is the one to verify.

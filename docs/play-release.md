# Publishing Contour on Google Play

What the repository already does, what a person has to do by hand, and the two
things that decide the timeline. Written 30 August 2026 against #61.

Read `docs/privacy-policy.md` alongside this: Play requires a hosted privacy
policy from **every** app, including one that collects nothing, and that file is
the text to host.

---

## The two things that will actually delay this

**1. The developer account's identity — now the critical path.** #68, and it is
blocked on a register change.

A **personal** account created after 13 November 2023 has no production access
until it has run a closed test with at least **12 testers opted in continuously
for 14 days**: twelve real Google accounts, each of which has to open the opt-in
link, press *Become a tester*, install from the Play Store, and stay opted in
for the whole fortnight. Google then asks how you recruited them and what
feedback you got, so a headcount alone does not pass.

An **organisation** account is exempt from all of that, and is the route taken
here. It needs a D-U-N-S number — already issued, **473999192**, so no request
and none of the up-to-30-day wait Google warns about — plus a register extract
and photo ID.

The cost that replaces the testers is a published identity, and one trap worth
stating twice: **hiding an address in the national register does not hide it on
Google Play.** For an organisation account Google displays the legal name, the
D-U-N-S number, the legal address and the developer contact details on the
store page, and in the EU the DSA's trader-transparency rules make that
mandatory rather than optional.

**The stale D&B record does not stay invisible; it becomes the published
address.** Google's own requirement is that "the legal name and address in your
Google payments profile match those in your Dun & Bradstreet profile"
(<https://support.google.com/googleplay/android-developer/answer/13634888>), so
there are only two outcomes and neither is "it quietly ages out":

- Enter the **new** address and the payments profile disagrees with D&B.
  Verification fails; this is the commonest organisation-account rejection.
- Enter the **old** address so verification passes, and the old address is what
  Play publishes.

**Altares does sync from KVK, and an earlier version of this file said it does
not.** Corrected 13 December 2026, after Roy asked whether that was actually
true. Altares' own customer service page says KVK communicates every change to
Dun & Bradstreet, Altares checks and processes it, and "de volgende werkdag"
the new data is live in the D&B products
(<https://www.altares.nl/contact/klantenservice/>). So the first move is **to
read the record, not to file a correction**: look the number up at
<https://www.altares.be/onze-data/duns-nummer/> and see which address it
carries today. Only if a processed KVK change has not appeared after a couple
of working days is this a support case.

*State on 13 December 2026: the KVK change was made some time ago and the D&B
record still carries the old address, so this is not propagation lag.*

**The likely cause, and the thing to check first.** Altares says the address
comes from the KVK handelsregister, so a change that has not landed after weeks
usually means **the D-U-N-S record is not linked to the KVK number**. That is
common when a number was requested by hand for an Apple or Google application
rather than created from the register feed, which is how this one came about.
If the record carries no KVK number or the wrong one, the feed has nothing to
match on and waiting will never fix it.

Two routes, in order:

1. **Altares klantenservice** (<https://www.altares.nl/contact/klantenservice/>),
   and their help centre article on where the registered address comes from
   (<https://help.altares.nl/en/articles/5406069-where-does-the-registered-address-you-list-for-our-company-come-from>).
   Lead with the diagnostic question — *is this D-U-N-S record linked to my KVK
   number?* — rather than with the address, because their standard answer is
   "report it at the KvK" and that has already been done. Give them the D-U-N-S
   number, the KVK number, both addresses and the date of the KVK change, and
   **ask for the existing number to be updated rather than a new one issued.**
2. **An AVG rectification request, if the old address is a home address.**
   Altares' gebruiksvoorwaarden (<https://www.altares.nl/legal/gebruiksvoorwaarden/>)
   grant a right of access, correction, erasure and objection, exercised by
   writing to ALTARES – D&B, Otto Reuchlinweg 1094, 3072 MD Rotterdam. An
   Article 16 rectification carries a one-month deadline where an ordinary
   data-quality request carries none. This only applies where the address is
   *personal* data, so it fits an eenmanszaak run from home and not a BV's
   registered office.

**D&B's D-U-N-S Profile Manager is not a route from here.** An earlier version
of this file pointed at <https://www.dnb.com/en-us/smb/duns/duns-manager.html>;
that is D&B's US small-business tool and Netherlands records belong to Altares
exclusively. There is no public Altares self-service correction form, and no
documented turnaround for a correction either; both were searched for.

One tension worth knowing about, because it is why this gets verified rather
than assumed: KVK's own page says it does not pass address changes to other
organisations, naming the Belastingdienst as the exception. Altares says the
opposite about itself. Both can hold, because Altares is a licensed
Handelsregister data partner on the mutation feed rather than a third party
being notified.

Correcting it after registering is possible — a name or address change inside
the same country updates the existing payments profile rather than needing a
new one — but the old address is public while the correction runs, and it still
runs at D&B's pace. **Ask Altares to update the existing D-U-N-S record, not to
issue a new number**: a changed D-U-N-S forces a new payments profile, which is
the genuinely painful path.

**2. The source obligation — resolved 13 December 2026.** Contour is AGPL-3.0,
so distributing the binary obliges you to offer the corresponding source to
whoever receives it. This used to need a hosted tarball of the offline subset,
because the repository was private.

<https://github.com/r-duisters/Contour> **is now public**, and the full
description names it, so the obligation is discharged by the repository itself.
The rule that remains is the ordering one: **do not upload a binary before the
commit it was built from is pushed.**

---

## What is already done

- `assembleRelease` and `bundleRelease` both work, and both produce an
  **unsigned** artefact when no key is configured rather than falling back to
  the Android debug key.
- A signed release APK has been verified end to end with a throwaway key: no
  `debuggable` attribute, correct signer, backup rules intact after resource
  compilation.
- The manifest declares **no permission Play restricts**. Two were removed for
  this, and `scripts/android-manifest.test.ts` fails the build if either comes
  back — see "What the policy cost" below.
- `versionCode` is minutes since 2026-01-01, so it is monotonic and every build
  is distinguishable. Play rejects a re-used `versionCode`, so this is load
  bearing here as well as in the launcher's icon cache.

## What a person has to do

### 1. The account — #68

<https://play.google.com/console> — a one-off US$25 registration fee, and
identity verification. **Organisation**, for the reason above. Do this last: it
is the only step that locks something in, and every other item on this page is
independent of it.

### 2. The upload key

Play App Signing is mandatory for new apps: **Google holds the key that signs
what users install**, and the key you generate below is the *upload* key, which
only proves uploads come from you. That is a meaningful difference from a
sideloaded release — losing an upload key is recoverable through Play support,
whereas losing an app signing key would not be. Keep it safe anyway; a reset is
a support ticket and a wait.

Generate it outside the repository. Nothing in this project reads a key from
inside the tree, and `.gitignore` covers `keystore.properties`, `*.jks` and
`*.keystore` as a second line:

```bash
keytool -genkeypair -v \
  -keystore ~/contour-upload.jks \
  -alias contour-upload \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=Contour, O=Contour, C=NL"
```

It asks for a store password and then a key password. Use a password manager;
these are not recoverable. Then, in `android/keystore.properties` — untracked,
and the build reads it from there or from the environment:

```properties
storeFile=/home/<you>/contour-upload.jks
storePassword=<store password>
keyAlias=contour-upload
keyPassword=<key password>
```

For CI, set `CONTOUR_KEYSTORE`, `CONTOUR_KEYSTORE_PASSWORD`, `CONTOUR_KEY_ALIAS`
and `CONTOUR_KEY_PASSWORD` instead; the build prefers the properties file and
falls back to these.

### 3. Build the bundle

Play takes an Android App Bundle, not an APK:

```bash
npm run build            # the static export the shell bundles
npx cap sync android     # copy it into android/ and re-check the plugin list
npm run android:bundle   # → android/app/build/outputs/bundle/release/app-release.aab
```

`android:bundle` does **not** run the first two steps. Skipping them uploads
whatever web assets were last synced, which is the kind of mistake that ships a
month-old screen with a current version number.

Verify before uploading:

```bash
# Signed by your key, not the debug key.
# jarsigner, NOT apksigner: an AAB is a jar, and apksigner fails on it with
# "ApkFormatException: Missing AndroidManifest.xml" — it wants an APK's
# structure. Use apksigner only on android/app/build/outputs/apk/release/.
jarsigner -verify -verbose:summary \
  android/app/build/outputs/bundle/release/app-release.aab | tail -3
# No restricted permission survived the merge.
# Match `uses-permission` specifically. A bare grep for `android.permission.*`
# also catches the `android:permission=` attribute that guards a <service>,
# which is the opposite of a request — it is the permission a *caller* must
# hold. That form added BIND_JOB_SERVICE (WorkManager's job service) and DUMP
# to the output, so the list disagreed with the one below and read as two
# restricted permissions appearing from nowhere.
grep -o 'uses-permission android:name="android.permission.[A-Z_]*"' \
  android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml \
  | grep -o 'android.permission.[A-Z_]*' | sort -u
```

The second list contains exactly these eight, verified 2026-12-12: `ACCESS_NETWORK_STATE`,
`FOREGROUND_SERVICE`, `INTERNET`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`,
`USE_BIOMETRIC`, `USE_FINGERPRINT`, `WAKE_LOCK`. `FOREGROUND_SERVICE` and
`USE_FINGERPRINT` come from androidx (WorkManager and androidx.biometric); no
service in the merged manifest declares a `foregroundServiceType` and nothing
starts one, so neither needs a Play declaration.

**Never upload the wrapper.** Setting `CONTOUR_URL` builds *Contour LAN* — a
WebView onto a running server, with a different application id. It is a
development tool and it is not what this listing is for.

### 4. The Data safety form

Play defines *collect* as "transmitting data from your app off a user's device".
Against that definition Contour's honest answers are:

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **No** |
| Is all user data encrypted in transit? | Yes (every endpoint is HTTPS) |
| Do you provide a way for users to request data deletion? | Data never leaves the device; uninstalling removes it |

Everything a person enters stays in the app's private storage. There is no
account, no analytics SDK, no advertising SDK, no crash reporter and no server
belonging to this project.

**The one judgement call**, and it is worth making deliberately rather than by
default: the Google backup opt-in. When it is on, Contour writes an export into
a directory Android's backup service may copy to the user's own Google Drive.
Contour transmits nothing — Android does, to the user's own account, at the
user's explicit request — so under Play's definition this is not collection by
the app, and the form is answered "No" above. It is disclosed in plain words in
the privacy policy regardless, because "we do not collect anything" and "there
is a switch that copies your ledger to Drive" both being true is exactly the
kind of thing a person should read from us rather than discover.

If you would rather be conservative, declare *Financial info → other financial
info*, collected, not shared, optional, for app functionality. It costs a line
in the listing and no argument later.

### 5. The rest of the listing

**The copy is written.** `docs/play-listing.md` holds the title, the short
description and the full description as they ship, with the reasoning behind
each. Paste from there; do not rewrite in the Console, or the two drift and the
file stops being the record.

- **Privacy policy URL** — required for every app. Host `docs/privacy-policy.md`
  somewhere public and stable and paste the URL. A public gist works while the
  repository is private.
- **App category** — Finance.
- **Content rating questionnaire** — no user-generated content, no ads, no
  purchases, no data sharing. It will come out at the lowest rating.
- **Target audience** — 18+, and not designed for children.
- **Financial features declaration** — Finance apps are asked what financial
  features they have. Contour is none of the listed ones: it does not trade,
  hold funds, lend, transfer money or handle cryptocurrency custody. It displays
  prices and records what its user typed. Answer accordingly; do not leave it
  blank.
- **Graphics — all three exist; upload these files, do not make new ones.**

  | Asset | File |
  |---|---|
  | Store icon, 512×512 | `docs/play-assets/contour-store-icon-512.png` |
  | Feature graphic, 1024×500 | `docs/play-assets/contour-feature-graphic-1024x500.png` |
  | Phone screenshots, 780×1688 | `docs/screenshots/*.png` (four portrait) |

  The store icon is a copy of `apps/web/public/icons/maskable-512.png`, which
  `scripts/generate-icons.mjs` writes from the one place the mark's geometry
  lives. It is the *maskable* variant on purpose: a full-bleed square with
  square corners, because Play applies its own rounding and an icon that
  arrives pre-rounded gets rounded twice. Regenerate rather than export by
  hand, so the store icon and the launcher icon cannot drift.
- **Ads** — declare none. There are none.

---

## What the policy cost

Two permissions were removed to make the app publishable, and it is worth
recording that neither was cosmetic and neither cost a feature.

**`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`** bought Android's one-tap "let this run
in the background" dialog, which the setup flow offered once. Play permits the
permission only where doze breaks the *core* function of the app, and Android's
own documentation lists the cases: calling apps, safety apps, task automation,
peripheral companions. A price-alert tracker is on none of them, and it would
not be honest to claim otherwise — the app checks alerts every time it is
opened, so doze delays them rather than breaking them.

What replaces it is the same destination one tap further away.
`BatteryOptimizationPlugin` now opens the battery-optimisation **list**, which
needs no permission, and reading the current state never needed one either. So
the screen still knows whether Android is throttling the background check and
still offers a way out; the person has to find Contour in a list to take it. The
copy says so.

**`SCHEDULE_EXACT_ALARM`** was never ours. `@capacitor/local-notifications` and
`@capacitor/background-runner` both declare it, because both can schedule a
notification for a time, and the manifest merger folds it in silently. This app
never schedules for a time — every `LocalNotifications.schedule` call omits the
`schedule` field, which posts immediately and sets no alarm. Play treats it as
restricted and expects a declaration naming an alarm-clock or calendar use case
this app does not have.

Removing it was **not** free, and the cost was nearly invisible.
`isExactNotification` defaults to `true` in `@capacitor/local-notifications`,
and the plugin tests that flag *before* it looks at whether a notification is
scheduled at all: with `canScheduleExactAlarms()` false, `schedule()` opens
Android's "Alarms & reminders" settings screen and posts nothing. So on Android
12 and above every alert would have become a settings screen. The fix is one
option on the call — `isExactNotification: false` — and
`scripts/exact-alarm.test.ts` pins it to every `schedule()` call, because
nothing else can catch it: it type-checks, builds and passes every other test,
and misbehaves only on a real phone at the moment an alert fires.

The half-hourly background check is unaffected either way.
`@capacitor/background-runner` schedules it with a WorkManager
`PeriodicWorkRequest`, which uses no alarm at all; the runner's own notification
path touches `AlarmManager` only for a notification with a `scheduleAt`, and
already falls back to `setAndAllowWhileIdle` when the permission is absent.

Both would have built, installed and run perfectly. The rejection would have
arrived weeks later from a review queue, which is why
`scripts/android-manifest.test.ts` now fails on either of them rather than
leaving it to be rediscovered.

---

## The order to do it in

The account is **last**, not first. It is the only step that locks something in
publicly, and every other item here is independent of it.

1. **Check the D&B record, then correct it only if it needs it.** The critical
   path, and the only step with someone else's turnaround in it. Start it
   first, finish it last. Altares syncs from KVK by the next working day, so
   read the record before assuming it has to be chased.
2. Host `docs/privacy-policy.md` and keep the URL.
3. Generate the upload key, if it is not already in `android/keystore.properties`.
4. Build and sign the bundle (§3).
5. Register the account, US$25, **organisation** (§1).
6. Create the app, paste the listing from `docs/play-listing.md`, upload the
   three graphics named in §5.
7. Data safety form (§4), content rating, target audience, financial-features
   and ads declarations.
8. Upload the bundle to a closed track first, then promote. An organisation
   account needs no 12-tester period, but a track you can withdraw is cheaper
   than a production listing you cannot.

## Still open

- **The D&B address.** See "The two things that will actually delay this".
  Everything else on this page can proceed in parallel.
- *Issue numbers in this file (#41, #53, #61, #67, #68) refer to the archived
  `r-duisters/Trader` repository and do not resolve in `r-duisters/Contour`.
  They are left as provenance, not as links to follow.*
- Instructions for lifting the background restriction per manufacturer (#67) —
  the user-facing cost of losing the one-tap battery dialog.
- `/api/app/download` still serves whatever the last build produced (#61's last
  loose end). Once Play is the channel, decide whether it serves the release
  build or stops advertising itself.
- The CI job builds `assembleDebug` and uploads it as an artefact. Its name does
  not say "debug". Either rename it or move it to the release variant.

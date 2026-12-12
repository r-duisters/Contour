# Capture brief — Play Store screenshots and promo video

For the agent driving the emulator. Read all of section 1 before launching
anything. The shot lists are not here — they live in
`docs/play-video-storyboard.md`, which is the single authority on what to
shoot and in what order. This file is how to shoot it.

Target build: one carrying the fixes for **#35** (non-USD income rendered no
amount), **#36** (the holdings sort naming the wrong figure) and ideally
**#37** (the first-run empty state flashing). Before #35's fix the Ledger has
a blank dividend row in frame; before #36's the hero shot's sort control reads
"gain %" over an order that does not follow it.

**After installing, remove the sample portfolio and load it again.** #35's fix
changes what the importer *stores*, and nothing can backfill a rate without a
network, so a sample portfolio imported by an older build keeps its blank
dividend however new the APK is. Delete and re-add; re-importing will not do
it, because the importer skips duplicates.

---

## 1. Hard rules

**1.1 Never capture Roy's real portfolio.** Not blurred, not cropped, not "just
the chart". Every frame that ships must come from the bundled sample portfolio.
This is a personal-finance app whose entire positioning is that figures stay on
the device; a promo asset containing real holdings would contradict the product
and disclose his net worth. If you find yourself looking at real figures, stop
and report rather than editing around them.

**1.2 Use a clean emulator with the sample data.** Wipe the AVD, install the
APK, run the setup wizard, and press **"Load a sample portfolio"** on the data
step. The wizard creates two portfolios — the one you name, and "Sample
portfolio" — and leaves the sample selected. That is what you shoot.

The sample holds AAPL, MSFT, NVDA, ASML.AS, SHELL.AS, BTC, ETH, SOL, EUR and
USD cash, and one AAPL dividend. Mixed on purpose: crypto, US shares, EU
shares, cash and income in one portfolio. Every row's note reads "Sample data,
not a real holding" — if a note is visible in a frame, that is fine and
desirable.

**1.3 Prices are live.** The sample's *quantities* are fixed but its valuation
comes from real market data, so figures differ between runs. Don't retake a
shot to match an earlier number; just keep one session's captures consistent
by shooting them in one sitting.

**1.4 Report, don't improvise.** If a screen is broken, empty, or shows a
figure that looks wrong, capture it anyway as `BUG-<screen>.png`, keep going,
and list it at the end. Do not fix the app.

---

## 2. Device setup

### 2.1 The AVD

Create or select a **1080 x 1920, 480 dpi** profile. Exactly 9:16 matters:
Play's recommendation surfaces require at least four screenshots at 1080px
minimum in 9:16, and a taller panel (1080x2400) does not qualify for those
even though it is accepted for the listing.

    emulator -avd <name> -no-boot-anim -no-snapshot-load

### 2.2 Status bar hygiene — required, not cosmetic

Play's own guidance: *"Edit excess elements in the notification bar. Do not
show service providers or notifications. The battery, WiFi, and cell service
logos should be full."* SystemUI demo mode does this properly, so nothing
needs retouching afterwards:

    adb shell settings put global sysui_demo_allowed 1
    adb shell am broadcast -a com.android.systemui.demo -e command enter
    adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0940
    adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
    adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
    adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile show -e datatype none -e level 4
    adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false

Afterwards: `adb shell am broadcast -a com.android.systemui.demo -e command exit`

Demo mode does not always survive an app restart — re-send `enter` and the
`clock`/`battery`/`network` lines if the bar changes mid-shoot.

### 2.3 Stills

    adb exec-out screencap -p > raw/<name>.png

**Then flatten.** `screencap` writes PNG with an alpha channel; Play requires
"24-bit PNG (no alpha)" and rejects otherwise:

    magick raw/<name>.png -background '#0a0a0a' -alpha remove -alpha off -strip play/<name>.png

Verify one: `magick identify -format '%wx%h %[channels]\n' play/<name>.png`
should print `1080x1920 srgb` — not `srgba`.

### 2.4 Video

    adb shell screenrecord --bit-rate 16000000 --size 1080x1920 /sdcard/clip.mp4
    # Ctrl-C to stop, then:
    adb pull /sdcard/clip.mp4 video/<name>.mp4

`screenrecord` stops at 180 seconds, so shoot one clip per beat rather than
one long take — it also makes a retake cheap.

**Low average frame rates are expected and are not a fault.** `screenrecord`
emits a frame when the screen changes, so a clip that is mostly a still screen
reports a low average — the 12 December takes came in at 1.5 to 30fps by that
measure while carrying 20 to 60fps *through every moment of motion*. Do not
switch to `scrcpy` over it, and do not speed up the capture to compensate.
Check the distribution rather than the average if it ever matters:

    ffprobe -v error -select_streams v:0 -show_entries frame=pts_time \
            -of csv=p=0 clip.mp4

**Hold two seconds of stillness before and after every action**, and let each
screen settle before moving on. That headroom is what the edit cuts into, and
its absence is why the first `b4-asset` take could not be used: it never
reached the rows it was shot for.

---

## 3. What to shoot

Both lists live in `docs/play-video-storyboard.md`:

- **"The screenshots, which carry more weight than the video"** — eight stills,
  in order. The first two appear in Play's search results, so their order is
  load-bearing rather than cosmetic.
- **"The capture list, for whoever shoots it"** — six clips, each with what to
  do and what must be in frame.

Shoot every still and every clip. Portrait, no device frame (Play discourages
device imagery), no added text, no fingers on screen.

Two clips are new and have no previous take to look at:

- **`b0-splash`** — force-stop, then launch, and keep recording until the
  portfolio has drawn. The cut needs the mark *and* its handoff into the
  portfolio with no black gap between them. Read `docs/android-launch.md`
  first: the mark is drawn four times before the portfolio appears and only
  some of those are ours, so say which one you captured.
- **`b10-import-export`** — More → Portfolio data. Import a Delta CSV, let the
  rows land in the Ledger, then tap an export and let the share sheet open.
  Both halves matter: coming in and going out are one beat.

## 5. Do not shoot

- **Any real portfolio.** See 1.1.
- **Light mode.** It does not exist; the app is dark only (issue #2).
- **The risk-metric chart on anything but BTCUSDT.** Off Bitcoin the risk line
  draws but its ladder does not, because the curves are fitted to BTC. A
  viewer cannot know that and the frame would mislead.
- **Backtest, Analyze, Alerts.** Desktop-only strategy tooling. Showing it in a
  phone promo advertises something the APK does not do.
- **Notifications, battery-optimisation prompts, or any system dialog.**
- **Anything with a visible email address, file path, or device name.**

---

## 6. Separate deliverable: the feature graphic

Not a capture — a 1024x500 graphic, and Play requires one before the listing
can publish. Two constraints that conflict with the app's own palette:

- "Avoid using pure white, black, or dark gray. These colors can blend in with
  Google Play's background." Contour's ground is `#0a0a0a`, which is exactly
  what that warns against.
- "Do not use prominent branding that is similar to your app icon" — the icon
  is already the blue tile, so the graphic should not just be a bigger one.

So: build it on the identity blue `#2563eb` — the mark's tile colour per
`BRAND.md`, not the `#3b82f6` UI accent — with app UI as the subject, keep the
focal point centred away from the cutoff zones, and do not put the mark large
in the middle. `BRAND.md` governs the rest. Flag this back rather than
inventing copy for it — taglines on store assets are a brand decision.

---

## 7. Deliver

    <scratchpad>/capture-<build>/
      raw/        every screencap, unmodified
      play/       the eight flattened 24-bit PNGs
      video/      every clip from the capture list, plus spares
      REPORT.md   what you shot, what you could not, every BUG-*.png with
                  the screen and what looked wrong

Report at the end: the build you used, whether `b9-offline` worked, which
drawing of the mark `b0-splash` caught, and anything in section 5 you had to
go near.

**One thing the emulator cannot settle.** `b9-offline` is the film's argument
and issue #33 — that the portfolio draws real values with no network — is
still unverified on real hardware. An emulator in airplane mode is good enough
to *shoot*, and not good enough to *prove*. Capture it, and say plainly in the
report that it was captured on an emulator, so nobody mistakes the footage for
the verification.

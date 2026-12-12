/**
 * Where a given phone hides the setting that stops it killing this app.
 *
 * Android treats a periodic job as a suggestion, and the manufacturers treat
 * it as an invitation. `apps/mobile/public/runner/alerts.js` is meant to run
 * every half hour and on a battery-optimised phone may be deferred for far
 * longer — so a person sets an alert, nothing arrives, and **a notification
 * that never came looks exactly like a market that did not move.** They
 * cannot tell those apart, which is why this is a support problem rather than
 * a bug report.
 *
 * `BatteryOptimizationPlugin` already opens Android's own
 * battery-optimisation list, and that part is an API: it works everywhere and
 * does not go stale. What it cannot do is tell somebody with a Samsung that
 * the setting which actually matters there is a *different* one, two menus
 * away, under a name Android never uses.
 *
 * ## Why the wording hedges, and must keep hedging
 *
 * Paths below are from dontkillmyapp.com, read 2026-12-12. That source warns
 * — and the warning is carried here because it changes what the app may
 * claim — that the layouts and labels change between OS versions, and that
 * firmware updates and reboots silently revert the setting. Samsung's current
 * releases are not even documented with text labels.
 *
 * So this is phrased as somewhere to look, never as a promise, and the system
 * dialog is always offered alongside it. **A confidently wrong settings path
 * is worse than none:** somebody follows it, does not find the screen, and
 * concludes the app is broken rather than that the instructions are stale.
 *
 * Honor and Nothing are deliberately absent. Neither has published guidance,
 * and guessing from a sibling brand's menus is exactly the confident wrongness
 * above. They get the generic path, which is the version-stable one.
 */

export type BatteryGuidance = {
  /** What the person would call their phone, not what `Build` calls it. */
  brand: string;
  steps: string[];
  /** Said only where following the steps still may not be enough. */
  caveat?: string;
};

export const BATTERY_GUIDANCE_GENERIC: BatteryGuidance = {
  brand: "your phone",
  steps: [
    "Settings → Apps → Contour → Battery",
    "Choose Unrestricted, or turn off any background restriction",
    "Settings → Battery: turn off Adaptive battery if it is there",
  ],
};

const GUIDANCE: Record<string, BatteryGuidance> = {
  samsung: {
    brand: "Samsung",
    steps: [
      "Settings → Battery → Background usage limits",
      "Turn off “Put unused apps to sleep”",
      "Open “Never sleeping apps” and add Contour",
      "Check Contour is not under Sleeping or Deep sleeping apps",
    ],
  },
  xiaomi: {
    brand: "Xiaomi",
    steps: [
      "Settings → Apps → Contour → Battery saver → No restrictions",
      "Settings → Apps → Contour → Autostart: turn it on",
      "Security app → Battery → turn off battery saving modes",
      "In Recents, drag Contour down to lock it",
    ],
    caveat:
      "Xiaomi needs both the battery setting and Autostart. One without the other is not enough.",
  },
  oneplus: {
    brand: "OnePlus",
    steps: [
      "Settings → Battery → Battery optimisation → Contour → Don’t optimise",
      "In the same menu, turn off Deep optimisation and Adaptive Battery",
      "Settings → Apps → Contour: allow App Auto-Launch if it is listed",
      "In Recents, long-press Contour and lock it",
    ],
    caveat:
      "OnePlus has been known to switch this back on its own, and an update will reset it. Worth re-checking if alerts stop.",
  },
  oppo: {
    brand: "Oppo",
    steps: [
      "Settings → Battery → Contour → allow background running",
      "Settings → Apps → Contour → Allow Auto Start-up",
      "In the Security app, find Startup manager and allow Contour",
      "Pin Contour in Recents",
    ],
  },
  vivo: {
    brand: "Vivo",
    steps: [
      "Settings → Battery → Contour → Unrestricted battery usage",
      "Settings → More settings → Applications → Autostart: turn Contour on",
      "Settings → Battery → Background power consumption: allow Contour",
      "In Recents, choose Lockdown on Contour",
    ],
  },
  huawei: {
    brand: "Huawei",
    steps: [
      "Settings → Battery → App launch → Contour → Manage manually",
      "Turn on all three switches there",
      "Settings → Battery → Power plan → Performance",
      "Add Contour to Protected apps",
    ],
    caveat:
      "Some Huawei phones run a service that stops background work regardless of these settings. If alerts still do not arrive, opening the app is the reliable way to get them.",
  },
  motorola: {
    brand: "Motorola",
    steps: [
      "Settings → Apps → Contour → Battery → Unrestricted",
      "Settings → Battery: turn off Adaptive battery",
      "If it says “Background activity restricted”, tap it and Remove",
    ],
    caveat:
      "Motorola’s battery-care feature can still stop background work even when it looks switched off. Opening the app is the reliable way to get alerts.",
  },
  sony: {
    brand: "Sony",
    steps: [
      "Settings → Apps → Special app access → Power saving feature",
      "Set Contour to Excepted",
      "Turn STAMINA mode off, and avoid “Prefer battery time”",
    ],
  },
  google: {
    brand: "Pixel",
    steps: [
      "Settings → Apps → Contour → Battery → Unrestricted",
      "Settings → Battery → turn off Adaptive battery",
    ],
  },
};

/** The manufacturers there is published guidance for, lowercase. */
export const KNOWN_BATTERY_BRANDS: readonly string[] = Object.keys(GUIDANCE);

/**
 * Guidance for a value read from `Build.MANUFACTURER`.
 *
 * Matching is case-insensitive and trims, because `Build.MANUFACTURER` is
 * whatever the vendor wrote: "samsung" lowercase on one phone, "HUAWEI" on
 * another. An unrecognised phone gets the generic path rather than an empty
 * list — a screen that promises instructions and shows a gap is the one
 * outcome worse than generic ones.
 */
export function batteryGuidance(manufacturer: string): BatteryGuidance {
  return GUIDANCE[manufacturer.trim().toLowerCase()] ?? BATTERY_GUIDANCE_GENERIC;
}

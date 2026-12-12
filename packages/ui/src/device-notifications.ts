/**
 * What a phone has to agree to before an alert can reach anybody.
 *
 * Two separate permissions, and they fail differently. Android 13 and later
 * post nothing at all without notification permission, which is loud: no
 * notification ever appears. Battery optimisation is quiet — the scheduled
 * background check is simply deferred, sometimes for hours, sometimes
 * forever, and the only symptom is a notification that does not arrive, which
 * looks exactly like a market that did not move. The second is the one worth
 * asking about explicitly, because nobody would ever go looking for it.
 *
 * Everything here answers safely off a phone. `packages/ui` is shared with a
 * web build that has no Capacitor at all, so each call feature-detects and
 * returns the honest "not available" rather than throwing — the setup step
 * then simply does not draw the control, which is the same rule
 * `sendTestNotification` follows on the settings screen.
 */

export type NotificationPermission = "granted" | "denied" | "unavailable";

async function native(): Promise<boolean> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Whether this is running inside the APK rather than a browser.
 *
 * The other functions here answer "not available" and let a screen draw
 * nothing, which is the right shape when the question is a capability. This
 * one exists for the case where both platforms *can* do the thing and the
 * honest description of it differs — the setup flow tells somebody where their
 * prices are checked from, and "on this phone, while the app is shut" is true
 * of one build and not the other.
 *
 * Prefer a feature check to this wherever a feature is what you mean. Asking
 * which platform you are on is how two code paths start.
 */
export async function isDevicePlatform(): Promise<boolean> {
  return native();
}

/** Ask for permission to post notifications. Idempotent once granted. */
export async function requestNotifications(): Promise<NotificationPermission> {
  if (!(await native())) return "unavailable";
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const current = await LocalNotifications.checkPermissions();
    if (current.display === "granted") return "granted";
    const asked = await LocalNotifications.requestPermissions();
    return asked.display === "granted" ? "granted" : "denied";
  } catch {
    return "unavailable";
  }
}

/**
 * Whether the scheduled check is already free to run.
 *
 * `null` means the question does not apply here — a browser, or a phone below
 * API 23 where there is no doze to be exempt from. The caller draws nothing
 * for null rather than offering a button that cannot do anything.
 */
export async function isBatteryExempt(): Promise<boolean | null> {
  if (!(await native())) return null;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    const plugin = registerPlugin<BatteryOptimization>("BatteryOptimization");
    return (await plugin.isExempt()).exempt;
  } catch {
    return null;
  }
}

/**
 * Open Android's battery-optimisation list, and answer with where it left
 * things.
 *
 * Not the one-tap allow/deny dialog: that needs
 * REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, which Google Play prohibits for an app
 * of this kind. The destination is the same and the person has to find Contour
 * in a list to reach it, so a `false` here means "did not do it" far more often
 * than it means "chose not to".
 */
export async function requestBatteryExemption(): Promise<boolean | null> {
  if (!(await native())) return null;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    const plugin = registerPlugin<BatteryOptimization>("BatteryOptimization");
    return (await plugin.request()).exempt;
  } catch {
    return null;
  }
}

/**
 * Which phone this is, for `batteryGuidance`.
 *
 * `null` off a device, where the question is meaningless — the caller then
 * draws the generic guidance, which is also what an unrecognised
 * manufacturer gets, so there is one fallback rather than two.
 */
export async function deviceMake(): Promise<DeviceMake | null> {
  if (!(await native())) return null;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    const plugin = registerPlugin<BatteryOptimization>("BatteryOptimization");
    return await plugin.deviceMake();
  } catch {
    return null;
  }
}

/** What the device says about itself. Everything here is about the phone. */
export type DeviceMake = {
  manufacturer: string;
  model: string;
  /** e.g. "14". */
  release: string;
  /** API level. */
  sdk: number;
  /** versionCode, as a string because it is an identifier, not a quantity. */
  build: string;
};

/** The local plugin in `android/app/src/main/java/app/contour/local`. */
type BatteryOptimization = {
  isExempt(): Promise<{ exempt: boolean }>;
  request(): Promise<{ exempt: boolean }>;
  deviceMake(): Promise<DeviceMake>;
};

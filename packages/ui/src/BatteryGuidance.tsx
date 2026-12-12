"use client";

import { useEffect, useState } from "react";
import { BATTERY_GUIDANCE_GENERIC, batteryGuidance } from "@/core/battery-guidance";
import { deviceMake } from "@/components/device-notifications";

/**
 * Where this phone hides the battery setting that silences the app.
 *
 * **Two render sites, and the second one is the point.** This lived inline in
 * the setup wizard, and only there: step 4, shown when notifications are on, no
 * exemption is held, and the app is running natively. Issue #31 found what that
 * costs. The guidance itself invites a return visit — the OnePlus entry says
 * "OnePlus has been known to switch this back on its own, and an update will
 * reset it. Worth re-checking if alerts stop" — but the only route back was
 * More -> Set up again, whose subtitle reads "Currency, a new portfolio,
 * import" and mentions neither notifications nor battery. Somebody whose
 * alerts have gone quiet looks in Settings -> Notifications, which carried a
 * generic line and nothing else.
 *
 * So it is a component, rendered in both. The data and the rule were already
 * shared (`battery-guidance.ts` in core); only the markup was trapped.
 *
 * **Phrased as somewhere to look, never as a promise.** The labels move between
 * OS versions, they are in English whatever the phone is set to, and a firmware
 * update can revert the setting. A confidently wrong path is worse than none,
 * because somebody follows it, does not find the screen, and concludes the app
 * is broken.
 */
export default function BatteryGuidance() {
  const [guidance, setGuidance] = useState(BATTERY_GUIDANCE_GENERIC);

  // The generic steps until the phone says otherwise, which also covers the
  // browser: `deviceMake` answers null off-device and the initial state stands.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const make = await deviceMake();
      if (!cancelled && make) setGuidance(batteryGuidance(make.manufacturer));
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="rounded-xl border border-neutral-800 px-4 py-3">
      <p className="text-xs text-neutral-300">
        On {guidance.brand}, it is usually here:
      </p>
      <ol className="mt-2 space-y-1 list-decimal list-inside">
        {guidance.steps.map((s) => (
          <li key={s} className="text-xs text-neutral-500">
            {s}
          </li>
        ))}
      </ol>
      {guidance.caveat && (
        <p className="text-xs text-amber-500 mt-2">{guidance.caveat}</p>
      )}
      <p className="text-xs text-neutral-600 mt-2">
        Menu names move between Android versions, and are in English here
        whatever your phone is set to, so these may not match exactly.
        Opening the app always brings the checks up to date.
      </p>
    </div>
  );
}

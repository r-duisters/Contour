package app.contour.local;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Asking Android to stop holding the alert check back.
 *
 * The app schedules a periodic background job to check price alerts while it
 * is shut. Android runs that job when it feels like it, and on a phone with
 * battery optimisation applied to this app — the default for everything — it
 * may defer it for hours or never run it at all. Nothing in the app can detect
 * that: the job simply does not happen, and the only symptom is a notification
 * that never arrives, which is indistinguishable from a market that did not
 * move.
 *
 * So the exemption is worth surfacing, plainly, during setup rather than in a
 * support page months later. The person can say no; the app still checks every
 * time it is opened.
 *
 * No Capacitor plugin ships this. It is about sixty lines of platform API, and
 * the alternative was a dependency for two calls.
 *
 * **This deliberately does not use the one-tap dialog.**
 * ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS shows Android's own allow/deny
 * prompt, and it needs REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, which Google Play
 * prohibits outside a short list of categories — calling apps, safety apps,
 * task automation, peripheral companions. A price-alert tracker is on none of
 * them. So this opens Settings instead: no permission, one tap further away.
 * Reading the current state needs no permission either, so the screen still
 * knows whether to offer this at all.
 *
 * **Which Settings page, and why not the obvious one.**
 * ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS sounds right and is not: it is
 * the *all apps* battery list, which on a clean phone opens on Android Auto,
 * Android System WebView, Calendar, Camera, and leaves the person scrolling
 * alphabetically for Contour. Worse, the guidance printed directly above the
 * button says "Settings -> Apps -> Contour -> Battery", so the button landed
 * somewhere other than where the instructions pointed (issue #30).
 *
 * ACTION_APPLICATION_DETAILS_SETTINGS with a `package:` URI opens Contour's own
 * App info page, which carries an "App battery usage" row on it. Same number of
 * taps as the list promised, none of the scrolling, no new permission, and it
 * matches the written steps. The battery list stays as a fallback for an OEM
 * Settings app that has removed the per-app page.
 */
@CapacitorPlugin(name = "BatteryOptimization")
public class BatteryOptimizationPlugin extends Plugin {

    /**
     * Whether the background job is already free to run.
     *
     * Below API 23 there is no doze and nothing to be exempt from, so it
     * answers true — the screen then has nothing to offer, which is right.
     */
    @PluginMethod
    public void isExempt(PluginCall call) {
        JSObject result = new JSObject();
        result.put("exempt", isIgnoringOptimizations());
        call.resolve(result);
    }

    /**
     * Which phone this is.
     *
     * Not vanity: the battery-optimisation list this plugin opens is an
     * Android API and works everywhere, but on most manufacturers' phones the
     * setting that *actually* decides whether a periodic job runs is a
     * different one, under a name Android never uses. `battery-guidance.ts`
     * maps this to somewhere to look.
     *
     * `MANUFACTURER` is whatever the vendor wrote — lowercase "samsung" on
     * one phone, "HUAWEI" on another — so the matching end lowercases it.
     */
    @PluginMethod
    public void deviceMake(PluginCall call) {
        JSObject result = new JSObject();
        result.put("manufacturer", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER);
        result.put("model", Build.MODEL == null ? "" : Build.MODEL);
        // The API level and the build number, for a problem report. A report
        // naming "Android 14" without the API level cannot answer the one
        // compatibility question this app actually has open, and a report
        // naming version 0.4.0 cannot say *which* 0.4.0 build it was.
        result.put("release", Build.VERSION.RELEASE == null ? "" : Build.VERSION.RELEASE);
        result.put("sdk", Build.VERSION.SDK_INT);
        try {
            android.content.pm.PackageInfo pkg = getContext().getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0);
            result.put("build", String.valueOf(pkg.versionCode));
        } catch (Exception e) {
            result.put("build", "");
        }
        call.resolve(result);
    }

    /**
     * Open the battery-optimisation list, then answer with what it left in
     * place.
     *
     * The result is read after the activity returns rather than trusted from
     * the intent: the screen reports no result of its own, and a person can
     * back out without changing anything — which, since they have to find this
     * app in a list first, is a likelier outcome here than it was with the
     * one-tap dialog this replaced.
     */
    @PluginMethod
    public void request(PluginCall call) {
        if (isIgnoringOptimizations()) {
            JSObject already = new JSObject();
            already.put("exempt", true);
            call.resolve(already);
            return;
        }

        // Contour's own App info page, not the all-apps battery list. See the
        // class comment: the list made the person hunt for this app among
        // every app on the phone, and contradicted the steps shown above it.
        Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(Uri.fromParts("package", getContext().getPackageName(), null));
        if (appInfo.resolveActivity(getContext().getPackageManager()) != null) {
            startActivityForResult(call, appInfo, "afterRequest");
            return;
        }
        // A Settings app without a per-app page is not one this has met, but
        // landing nowhere would be worse than landing in the list.
        startActivityForResult(
            call, new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), "afterRequest");
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void afterRequest(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        JSObject out = new JSObject();
        out.put("exempt", isIgnoringOptimizations());
        call.resolve(out);
    }

    private boolean isIgnoringOptimizations() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        PowerManager power = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (power == null) return false;
        return power.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }
}

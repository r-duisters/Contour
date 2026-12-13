/**
 * A link that opens a prefilled issue, so a report arrives with the five
 * facts a reply would otherwise have to ask for.
 *
 * ## Why a link and not a form
 *
 * A form inside the app would have to post somewhere, and the only somewhere
 * this project could offer is a server it runs — which is the one thing the
 * direction in CLAUDE.md rules out as a requirement. A link needs nothing: it
 * opens the browser, the text is visible, and the person presses submit.
 * **Nothing is sent by the app at all**, which is also what makes the privacy
 * claim below checkable rather than promised.
 *
 * ## What it carries, and what it structurally cannot
 *
 * Version, Android version, phone model, WebView version. The WebView version
 * earns its place: the one genuinely unresolved compatibility question in this
 * app is how a WebView version behaves against a given API level (see
 * `docs/internal/carried-forward.md`), and a report carrying both answers it without a
 * round trip.
 *
 * It takes no portfolio argument, and that is deliberate rather than
 * incidental. A crash report that ships a payload is ruled out here, and the
 * cheapest way to keep that true is to give this function nothing it could
 * leak: no client, no portfolio id, no valuation. A future caller cannot pass
 * a holding by accident because there is no parameter for one.
 */

export type ReportEnvironment = {
  /** `APP_VERSION`. */
  version: string;
  /** e.g. "Android 14 (API 34)". Absent in a browser. */
  platform?: string;
  /**
   * The APK's versionCode. `version` alone is "0.4.0" for every build made
   * that day, so a report carrying only it cannot say which one it was.
   */
  build?: string;
  /** `Build.MODEL`. Absent in a browser. */
  model?: string;
  /** The installed WebView's version. Absent where it cannot be read. */
  webView?: string;
};

const ISSUES = "https://github.com/r-duisters/Contour/issues/new";

export function reportProblemUrl(env: ReportEnvironment): string {
  const facts = [
    ["Contour", env.build ? `${env.version} (build ${env.build})` : env.version],
    ["Platform", env.platform],
    ["Device", env.model],
    ["WebView", env.webView],
  ].filter((pair): pair is [string, string] => Boolean(pair[1]));

  const body = [
    "<!-- What were you doing, and what happened instead? -->",
    "",
    "",
    "---",
    ...facts.map(([label, value]) => `${label}: ${value}`),
  ].join("\n");

  const params = new URLSearchParams({ labels: "report", body });
  return `${ISSUES}?${params.toString()}`;
}

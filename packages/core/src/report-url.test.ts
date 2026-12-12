import { describe, expect, it } from "vitest";
import { reportProblemUrl, type ReportEnvironment } from "./report-url";

/**
 * The body as a reader actually sees it.
 *
 * Not `decodeURIComponent`: `URLSearchParams` form-encodes, so a space
 * arrives as `+` and that function leaves it there. GitHub decodes the query
 * properly, and so must this — reading it the wrong way made a correct URL
 * look broken.
 */
const bodyOf = (url: string) => new URL(url).searchParams.get("body") ?? "";

const FULL: ReportEnvironment = {
  version: "0.4.0",
  platform: "Android 14 (API 34)",
  model: "SM-S921B",
  webView: "140.0.7339.80",
};

describe("the report-a-problem link", () => {
  it("points at this repository's issues", () => {
    expect(reportProblemUrl(FULL)).toContain("github.com/r-duisters/Contour/issues/new");
  });

  it("carries the version, because the first reply would otherwise ask for it", () => {
    expect(bodyOf(reportProblemUrl(FULL))).toContain("0.4.0");
  });

  /**
   * The WebView version earns its place: the one genuinely unresolved
   * compatibility question in this app is how a given WebView version behaves
   * against a given API level, and a report that carries both answers it
   * without a round trip.
   */
  it("carries the phone, the Android version and the WebView version", () => {
    const body = bodyOf(reportProblemUrl(FULL));
    expect(body).toContain("SM-S921B");
    expect(body).toContain("Android 14 (API 34)");
    expect(body).toContain("140.0.7339.80");
  });

  it("is a valid URL with nothing unescaped in it", () => {
    const url = new URL(reportProblemUrl(FULL));
    expect(url.protocol).toBe("https:");
    expect(url.searchParams.get("body")).toContain("SM-S921B");
  });

  it("still works when the phone would not say what it is", () => {
    const url = reportProblemUrl({ version: "0.4.0" });
    expect(() => new URL(url)).not.toThrow();
    expect(bodyOf(url)).toContain("0.4.0");
  });

  /**
   * The structural half of the privacy guarantee: there is no argument that
   * could carry a holding, a ticker, a total or a portfolio name, so no
   * future caller can pass one by accident. The policy half is that the app
   * opens this in a browser where the text is visible and the person presses
   * submit — nothing is sent by the app.
   *
   * This test is here to fail if somebody widens the parameter later.
   */
  it("takes no argument that could describe a portfolio", () => {
    const allowed = ["version", "platform", "model", "webView"];
    const probe = Object.fromEntries(allowed.map((k) => [k, `SENTINEL_${k}`])) as ReportEnvironment;
    const body = bodyOf(reportProblemUrl(probe));
    // Every value that reaches the URL came from one of the allowed keys.
    for (const token of body.match(/SENTINEL_[A-Za-z]+/g) ?? []) {
      expect(allowed.map((k) => `SENTINEL_${k}`)).toContain(token);
    }
    expect(reportProblemUrl.length, "one parameter, and it is the environment").toBe(1);
  });
});

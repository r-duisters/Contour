import { beforeEach, describe, expect, it } from "vitest";
import { invalidate } from "@/core/cache";
import { FakeNet, respondWith, respondWithHeaders } from "../testing/fake-net";
import { assetInfo } from "./asset-info";

beforeEach(() => invalidate());

/** The `meta` block Yahoo returns for UBI.PA, trimmed to what is read. */
const CHART = {
  chart: { result: [{ meta: {
    longName: "Ubisoft Entertainment SA",
    shortName: "UBISOFT ENTERTAIN",
    instrumentType: "EQUITY",
    fullExchangeName: "Paris",
    currency: "EUR",
    regularMarketDayHigh: 5.392,
    regularMarketDayLow: 5.252,
    regularMarketVolume: 328030,
    fiftyTwoWeekHigh: 10.305,
    fiftyTwoWeekLow: 3.702,
    regularMarketPrice: 5.3,
  } }] },
};

describe("an equity's background", () => {
  const net = () => FakeNet({
    "query1.finance.yahoo.com/v8/finance/chart": CHART,
    "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    // Present and answering, to prove it is not consulted rather than merely
    // unreachable.
    "api.alternative.me": { data: [{ value: "73", value_classification: "Greed" }] },
  });

  it("never carries the crypto Fear & Greed index", async () => {
    // A share was shown the mood of the coin market, because the device client
    // dropped `assetType` and every asset was read as a coin. That is a wrong
    // answer, not a thin one.
    //
    // This asserted `sentiment` was null, which was the right guard while a
    // share had no reading of its own. It has one now — its position in its
    // own 52-week range — so the guard is that the reading is *that* and never
    // the coin index, which is a stronger statement than absence was.
    const info = await assetInfo(net(), "UBI.PA", "equity");
    expect(info.sentiment?.label).toBe("52-week position");
    expect(info.sentiment?.label).not.toContain("Fear");
    expect(info.sources).not.toContain("alternative.me");
  });

  it("reads the facts the chart carries, which need no crumb", async () => {
    const info = await assetInfo(net(), "UBI.PA", "equity");
    expect(info.about).toContain("Ubisoft Entertainment SA");
    expect(info.about).toContain("Paris");
    const labels = info.stats.map((s) => s.label);
    expect(labels).toContain("52-week range");
    expect(labels).toContain("Day range");
    expect(labels).toContain("Volume");
    expect(info.stats.find((s) => s.label === "52-week range")!.value).toContain("EUR");
  });

  it("keeps the mood for a coin, which is what it describes", async () => {
    const info = await assetInfo(
      FakeNet({
        "api.coingecko.com": respondWith(404, "no"),
        "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
        "api.alternative.me": { data: [{ value: "73", value_classification: "Greed" }] },
      }),
      "BTC",
      "crypto",
    );
    expect(info.sentiment?.value).toContain("Greed");
  });

  it("survives Yahoo refusing, with the page still rendering", async () => {
    const info = await assetInfo(
      FakeNet({ "query1.finance.yahoo.com": respondWith(429, "no") }),
      "UBI.PA",
      "equity",
    );
    expect(info.symbol).toBe("UBI.PA");
    expect(info.stats).toEqual([]);
    expect(info.sentiment).toBeNull();
  });
});


/**
 * Sentiment has to be about the asset whose page you opened.
 *
 * The reading here was the whole crypto market's mood — identical on every
 * coin page, and for a while showing up on share pages too, where it was not
 * merely generic but wrong. Both halves say something about the specific
 * asset now, and neither invents a source: the coin figure was already in the
 * JSON this module parses, and the share figure is two numbers from the same
 * `meta` the stats above it read.
 */
describe("per-asset sentiment", () => {
  const coin = (votesUp: number | null | undefined) => FakeNet({
    "api.coingecko.com/api/v3/search": { coins: [{ id: "ethereum", symbol: "eth", market_cap_rank: 2 }] },
    "api.coingecko.com/api/v3/coins/ethereum": {
      description: { en: "Ethereum is a global platform." },
      categories: ["Smart Contract Platform"],
      market_cap_rank: 2,
      market_data: {},
      ...(votesUp === undefined ? {} : { sentiment_votes_up_percentage: votesUp }),
    },
    "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    "api.alternative.me": { data: [{ value: "73", value_classification: "Greed" }] },
  });

  it("reads a coin's own votes rather than the market's mood", async () => {
    const info = await assetInfo(coin(83.4), "ETH", "crypto");
    expect(info.sentiment).toEqual({
      label: "Community sentiment",
      value: "83% bullish",
      detail: "CoinGecko voters, on ETH itself",
      // 83.4% up is 0.668 of the way from neutral to unanimous.
      score: (83.4 - 50) / 50,
    });
  });

  it("falls back to the market mood when a coin has no votes, and says so", async () => {
    const info = await assetInfo(coin(undefined), "ETH", "crypto");
    expect(info.sentiment?.label).toBe("Crypto Fear & Greed");
    expect(info.sentiment?.detail).toBe("Whole-market mood, not this coin");
  });

  it("places a share in its own 52-week range", async () => {
    // 5.30 between 3.702 and 10.305 is 24% of the way up. Not a mood, and not
    // labelled as one: a share has no free per-company sentiment this build
    // can reach, and inventing one from a price would be worse than none.
    const net = FakeNet({
      "query1.finance.yahoo.com/v8/finance/chart": CHART,
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
      "api.alternative.me": { data: [{ value: "73", value_classification: "Greed" }] },
    });
    const info = await assetInfo(net, "UBI.PA", "equity");
    expect(info.sentiment?.label).toBe("52-week position");
    expect(info.sentiment?.value).toBe("24% of the way up");
    expect(info.sentiment?.score).toBeCloseTo(24.2 / 100 * 2 - 1, 1);
  });

  it("still never shows a share the coin market's mood", async () => {
    const net = FakeNet({
      // No 52-week bounds, so the range reading is unavailable too — the
      // fallback must be nothing, never the crypto index.
      "query1.finance.yahoo.com/v8/finance/chart": {
        chart: { result: [{ meta: { longName: "Ubisoft", currency: "EUR" } }] },
      },
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
      "api.alternative.me": { data: [{ value: "73", value_classification: "Greed" }] },
    });
    const info = await assetInfo(net, "UBI.PA", "equity");
    expect(info.sentiment).toBeNull();
  });
});


/**
 * A share's About was one sentence — "ASML Holding N.V., listed on
 * Amsterdam." — beside a coin's several paragraphs, because the company's own
 * description lives behind Yahoo's cookie-and-crumb handshake and this module
 * was documented as unable to perform one. That stopped being true when
 * `NetResponse.header()` arrived.
 *
 * Two things worth pinning: that the description is used when the handshake
 * works, and that its absence still leaves the one-liner rather than nothing.
 */
describe("an equity's description", () => {
  const PROFILE = {
    quoteSummary: { result: [{ assetProfile: {
      longBusinessSummary: "ASML Holding N.V. provides lithography solutions.",
    } }] },
  };

  it("uses the company's own words when the session forms", async () => {
    const net = FakeNet({
      "fc.yahoo.com": respondWithHeaders("", { "set-cookie": "A3=token; Path=/; Secure" }),
      "v1/test/getcrumb": respondWithHeaders("abc123", {}),
      "v10/finance/quoteSummary": PROFILE,
      "query1.finance.yahoo.com/v8/finance/chart": CHART,
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    });
    const info = await assetInfo(net, "ASML.AS", "equity");
    expect(info.about).toBe("ASML Holding N.V. provides lithography solutions.");
  });

  it("keeps the one-line fallback when it does not", async () => {
    // Yahoo answering without a cookie, or a runtime where `Set-Cookie` is
    // unreadable — either way the session never forms, and the About must
    // stay a sentence rather than becoming nothing.
    const net = FakeNet({
      "fc.yahoo.com": respondWithHeaders("", {}),
      "query1.finance.yahoo.com/v8/finance/chart": CHART,
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    });
    const info = await assetInfo(net, "UBI.PA", "equity");
    expect(info.about).toBe("Ubisoft Entertainment SA, listed on Paris.");
  });
});


/**
 * The full company profile, previously the web server's private richness.
 *
 * `apps/web/src/lib/equity-info.ts` fetched four quoteSummary modules — the
 * ratios, the dividend, the analyst consensus, the sector — while this module
 * fetched one, so a share on the phone was a thinner answer than the same
 * share on the desktop. Same handshake, same endpoint; the only difference was
 * which implementation a build happened to reach. These pin the union: the
 * quoteSummary figures and the chart facts together, on every build.
 */
describe("an equity's full profile", () => {
  const FULL = {
    quoteSummary: { result: [{
      assetProfile: {
        longBusinessSummary: "ASML Holding N.V. provides lithography solutions.",
        sector: "Technology",
        industry: "Semiconductor Equipment & Materials",
        country: "Netherlands",
      },
      summaryDetail: {
        marketCap: { raw: 250_000_000_000, fmt: "250B" },
        trailingPE: { fmt: "30.12" },
        forwardPE: { fmt: "28.40" },
        dividendYield: { fmt: "1.02%" },
        fiftyTwoWeekLow: { fmt: "520.00" },
        fiftyTwoWeekHigh: { fmt: "1,020.00" },
      },
      defaultKeyStatistics: { beta: { fmt: "1.24" } },
      financialData: {
        recommendationKey: "buy",
        targetMeanPrice: { fmt: "900.50" },
        numberOfAnalystOpinions: { raw: 32 },
        profitMargins: { fmt: "28.50%" },
        revenueGrowth: { fmt: "12.30%" },
      },
    }] },
  };

  const sessionNet = (profile: unknown) => FakeNet({
    "fc.yahoo.com": respondWithHeaders("", { "set-cookie": "A3=token; Path=/; Secure" }),
    "v1/test/getcrumb": respondWithHeaders("abc123", {}),
    "v10/finance/quoteSummary": profile,
    "query1.finance.yahoo.com/v8/finance/chart": CHART,
    "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
  });

  it("reads the ratios, the sector and the analyst view when the session forms", async () => {
    const info = await assetInfo(sessionNet(FULL), "ASML.AS", "equity");

    const labels = info.stats.map((s) => s.label);
    for (const label of [
      "Market cap", "P/E (trailing)", "Forward P/E", "Dividend yield", "Beta",
      "Profit margin", "Revenue growth",
      "Exchange", "52-week range", "Day range", "Volume",
    ]) expect(labels).toContain(label);

    expect(info.tags).toEqual(["Technology", "Semiconductor Equipment & Materials", "Netherlands"]);
    expect(info.sentiment).toEqual({
      label: "Analyst consensus",
      value: "buy",
      detail: "mean target 900.50 · 32 analysts",
      score: 0.5,
    });
  });

  it("keeps one 52-week range, the chart's, which carries the currency", async () => {
    // summaryDetail offers the same range; two rows saying almost the same
    // thing is how a stat list stops being read.
    const info = await assetInfo(sessionNet(FULL), "ASML.AS", "equity");
    const ranges = info.stats.filter((s) => s.label === "52-week range");
    expect(ranges).toHaveLength(1);
    expect(ranges[0]!.value).toContain("EUR");
  });

  it("seeds the cookie before asking for the crumb", async () => {
    // The order is the handshake: a crumb requested without the cookie is
    // refused, and the session silently never forms.
    const net = sessionNet(FULL);
    await assetInfo(net, "ASML.AS", "equity");
    const seed = net.calls.findIndex((c) => c.url.includes("fc.yahoo.com"));
    const crumb = net.calls.findIndex((c) => c.url.includes("getcrumb"));
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(crumb).toBeGreaterThan(seed);
  });

  it("sends back a clean cookie, not the comma out of its own expiry date", async () => {
    // Yahoo's real cookie, verbatim in shape: the `Expires` comma is the one
    // this used to split on, sending `A3=…; 9 Sep 2027 09:13:12 GMT` as the
    // Cookie header. Yahoo tolerated the junk segment, which is the only
    // reason the page worked.
    const net = FakeNet({
      "fc.yahoo.com": respondWithHeaders("", {
        "set-cookie":
          "A3=d=AQABxyz&S=AQAAA; Expires=Thu, 9 Sep 2027 09:13:12 GMT; " +
          "Max-Age=31557600; Domain=.yahoo.com; Path=/; SameSite=None; Secure; HttpOnly",
      }),
      "v1/test/getcrumb": respondWithHeaders("abc123", {}),
      "v10/finance/quoteSummary": FULL,
      "query1.finance.yahoo.com/v8/finance/chart": CHART,
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    });
    await assetInfo(net, "ASML.AS", "equity");

    const crumbCall = net.calls.find((c) => c.url.includes("getcrumb"))!;
    const sent = new Headers(crumbCall.init?.headers).get("cookie");
    expect(sent).toBe("A3=d=AQABxyz&S=AQAAA");
  });

  it("asks the way a browser asks, which is what Yahoo answers", async () => {
    // The server implementation this replaced sent Referer, Origin,
    // Accept-Language and the sec-fetch pair on both handshake calls, and it
    // demonstrably worked. Yahoo's crumb endpoints are picky about them and
    // the failure is silent — no session, cached for an hour, every share on
    // the one-line fallback with nothing anywhere saying why.
    const net = sessionNet(FULL);
    await assetInfo(net, "ASML.AS", "equity");
    for (const part of ["getcrumb", "quoteSummary"]) {
      const sent = new Headers(net.calls.find((c) => c.url.includes(part))!.init?.headers);
      expect(sent.get("referer")).toBe("https://finance.yahoo.com/");
      expect(sent.get("origin")).toBe("https://finance.yahoo.com");
    }
  });

  it("rejects an error page posing as a crumb", async () => {
    // A crumb is a short token. When Yahoo answers the crumb request with an
    // HTML error page, treating it as a session is how a confusing 401 happens
    // one request later — the guard is that the page falls back instead.
    const net = FakeNet({
      "fc.yahoo.com": respondWithHeaders("", { "set-cookie": "A3=token; Path=/" }),
      "v1/test/getcrumb": respondWithHeaders("<html><body>Too many requests</body></html>", {}),
      "query1.finance.yahoo.com/v8/finance/chart": CHART,
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    });
    const info = await assetInfo(net, "UBI.PA", "equity");
    expect(info.about).toBe("Ubisoft Entertainment SA, listed on Paris.");
    expect(net.calls.some((c) => c.url.includes("quoteSummary"))).toBe(false);
  });

  it("keeps the profile when the chart endpoint is the thing that fails", async () => {
    // The two are different endpoints and fail independently: `v8/chart` is
    // the rate-limited one. Fetching them in sequence meant a 429 there threw
    // before quoteSummary was ever asked, so a page that could have shown the
    // company, its ratios and the analyst view showed nothing at all — a
    // regression the web build did not have, since the module this replaced
    // fetched its profile without consulting a chart.
    const net = FakeNet({
      "fc.yahoo.com": respondWithHeaders("", { "set-cookie": "A3=token; Path=/" }),
      "v1/test/getcrumb": respondWithHeaders("abc123", {}),
      "v10/finance/quoteSummary": FULL,
      "query1.finance.yahoo.com/v8/finance/chart": respondWith(429, "rate limited"),
      "feeds.finance.yahoo.com": respondWith(200, "<rss></rss>"),
    });
    const info = await assetInfo(net, "ASML.AS", "equity");
    expect(info.about).toContain("ASML Holding N.V.");
    expect(info.stats.map((s) => s.label)).toContain("Market cap");
    expect(info.sentiment?.label).toBe("Analyst consensus");
  });

  it("falls back to the range position when the analysts are silent", async () => {
    const profileOnly = {
      quoteSummary: { result: [{ assetProfile: {
        longBusinessSummary: "ASML Holding N.V. provides lithography solutions.",
      } }] },
    };
    const info = await assetInfo(sessionNet(profileOnly), "ASML.AS", "equity");
    expect(info.about).toBe("ASML Holding N.V. provides lithography solutions.");
    expect(info.sentiment?.label).toBe("52-week position");
  });
});

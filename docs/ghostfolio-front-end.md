# Contour as a front end to Ghostfolio

Explored 13 December 2026, after the CSV round trip landed. Not built, not
decided. This is the feasibility argument and a recommended first slice.

## The question

Ghostfolio is a self-hosted portfolio tracker with no native mobile app — their
own self-hosting FAQ says so and suggests adding the web app to the home
screen. Contour is a native Android portfolio tracker with its own screens.
Could Contour point at somebody's Ghostfolio instance instead of its own
database?

## The answer

**Yes, and the seam is `Store`, not `DataClient`.** That distinction is the
whole finding, because it changes the size of the work by more than half.

## Why the obvious framing is the wrong one

The instinct is a `GhostfolioClient implements DataClient`, slotted in beside
`HttpClient` and `LocalClient`. It would work, and it is too much:

- `DataClient` has **33 methods**, 28 of them required.
- Ghostfolio's portfolio controller exposes **8 routes** (`details`,
  `dividends`, `holding/:dataSource/:symbol`, `holdings`, `investments`,
  `performance`, `report`, and a tags PUT), plus activities, accounts and auth
  elsewhere.
- Whole areas have no counterpart at all. `getMarkets` and `getIndex` (the
  movers board, the exchange pages) do not exist in Ghostfolio. `getAssetInfo`
  — market cap, ATH, the background panel — does not exist. `getInsights` looks
  like it maps onto `/portfolio/report`, and does not: that is Ghostfolio's
  X-ray, a different analysis answering a different question.

A `GhostfolioClient` would therefore spend most of its surface either
reimplementing things Contour already does or failing `client-contract.ts`.

## The right seam

`LocalClient` is built over the services, and the services take a `Store` and a
`Net`. **`Store` is "everything persisted" and has roughly 13 methods that
matter here** — `portfolios.list/get/create/rename/remove` and
`transactions.add/addMany/get/update/remove/removeMany/countByPortfolio`.

Write `GhostfolioStore implements Store`, reading activities from Ghostfolio's
API instead of SQLite, and:

- **Every screen works unchanged.** Not ported — unchanged.
- **Every derived figure works unchanged**, because the maths is pure and
  operates on transactions: `insights.ts` (7 functions), `performance.ts` (5),
  `portfolio.ts` (5), `attribution.ts` (3). Give those the ledger and they
  produce holdings, valuation, benchmarks, contributors and concentration
  without asking Ghostfolio for any of it.
- **Markets, asset info and price history keep coming from the public sources
  through `Net`**, exactly as they do on the device today. Ghostfolio has no
  equivalent and none is wanted.
- **Alerts and settings stay local.** They are rows on the same port and there
  is no reason to push them into somebody else's database.
- **There is already a contract to pass**: `store-contract.ts`, 41 cases, run
  today against `MemoryStore`, `SqliteStore` and `PrismaStore`. A
  `GhostfolioStore` would be the fourth implementation, and the suite is the
  specification.

That is the same trick Phase 2 was built for, used for something it was not
designed for, which is the sign the seam was cut in the right place.

## The four hard parts

**1. The model is lossy in Contour's direction.** A Contour `Transaction`
carries `nativeCurrency`/`nativePrice`, `sourceSymbol` and an `assetType` that
includes `cash`. Ghostfolio's activity model has no notion of a transfer, and
its dividend row names the security rather than the cash. This is the same
lossiness `ghostfolioCsv()` already documents, now applied to every read and
write rather than to an export. Reading is fine; writing is where meaning gets
dropped.

**2. One portfolio, several accounts.** Ghostfolio has a single portfolio
containing Accounts. Contour has N portfolios. Mapping accounts onto portfolios
is plausible and is a semantic change, not a rename, and it has to be decided
before any write path exists.

**3. A credential on the device.** Bearer token or API key, stored in settings.
Contour currently holds no secret for anything. That is a new category of thing
to keep safe, and a new thing to leak.

**4. It requires a server.** `CLAUDE.md` is explicit: local first, a server
only ever optional. A Ghostfolio mode is not a violation of that — it is the
user's own server, and the rule is "a server may be added; it may never be
required" — but it only stays true if this is a **mode**, never the default,
and the local build remains complete with it switched off.

## What Ghostfolio adds, which is the question that decides this

Checked against their own README's feature list, and the answer is awkward for
the idea: **almost nothing Contour lacks.**

| Ghostfolio claims | Contour |
|---|---|
| Create, update and delete transactions | has it |
| Multi account management | multi-portfolio; theirs carries broker metadata, partial gap |
| ROAI including dividends, Today to Max | has `timeWeightedSeries` **and** `moneyWeightedReturn` (XIRR) |
| Various charts | both |
| Static analysis to identify portfolio risks | **genuine gap** |
| Import and export transactions | both; Contour reads seven formats |
| MCP server for AI clients (experimental) | **genuine gap**, niche |
| Dark Mode | both |
| Zen Mode | privacy mode |
| PWA with a mobile-first design | PWA **and** a native signed APK |

Two real gaps: the X-ray rules engine, and an MCP server. Beyond those, a
per-account cash model, a provider abstraction with more price sources, and
multi-user, which is irrelevant to one person on their own machine. Against
that, Contour has the markets board, the asset background panel, on-device
alerts, webhooks, the strategy tooling, a biometric lock, and operation with no
server at all.

**So the framing inverts.** Contour is not a front end to something better; on
capability it is ahead nearly everywhere, and pointing it at a Ghostfolio
instance means giving up the offline property to gain a rules engine that could
be written here in a week. What Ghostfolio has that this project does not is
**distribution**: users, a community, and the trust of both.

That does not kill the read-only slice, but it changes what it is for. It is a
distribution play and never a capability one, and it only pays if their users
come across and stay. The cheap version of it already shipped: the two-way CSV
lets a Ghostfolio user try Contour in minutes with no credential, no server, and
no code of this project's pointed at their database. If that pulls nobody over,
`GhostfolioStore` would not have either, and the right reading of this document
is then to build the X-ray here instead.

## Recommended first slice, if the demand appears: read-only

Ship a **connect-to-Ghostfolio mode that only reads.** Pull the activities,
hand them to the existing services, draw the existing screens. No writes, no
account mapping question, no lossy round trip, no risk of damaging somebody's
real ledger from a phone.

It is worth doing in that order because:

- It is the part Ghostfolio users actually lack. They have a web app that works
  for entering data and no good way to *look* at it on a phone.
- It avoids every one of the four hard parts except the credential.
- It is small: a `Store` whose write methods throw `RequestFailedError` and
  whose read methods call two endpoints.
- It proves the demand before anything irreversible is built. If nobody
  connects it, the write path was never worth designing.

## What is verified and what is not

**Verified in this repository:** the `DataClient` surface (33 methods),
the `Store` surface, the 41-case store contract and its three current
implementations, and the pure-function counts above.

**Verified against Ghostfolio's source:** the eight routes in
`apps/api/src/app/portfolio/portfolio.controller.ts`.

**Not verified, and load-bearing if this proceeds:** the exact shape of the
activities (order) endpoints, how API-key authentication is issued and scoped,
and whether a read-only key exists. Read those from the source before writing a
line of `GhostfolioStore`; the third-party clients' endpoint lists found during
this exploration are hearsay and at least one of them is a personal project
tracking an older API.

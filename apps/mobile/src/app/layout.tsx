import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import BiometricLock from "@/components/BiometricLock";
import DeviceAlerts from "./device-alerts";
import NotificationTaps from "./notification-taps";
import FirstRun from "./first-run";
import Nav from "./nav";
import Providers from "./providers";
import "./globals.css";

/**
 * The device build's root layout.
 *
 * Deliberately thinner than `apps/web`'s. `PwaSetup` installs a service worker
 * for a browser that is already an installed app here; `BackgroundAlerts`
 * polls a server-only route; and `Providers` mounts `HttpClient`, which is the
 * one thing this build must not use. Each returns in a later task with a
 * device-shaped counterpart or not at all.
 */
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Contour",
  description: "Portfolio tracking, on the device.",
  icons: { icon: "/icons/favicon-64.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
  /**
   * The viewport is the screen, not the part of it with no bar over it.
   *
   * Without this the page's initial containing block is the *safe area*: on an
   * S24 the WebView reported `innerHeight` 697 against a 780px screen, and
   * `env(safe-area-inset-*)` read zero at the same time — not a contradiction,
   * but the same fact twice. The bars had already been taken off the viewport,
   * so there was nothing left for CSS to report, and no way to recover the
   * split from inside the page (`screenY` and `visualViewport.offsetTop` are
   * both 0 in a WebView).
   *
   * The consequence was visible: the lock rests at
   * `calc(50vh - LOCK_DISC_PX/2)` to meet the mark where Android's splash
   * leaves it, and half of 697 is not half of 780, so the mark stepped on
   * every launch. With `cover`, `50vh` is the screen's centre by construction
   * — on every phone, in every navigation mode, in both orientations — and
   * `env()` starts reporting the bars, which is what the `<body>` padding
   * below needs in order to mean anything.
   *
   * `apps/web` deliberately does not set this. A browser manages its own
   * chrome, and opting its pages into the display cutout would put content
   * under a notch for nothing.
   */
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/*
        The whole app's clearance from the system bars, in one place.

        This build draws edge to edge, so the viewport is the entire screen and
        the status bar and navigation bar sit *over* the page rather than beside
        it. Padding the body is what keeps content out from under them.

        Here rather than on each screen for two reasons. It covers the two
        full-screen states `providers.tsx` renders *instead of* a screen — the
        database-failed message and the opening mark — which a per-screen fix
        would have missed. And it deliberately does not move `position: fixed`
        overlays, which are positioned against the viewport: `BiometricLock`,
        `TradingBackdrop` and `TabBar` are meant to span the whole screen, and
        `TabBar` and `Sheet` already pad their own bottom inset.

        All four sides, not just the two that a portrait phone has. Rotated to
        landscape the navigation bar moves to a side, and the legacy inset path
        used to pad the WebView's parent on every side — so dropping left and
        right here put the right-hand column of every table (Markets' figures,
        the asset page's buttons) under the navigation bar, where a tap never
        reaches the app at all.

        Tailwind sets `box-sizing: border-box`, so the padding is inside
        `min-h-full` and the body does not overflow by the insets. The shells'
        own `min-h` subtracts *both* of them, because a shell that is a whole
        screen tall sitting between these two paddings is taller than the
        screen by their sum — see `packages/ui/src/safe-area.test.ts`, which
        has the measured numbers and is also what stops either half being
        removed on its own.
      */}
      <body className="min-h-full flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        {/*
          The only lock this build has. There is no password, no passkey, no
          SESSION_SECRET, no /login and no /setup — the server did that, and
          there is no server. Falling back to the device PIN is the plugin's
          own behaviour and is the right one: a lock this app cannot itself
          reset is the point.

          Outermost — outside Providers — on purpose. The lock needs no data,
          and its two-second entrance used to start only after SQLite had
          opened, so the launch paid for both in sequence. Mounted here, the
          database opens *behind* the entrance and is ready by the time the
          prompt is: the animation absorbs the wait instead of following it.
          It also makes the lock's first frame the WebView's first frame,
          which is what the system splash hands over to — see the "checking"
          note in BiometricLock.

          No TopNav either: it is `hidden md:block`, and there is no desktop
          here. The tab bar carries its own list, because half of what the
          web app puts behind More is server-only.
        */}
        <BiometricLock>
          {/* Outside Providers: routing a notification tap needs no data, and
              a cold start's tap should be waiting at the router the moment
              hydration finishes, not after the database opens. */}
          <NotificationTaps />
          <Providers>
            {/* An empty device gets the setup flow instead of an empty
                portfolio — and instead of the tab bar, so the wizard has the
                screen to itself. */}
            {/* Checks the rules on every foreground and posts them itself. */}
            <DeviceAlerts />
            <FirstRun>
              <div className="pb-20">{children}</div>
              <Nav />
            </FirstRun>
          </Providers>
        </BiometricLock>
      </body>
    </html>
  );
}

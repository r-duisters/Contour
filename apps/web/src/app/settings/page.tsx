"use client";

/**
 * Three of this screen's twelve requests go through `DataClient`: reading the
 * settings row, saving it, and firing the test signal. Everything else here —
 * `/api/logout`, `/api/push/*`, `/api/settings/password`, `/api/webauthn/*` —
 * stays on raw `fetch` on purpose, and the file is not half-converted.
 *
 * Those nine are session auth, passkeys and Web Push: browser-and-server
 * mechanisms that a device build has no counterpart for. Putting them behind
 * the client would widen the interface with methods `LocalClient` could only
 * ever implement by throwing, which is a worse answer than leaving them where
 * the reader can see they are server-shaped.
 *
 * The test signal is the borderline case, and it is the reason
 * `sendTestNotification` is the interface's one *optional* member: it is worth
 * having behind the client where a server is there to run it, and it is
 * structurally impossible where one is not. So this screen feature-detects it
 * and simply does not draw the button on an implementation that lacks it,
 * rather than drawing one that fails when pressed.
 */

import { useEffect, useState } from "react";
import {
  BellOff, BellRing, Fingerprint, KeyRound, LogOut, Save, Send, Settings as SettingsIcon, Trash2, Download } from "lucide-react";
import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { useDataClient } from "@/data/client/context";
import Button from "@/components/Button";
import { field } from "@/components/field";
import EmptyState from "@/components/EmptyState";
import PageLabel from "@/components/PageLabel";
import { asDisplayCurrency, type DisplayCurrency } from "@/lib/currencies";
import DisplaySettings from "@/components/DisplaySettings";
import AboutSection from "@/components/AboutSection";
import SubHeading from "@/components/SubHeading";
import PrivacySettings from "@/components/PrivacySettings";
import PriceSourceSettings from "@/components/PriceSourceSettings";

export default function SettingsPage() {
  const client = useDataClient();
  const [haUrl, setHaUrl] = useState("");
  const [haWebhookId, setHaWebhookId] = useState("");
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>("USD");
  const [equityProvider, setEquityProvider] = useState("yahoo");
  const [equityApiKey, setEquityApiKey] = useState("");
  const [privateCoinPrices, setPrivateCoinPrices] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pushState, setPushState] = useState<"unsupported" | "off" | "on" | "busy">("busy");
  const [passkeys, setPasskeys] = useState<{ id: string; label: string | null; createdAt: string }[]>([]);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [passkeyMsg, setPasskeyMsg] = useState<string | null>(null);

  async function loadPasskeys() {
    const d = await fetch("/api/webauthn/credentials").then((r) => r.json()).catch(() => null);
    if (d) setPasskeys(d.credentials);
  }

  async function addPasskey() {
    setPasskeyMsg(null);
    try {
      const options = await fetch("/api/webauthn/register/options", { method: "POST" }).then((r) => r.json());
      const attestation = await startRegistration({ optionsJSON: options });
      const label = window.prompt("Name this passkey (e.g. \u201ciPhone\u201d):") ?? undefined;
      const res = await fetch("/api/webauthn/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: attestation, label }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "verification failed");
      setPasskeyMsg("Passkey added.");
      await loadPasskeys();
    } catch (e) {
      if ((e as Error).name !== "NotAllowedError") setPasskeyMsg(`Passkey: ${(e as Error).message}`);
    }
  }

  async function removePasskey(id: string) {
    const label = passkeys.find((k) => k.id === id)?.label ?? "this passkey";
    if (!window.confirm(`Remove ${label}? It will no longer unlock the app.`)) return;
    await fetch("/api/webauthn/credentials", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadPasskeys();
  }

  useEffect(() => {
    // `null` is a virgin install, not a failure: the fields stay on their
    // first-run defaults rather than showing a saved row that isn't there.
    client.getSettings()
      .then((s) => {
        if (!s) return;
        setHaUrl(s.haUrl ?? "");
        setHaWebhookId(s.haWebhookId ?? "");
        setDisplayCurrency(asDisplayCurrency(s.displayCurrency));
        setEquityProvider(s.equityProvider ?? "yahoo");
        setEquityApiKey(s.equityApiKey ?? "");
        setPrivateCoinPrices(s.privateCoinPrices ?? false);
      })
      // Unreachable server leaves the defaults standing, as before — the bare
      // fetch had no handler at all, so it did the same thing by rejecting.
      .catch(() => {});
  }, [client]);

  useEffect(() => {
    setPasskeySupported(browserSupportsWebAuthn() && window.isSecureContext);
    loadPasskeys();
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setPushState("unsupported"); return; }
      const reg = await navigator.serviceWorker.ready;
      setPushState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })();
  }, []);

  function urlBase64ToUint8Array(base64: string): Uint8Array {
    const padding = "=".repeat((4 - (base64.length % 4)) % 4);
    const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = window.atob(b64);
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  }

  async function enablePush() {
    setPushState("busy"); setMsg(null);
    try {
      const { publicKey } = await fetch("/api/push/vapid").then((r) => r.json());
      if (!publicKey) throw new Error("VAPID keys not configured on the server");
      if ((await Notification.requestPermission()) !== "granted") throw new Error("permission denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
      const json = sub.toJSON();
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: json.keys!.p256dh, auth: json.keys!.auth } }),
      });
      setPushState("on");
    } catch (e) {
      setMsg(`Push: ${(e as Error).message}`);
      setPushState("off");
    }
  }

  async function disablePush() {
    setPushState("busy");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setPushState("off");
    } catch (e) {
      setMsg(`Push: ${(e as Error).message}`);
      setPushState("on");
    }
  }

  async function save() {
    setMsg(null);
    try {
      await client.saveSettings({
        haUrl: haUrl || null,
        haWebhookId: haWebhookId || null,
        displayCurrency,
        equityProvider,
        equityApiKey: equityApiKey || null,
        privateCoinPrices,
      });
      setMsg("Saved.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  // Optional on `DataClient`, and absent on an implementation with no server
  // behind it — see the rule in `data-client.ts`. Reading it once keeps the
  // button and the handler agreeing about whether the capability is there.
  const sendTest = client.sendTestNotification?.bind(client);

  async function test() {
    if (!sendTest) return;
    setMsg(null);
    try {
      await sendTest();
      setMsg("Test signal sent. Check whatever is on the other end.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  async function changePassword() {
    setPwMsg(null);
    const r = await fetch("/api/settings/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current: curPw, next: newPw }),
    });
    setPwMsg(r.ok ? "Password changed." : `Error: ${(await r.json()).error ?? r.status}`);
    if (r.ok) { setCurPw(""); setNewPw(""); }
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <main className="min-h-screen md:min-h-[calc(100vh-3.5rem)] px-4 py-5 md:p-8 max-w-xl mx-auto">
      <div className="flex items-center gap-2 mb-4 md:mb-6">
        <PageLabel icon={SettingsIcon}>Settings</PageLabel>
      </div>
      <section className="space-y-4 mb-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Display</h2>
        {/*
          Shared with the device build's settings screen, which offers these
          three fields and nothing else. The rest of this page is server
          mechanism an APK has no access to; this section is the part that is
          simply a stored preference, so it lives in packages/ui and is
          rendered from both rather than copied into each.
        */}
        <DisplaySettings
          value={{ displayCurrency }}
          onChange={(v) => setDisplayCurrency(v.displayCurrency)}
        />
      </section>

      {/* Where the numbers come from, which is not how they are shown. */}
      <section className="space-y-4 mb-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
          Price sources
          <span className="ml-2 font-normal normal-case tracking-normal text-neutral-500">
            who is asked
          </span>
        </h2>
        <PriceSourceSettings
          value={{ equityProvider, equityApiKey }}
          onChange={(v) => {
            setEquityProvider(v.equityProvider);
            setEquityApiKey(v.equityApiKey);
          }}
        />
      </section>

      {/*
        Privacy, shared with the device build for the same reason Display is:
        the question is identical on both and a second copy would drift.
        `BackupToggle` inside it draws nothing here — a browser has no Android
        backup to opt into — so this section shows one switch on the web and
        two on a phone, which is the honest difference rather than a hidden one.
      */}
      <section className="space-y-4 mb-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
          Privacy
          <span className="ml-2 font-normal normal-case tracking-normal text-neutral-500">
            what leaves this machine
          </span>
        </h2>
        <PrivacySettings
          privateCoinPrices={privateCoinPrices}
          onPrivateCoinPrices={setPrivateCoinPrices}
          portfolioId={null}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
          Notifications
          <span className="ml-2 font-normal normal-case tracking-normal text-neutral-500">
            where alerts reach you
          </span>
        </h2>
        <SubHeading>Webhook</SubHeading>
        <p className="text-xs text-neutral-500 max-w-prose">
          Every alert is POSTed to this address as JSON — the symbol, the signal,
          the price and the time. Point it at a trading bot, an automation flow,
          a chat relay or a script of your own; anything that accepts a JSON
          request will do.
        </p>
        <label className="block text-sm">
          <span className="text-neutral-400">Webhook URL</span>
          <input className={`mt-1 w-full ${field()}`}
                 placeholder="https://bot.example.com/hooks/contour"
                 value={haUrl} onChange={(e) => setHaUrl(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="text-neutral-400">Home Assistant webhook ID</span>
          <input className={`mt-1 w-full ${field()}`}
                 placeholder="optional"
                 value={haWebhookId} onChange={(e) => setHaWebhookId(e.target.value)} />
          {/*
            Only Home Assistant needs this. Its webhooks live at a fixed path,
            so giving an id here appends `/api/webhook/<id>` to the URL above
            and the field can hold the bare HA address. Left empty, the URL is
            posted to exactly as typed — which is what everything else expects.
          */}
          <span className="text-xs text-neutral-500">
            Only for Home Assistant, whose webhooks sit at a fixed path. Leave it
            empty and the URL above is used exactly as typed.
          </span>
        </label>
        <div className="flex gap-2">
          <Button onClick={save}><Save size={14} aria-hidden />Save</Button>
          {sendTest && (
            <Button variant="secondary" onClick={test}><Send size={14} aria-hidden />Send test</Button>
          )}
        </div>
        {msg && <p className="text-sm text-neutral-400">{msg}</p>}
        <div className="pt-2" />
        <SubHeading>This device</SubHeading>
        {pushState === "unsupported" && (
          <p className="text-sm text-neutral-500">
            Web Push not supported here. On iPhone, install the app to the Home Screen first (Share → Add to Home Screen).
          </p>
        )}
        {pushState !== "unsupported" && (
          <Button
            disabled={pushState === "busy"}
            onClick={pushState === "on" ? disablePush : enablePush}
          >
            {pushState === "on" ? <BellOff size={14} aria-hidden /> : <BellRing size={14} aria-hidden />}
            {pushState === "on" ? "Disable notifications" : "Enable notifications"}
          </Button>
        )}
        <p className="text-xs text-neutral-500">“Send test” above exercises the webhook and this device’s notifications together.</p>
      </section>

      <section className="space-y-4 mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
          Security
          <span className="ml-2 font-normal normal-case tracking-normal text-neutral-500">
            who may open this
          </span>
        </h2>
        <SubHeading>
          Passkeys (fingerprint / device PIN)
        </SubHeading>
        {!passkeySupported && (
          <p className="text-sm text-neutral-500">
            Passkeys need a secure context — available on localhost or once the app runs behind HTTPS.
          </p>
        )}
        {passkeySupported && (
          <Button onClick={addPasskey}>
            <Fingerprint size={14} aria-hidden />Add passkey
          </Button>
        )}
        <ul className="divide-y divide-neutral-800">
          {passkeys.map((k) => (
            <li key={k.id} className="py-2 flex items-center gap-3 text-sm">
              <Fingerprint size={14} aria-hidden className="text-neutral-500" />
              <span>{k.label ?? "Unnamed passkey"}</span>
              <span className="text-xs text-neutral-500">added {new Date(k.createdAt).toLocaleDateString()}</span>
              <span className="flex-1" />
              <button onClick={() => removePasskey(k.id)}
                      className="text-xs underline text-red-500 inline-flex items-center gap-1">
                <Trash2 size={12} aria-hidden />Remove passkey…
              </button>
            </li>
          ))}
          {passkeys.length === 0 && (
            <EmptyState as="li" className="py-2">No passkeys yet — add one above to unlock with a fingerprint.</EmptyState>
          )}
        </ul>
        {passkeyMsg && <p className="text-sm text-neutral-400">{passkeyMsg}</p>}
        <SubHeading className="pt-4">
          Password
        </SubHeading>
        <label className="block text-sm">
          <span className="text-neutral-400">Current password</span>
          <input type="password" className={`mt-1 w-full ${field()}`}
                 value={curPw} onChange={(e) => setCurPw(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="text-neutral-400">New password (min 8 chars)</span>
          <input type="password" className={`mt-1 w-full ${field()}`}
                 value={newPw} onChange={(e) => setNewPw(e.target.value)} />
        </label>
        <div className="flex gap-2">
          <Button onClick={changePassword}><KeyRound size={14} aria-hidden />Change password</Button>
          <Button variant="secondary" onClick={logout}><LogOut size={14} aria-hidden />Log out</Button>
        </div>
        {pwMsg && <p className="text-sm text-neutral-400">{pwMsg}</p>}
      </section>

      <section className="mt-10">
        <AboutSection
          extra={
            /*
              The build, which is about the app rather than about a portfolio —
              it sat on the portfolio-data screen because that page inherited
              whatever the More menu could not hold.
            */
            <div className="mb-4">
              <a
                href="/api/app/download"
                className="inline-flex items-center gap-2 text-sm text-blue-500"
              >
                <Download size={16} aria-hidden />
                Download the Android build
              </a>
              <p className="text-xs text-neutral-500 mt-1 max-w-prose">
                Only needed when the shell itself changes — icons, permissions, the lock
                screen. Everything else updates the moment this server does.
              </p>
              {/*
                This link served a debug-signed build until 2026-09-18, and
                Android refuses to install a properly signed APK over one of
                those — it reports only "app not installed", which reads as a
                broken download rather than as the signing-key collision it is
                (issue #21, and H2 in docs/security-review-2026-08-30.md).
                Uninstalling takes the device database with it, so the export
                has to come first. Said here because the phone cannot say it:
                by the time Android refuses, this page is not on screen.
              */}
              <p className="text-xs text-neutral-500 mt-1 max-w-prose">
                Installed before September 2026? Export your portfolio first, then
                uninstall the old app before installing this one — Android will not
                replace it in place, and uninstalling erases what is on the phone.
              </p>
            </div>
          }
        />
      </section>
    </main>
  );
}

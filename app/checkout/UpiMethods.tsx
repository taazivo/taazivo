"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { appLink, apps, type UpiApp } from "@/lib/prepaid";
import { money } from "@/lib/storefrontCatalog";

import { CheckoutProgress } from "./CheckoutProgress";
import { ConfirmPaymentForm } from "./pay/[id]/ConfirmPaymentForm";

type Props = {
  uri: string;
  qr: string;
  id: string;
  name: string;
  paise: number;
  summary?: ReactNode;
  sessionId?: string;
  deadline?: string;
  deadlineLabel?: string;
  instructions?: string;
  correction?: boolean;
  channel?: UpiApp | "qr" | null;
};
type Screen = "choose" | "scan" | "return" | "verify";
export function UpiMethods({
  uri,
  qr,
  id,
  name,
  paise,
  summary,
  sessionId,
  deadline,
  deadlineLabel,
  instructions,
  correction,
  channel,
}: Props) {
  const router = useRouter();
  const key = "upi:" + sessionId;
  const [screen, setScreen] = useState<Screen>(
    correction ? "verify" : "choose",
  );
  const [app, setApp] = useState<UpiApp>(
    channel && channel !== "qr" ? channel : "gpay",
  );
  const [scan, setScan] = useState(channel === "qr" || (!channel && !uri));
  const [expired, setExpired] = useState(false);
  const amount = "₹" + money(paise / 100);
  useEffect(() => {
    if (!sessionId || correction) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || "null");
      if (
        saved &&
        ["choose", "scan", "return", "verify"].includes(saved.screen) &&
        Object.hasOwn(apps, saved.app)
      ) {
        setScreen(saved.screen);
        setApp(saved.app);
        setScan(Boolean(saved.scan));
      }
    } catch {
      /* Storage can be disabled. */
    }
  }, [key, sessionId, correction]);
  useEffect(() => {
    if (!deadline || correction) return;
    function check() {
      if (Date.now() >= Date.parse(deadline!)) {
        setExpired(true);
        router.refresh();
      }
    }
    const timer = setTimeout(
      check,
      Math.max(0, Date.parse(deadline) - Date.now() + 500),
    );
    window.addEventListener("pageshow", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
    };
  }, [deadline, router, correction]);
  function go(next: Screen, viaQr = scan, choice = app) {
    setScreen(next);
    setScan(viaQr);
    setApp(choice);
    if (sessionId)
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({ screen: next, scan: viaQr, app: choice }),
        );
      } catch {}
    if (next !== screen) window.scrollTo(0, 0);
  }
  function launch() {
    if (deadline && Date.now() >= Date.parse(deadline)) {
      setExpired(true);
      router.refresh();
      return;
    }
    const target = appLink(uri, app, navigator.userAgent);
    go("return", false);
    if (target)
      try {
        window.location.assign(target);
      } catch {
        /* App not installed. Keep fallback visible. */
      }
  }
  const heading = {
    choose: "Make a payment",
    scan: "Scan & pay",
    return: "Check your payment",
    verify: "Verify payment",
  }[screen];
  const paid = sessionId && (
    <button className="pay-primary" onClick={() => go("verify")}>
      I have paid
    </button>
  );
  return (
    <div
      className={
        "pay-flow " + (screen === "choose" && summary ? "" : "pay-single")
      }
    >
      {sessionId && (
        <>
          <h1>{heading}</h1>
          <CheckoutProgress step={2} />
        </>
      )}
      {expired ? (
        <p role="alert">Payment window closed. Contact support if debited.</p>
      ) : screen === "choose" ? (
        <div className={summary ? "pay-grid" : ""}>
          {summary}
          <div className="pay-stack">
            <h2>Choose payment method</h2>
            {uri && (
              <div className="pay-card pay-option" data-active={!scan}>
                <label>
                  <input
                    type="radio"
                    name="payment"
                    checked={!scan}
                    onChange={() => go("choose", false)}
                  />
                  <b>Pay with UPI app</b>
                </label>
                <div className="pay-apps">
                  {(Object.keys(apps) as UpiApp[]).map((k) => (
                    <button
                      key={k}
                      aria-pressed={!scan && app === k}
                      onClick={() => go("choose", false, k)}
                    >
                      <Image
                        unoptimized
                        width={26}
                        height={26}
                        src={"/upi/" + k + ".jpg"}
                        alt=""
                      />
                      {apps[k].name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {qr && (
              <label className="pay-card pay-option" data-active={scan}>
                <input
                  type="radio"
                  name="payment"
                  checked={scan}
                  onChange={() => go("choose", true)}
                />
                <span>
                  <b>Scan UPI QR</b>Use another device or save QR
                </span>
              </label>
            )}
            {instructions && <p>{instructions}</p>}
            <button
              className="pay-primary"
              onClick={() => (scan ? go("scan") : launch())}
            >
              {scan ? "Show QR for " + amount : "Pay " + amount + " via UPI"}
            </button>
            <small>Check {name} and the amount in your UPI app.</small>
            {sessionId && (
              <button className="pay-link" onClick={() => go("verify")}>
                Already paid? Enter UTR
              </button>
            )}
          </div>
        </div>
      ) : screen === "verify" && sessionId ? (
        <ConfirmPaymentForm
          sessionId={sessionId}
          channel={scan ? "qr" : app}
          amount={amount}
          correction={!!correction}
          back={() => go(scan ? "scan" : "return")}
        />
      ) : (
        <section className="pay-card pay-panel">
          <div>
            <h2>Pay {amount}</h2>
            <h3>to {name}</h3>
            <p>UPI payment recipient · {id}</p>
          </div>
          {screen === "scan" ? (
            <>
              <Image
                className="pay-qr"
                src={qr}
                width={270}
                height={270}
                unoptimized
                alt={"UPI QR for " + amount + " to " + name}
              />
              <a download="taazivo-upi-qr.png" href={qr} className="pay-save">
                Save QR
              </a>
              <p>
                Scan with a UPI app and pay exactly <b>{amount}</b> to {name}.
              </p>
              {uri && (
                <button className="pay-link" onClick={launch}>
                  Open {apps[app].name} instead
                </button>
              )}
            </>
          ) : (
            <>
              <p role="status">
                If {apps[app].name} didn’t open, check that it’s installed on
                your phone. Check your transaction history before switching
                methods.
              </p>
              <p className="pay-info">
                If debited or pending, do not pay again.
              </p>
              {qr && (
                <button className="pay-link" onClick={() => go("scan", true)}>
                  Scan UPI QR instead
                </button>
              )}
            </>
          )}
          {paid}
          <button className="pay-link" onClick={() => go("choose")}>
            Change payment method
          </button>
        </section>
      )}
      {deadline && !correction && (
        <small>
          Pay and submit by {deadlineLabel} IST. Late credits are reviewed for
          refund.
        </small>
      )}
    </div>
  );
}

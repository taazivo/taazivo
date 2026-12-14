"use client";

import { useRef, useState, useTransition } from "react";
import { retryPrepaid } from "./actions";

export function PaymentOptions({ uri, qr, id, deadline, order }: { uri: string; qr: string; id: string; deadline: string; order: string }) {
  const [status, setStatus] = useState("");
  const [retrying, startRetry] = useTransition();
  const request = useRef<string | null>(null);
  return <section className="profile-card prepaid-options">
    <h2>Pay with UPI</h2>
    <p>We’ll confirm your order after verifying the transaction in our bank account. Pay early enough for verification before {deadline} IST.</p>
    {uri && <a href={uri} className="home-button home-primary prepaid-upi-app">Open UPI app</a>}
    {qr && <div className="prepaid-qr">
      {/* A generated QR requires its exact pixels for reliable scanning. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="Scan to pay the exact order total via UPI" width={240} height={240} />
      <a className="home-text-link" href={qr} download="taazivo-order-upi.png">Save QR</a>
    </div>}
    <p>Merchant UPI ID <strong>{id}</strong></p>
    <button type="button" className="home-button home-secondary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(id);
        setStatus("UPI ID copied. Use the exact order total shown above.");
      } catch { setStatus("Select the UPI ID above to copy it."); }
    }}>Copy UPI ID</button>
    <details><summary>Payment failed?</summary>
      <p>Check your bank or UPI app before trying again. If the amount was debited, wait for verification.</p>
      <button className="home-button home-secondary" type="button" disabled={retrying} onClick={() => {
        request.current ??= crypto.randomUUID();
        startRetry(async () => {
          try {
            const result = await retryPrepaid(order, request.current!);
            request.current = null;
            setStatus(result.error || "New payment reference generated.");
          } catch { setStatus("Could not reload payment. Retry to recover the same reference."); }
        });
      }}>{retrying ? "Preparing payment…" : "Generate new payment reference"}</button>
    </details>
    {status && <p role="status">{status}</p>}
  </section>;
}

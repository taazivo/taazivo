"use client";
import { Clock, Info } from "lucide-react";
import { useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { unchangedCartKeys, validReference, type UpiApp } from "@/lib/prepaid";
import { useStore } from "@/components/StoreProvider";
import { markCheckoutPaid } from "../../actions";

export function ConfirmPaymentForm({
  sessionId,
  amount,
  channel,
  back,
  correction,
}: {
  sessionId: string;
  amount: string;
  channel: UpiApp | "qr";
  back: () => void;
  correction: boolean;
}) {
  const { cart, removeCartItems } = useStore();
  const [utr, setUtr] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const lock = useRef(false);
  const router = useRouter();
  const key = "utr:" + sessionId;
  useEffect(() => {
    try {
      setUtr(sessionStorage.getItem(key) || "");
    } catch {}
  }, [key]);
  return (
    <form
      className="pay-card pay-panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (lock.current) return;
        if (!validReference(utr.trim()))
          return setError(
            "Enter the 12-digit UTR or alphanumeric bank reference.",
          );
        lock.current = true;
        setError("");
        start(async () => {
          try {
            const res = await markCheckoutPaid(sessionId, utr, channel);
            if (res.error) {
              setError(res.error);
              lock.current = false;
              return;
            }
            try {
              const snapshot = "checkout:" + sessionId;
              const keys = unchangedCartKeys(
                cart,
                sessionStorage.getItem(snapshot),
              );
              if (keys.length) removeCartItems(keys);
              for (const k of [key, snapshot, "upi:" + sessionId])
                sessionStorage.removeItem(k);
            } catch {}
            router.refresh();
          } catch {
            lock.current = false;
            setError(
              "Check My Orders for submission status before retrying. Do not pay again.",
            );
          }
        });
      }}
    >
      <h2>{amount}</h2>
      <strong className="pay-badge">
        <Clock size={19} />
        {correction ? "Correction requested" : "Payment not yet verified"}
      </strong>
      <p>
        {correction
          ? "Please correct the reference for your original transfer. Do not pay again."
          : "Enter the UPI reference number from your payment app."}
      </p>
      <label>
        UPI reference / UTR
        <input
          autoComplete="off"
          placeholder="e.g. 435012345678"
          disabled={pending}
          required
          maxLength={35}
          value={utr}
          onChange={(e) => {
            setUtr(e.target.value);
            try {
              sessionStorage.setItem(key, e.target.value);
            } catch {}
          }}
        />
      </label>
      <details>
        <summary>Where can I find my UTR?</summary>
        <p>
          Google Pay · Transaction history → select payment → UPI transaction
          ID.
        </p>
        <p>PhonePe · History → select payment → UTR.</p>
        <p>
          Paytm · Balance &amp; History → select payment → UPI reference number.
        </p>
      </details>
      {error && <p role="alert">{error}</p>}
      <button className="pay-primary" disabled={pending}>
        {pending ? "Submitting…" : "Submit payment reference"}
      </button>
      <p className="pay-info">
        <Info size={21} />
        We’ll confirm your order after checking the bank credit. If debited or
        pending, do not pay again.
      </p>
      {!correction && (
        <button
          type="button"
          disabled={pending}
          className="pay-link"
          onClick={back}
        >
          Back to payment
        </button>
      )}
    </form>
  );
}

"use client";

import { unchangedCartKeys } from "@/lib/prepaid";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/StoreProvider";
import { markCheckoutPaid } from "@/app/checkout/actions";

export function ConfirmPaymentForm({
  sessionId,
  alreadyClaimed,
  existingUtr,
}: {
  sessionId: string;
  alreadyClaimed: boolean;
  existingUtr: string;
}) {
  const { cart, removeCartItems } = useStore();
  const [utr, setUtr] = useState(existingUtr);
  const [error, setError] = useState("");
  const [done, setDone] = useState(alreadyClaimed);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <section className="profile-card">
      <h2>{done ? "Payment submitted for verification" : "Already paid?"}</h2>
      <p>
        {done
          ? "Thank you! Our team is verifying your UPI transfer in the bank account. Once verified, your order will be confirmed and appear in My Orders."
          : "After completing the UPI payment in your app, enter your transaction reference below so we can verify and confirm your order faster."}
      </p>
      {!done && (
        <form
          className="account-form"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");

            start(async () => {
              try {
                const res = await markCheckoutPaid(sessionId, utr);
                if (res.error) {
                  setError(res.error);
                  return;
                }
                try {
                  const key = "checkout:"+sessionId;
                  const keys = unchangedCartKeys(cart,sessionStorage.getItem(key));
                  if(keys.length) removeCartItems(keys);
                  sessionStorage.removeItem(key);
                } catch { /* A storage restriction must not turn a submitted payment into a retry. */ }
                setDone(true);
                router.refresh();
              } catch {
                setError("Could not submit payment confirmation. Try again.");
              }
            });
          }}
        >
          <label>
            UPI Reference / UTR
            <input
              name="utr"
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              required pattern="[A-Za-z0-9\-]{8,100}" maxLength={100}
              placeholder="e.g. 435012345678"
              disabled={pending}
            />
          </label>
          <button type="submit" className="home-button home-primary" disabled={pending}>
            {pending ? "Submitting…" : "I have completed payment"}
          </button>
          {error && (
            <p className="site-dialog-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

"use client";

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
          : "After completing the UPI payment in your app, click below (and optionally enter your 12-digit UTR/reference number) so we can verify and confirm your order faster."}
      </p>
      {!done && (
        <form
          className="account-form"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            const keys = Object.keys(cart);
            start(async () => {
              try {
                const res = await markCheckoutPaid(sessionId, utr);
                if (res.error) {
                  setError(res.error);
                  return;
                }
                if (keys.length) removeCartItems(keys);
                setDone(true);
                router.refresh();
              } catch {
                setError("Could not submit payment confirmation. Try again.");
              }
            });
          }}
        >
          <label>
            UPI Reference / UTR (optional)
            <input
              name="utr"
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              maxLength={100}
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

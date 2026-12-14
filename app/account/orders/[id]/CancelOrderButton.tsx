"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelCustomerOrder } from "@/app/checkout/actions";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div style={{ marginTop: "12px" }}>
      <button
        type="button"
        className="home-button home-secondary"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Cancel this order? Any reserved items will be released.")) return;
          setError("");
          start(async () => {
            try {
              const result = await cancelCustomerOrder(orderId);
              if (result.error) setError(result.error);
              else router.refresh();
            } catch {
              setError("Could not cancel this order. Try again.");
            }
          });
        }}
      >
        {pending ? "Cancelling…" : "Cancel order"}
      </button>
      {error && <p className="site-dialog-error" role="alert" style={{ marginTop: "8px" }}>{error}</p>}
    </div>
  );
}

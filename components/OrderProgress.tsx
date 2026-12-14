import { Check } from "lucide-react";
import type { OrderStatus } from "@/lib/orderModel";

const steps = ["Order placed", "Confirmed", "Preparing", "Packed", "Out for delivery", "Delivered"];
const statusStep: Record<Exclude<OrderStatus, "cancelled">, number> = {
  new: 0, confirmed: 1, procurement_pending: 2, ready_for_packing: 2,
  packed: 3, ready_for_dispatch: 3, out_for_delivery: 4, delivered: 5, replacement_requested: 5,
};

export function OrderProgress({ status }: { status: OrderStatus }) {
  if (status === "cancelled") return <p className="order-tracking-cancelled">This order was cancelled.</p>;
  const current = statusStep[status];
  return <>
    <ol className="order-tracking-steps" aria-label="Order progress">
      {steps.map((step, index) => <li key={step} data-complete={index < current || (index === current && index === steps.length - 1)}
        aria-current={index === current ? "step" : undefined}>
        <span className="order-tracking-marker" aria-hidden="true">{index <= current && <Check />}</span>
        <span>{step}</span>
      </li>)}
    </ol>
    {status === "replacement_requested" && <p>Replacement requested.</p>}
  </>;
}

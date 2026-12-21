import { Check } from "lucide-react";
import "./payment.css";

export function CheckoutProgress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Checkout progress" className="pay-progress">
      {["Address", "Payment", "Confirmation"].map((label, i) => (
        <li
          key={label}
          aria-current={step === i + 1 ? "step" : undefined}
          className={step > i ? "reached" : ""}
        >
          <span>
            {step > i + 1 ? <Check size={16} strokeWidth={3} /> : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

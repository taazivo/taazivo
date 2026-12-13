"use client";

import { useState } from "react";
import { ArrowRight, MapPin, ShoppingCart, X } from "lucide-react";
import Link from "next/link";
import { SparkLines, TaazivoLogo } from "@/components/TaazivoIllustrations";

export function OrderTonightCta({
  subtitle = "Farm-fresh fruits and vegetables at fair, market-linked prices, delivered to your home.",
}: {
  subtitle?: string;
}) {
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [pincode, setPincode] = useState("110001");
  const [pincodeInput, setPincodeInput] = useState("110001");
  const [deliveryChecked, setDeliveryChecked] = useState(true);

  return (
    <>
      <section className="cta container">
        <div className="cta-copy">
          <h2>
            Order Tonight. Get Fresh
            <br />
            Delivery Tomorrow. <SparkLines />
          </h2>
          <p>{subtitle}</p>
          <div className="cta-buttons">
            <Link className="btn primary" href="/shop">
              <ShoppingCart /> Start Shopping <ArrowRight />
            </Link>
            <button
              type="button"
              className="btn cta-outline"
              onClick={() => setDeliveryOpen(true)}
            >
              <MapPin /> Check Delivery Area
            </button>
          </div>
        </div>

        <div className="cta-art">
          <SparkLines className="cta-bag-sparks" />
          <img
            src="/images/taazivo/cta-produce-bag.jpg"
            alt="Taazivo bag of fresh fruits and vegetables"
          />
          <div className="cta-bag-logo" aria-hidden="true">
            <TaazivoLogo size="sm" />
          </div>
        </div>
      </section>

      {deliveryOpen && (
        <div className="modal-backdrop" onClick={() => setDeliveryOpen(false)}>
          <div className="search-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              aria-label="Close"
              onClick={() => setDeliveryOpen(false)}
            >
              <X />
            </button>
            <h2>Check next-day delivery</h2>
            <div className="modal-input-wrap">
              <MapPin size={19} color="#197d13" />
              <input
                autoFocus
                maxLength={6}
                placeholder="Enter 6-digit pincode (e.g. 110001)"
                value={pincodeInput}
                onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <button
              type="button"
              className="search-submit"
              onClick={() => {
                if (pincodeInput.length === 6) {
                  setPincode(pincodeInput);
                  setDeliveryChecked(true);
                }
              }}
            >
              Check availability
            </button>
            {deliveryChecked && pincode && (
              <div className="delivery-status">
                Next-day morning delivery is available for pincode {pincode}. Order before 10 PM!
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

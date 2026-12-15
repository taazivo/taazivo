"use client";
import { StorefrontDialog } from "@/components/StorefrontParts";
import { LocalityFields } from "./LocalityFields";

export function StorefrontLocation({ onClose }: { onClose: () => void }) {
  return (
    <StorefrontDialog
      title="Check delivery availability"
      subtitle="Choose your locality to see the earliest delivery date."
      onClose={onClose}
      className="storefront-auth-dialog storefront-delivery"
    >
      <div className="storefront-form">
        <LocalityFields store onClose={onClose} />
      </div>
    </StorefrontDialog>
  );
}

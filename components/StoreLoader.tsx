"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Leaf } from "lucide-react";

export function StoreLoader({ label = "Loading page" }: { label?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 240);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return createPortal(
    <div className="store-loader" role="status">
      <span><Leaf size={20} aria-hidden="true" /></span>
      {label}…
    </div>, document.body,
  );
}

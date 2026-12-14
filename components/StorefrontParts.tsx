"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Clock3, Leaf, Pause, Play, Search, ShieldCheck, Truck, X } from "lucide-react";

export function StorefrontBrand() {
  return <span className="home-brand"><span aria-hidden="true" /><strong>Taazivo</strong></span>;
}

const serviceMessages = [
  { Icon: Truck, text: "Next-day delivery" }, { Icon: Clock3, text: "Order before 10 PM" },
  { Icon: Leaf, text: "Farm-fresh produce" }, { Icon: ShieldCheck, text: "Quality guarantee" },
];

export function StorefrontService() {
  const [paused, setPaused] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const trackId = useId();
  return <div className={`home-service${paused ? " is-paused" : ""}`}>
    <div className="home-service-viewport" ref={track} id={trackId} role="region" aria-label="Delivery and freshness announcements" tabIndex={paused ? 0 : undefined}>
      <div className="home-service-reel">
        {[false, true].map((duplicate) => <div key={String(duplicate)}
          className={duplicate ? "home-service-group home-service-duplicate" : "home-service-group"} aria-hidden={duplicate || undefined}>
          {serviceMessages.map(({ Icon, text }) => <span key={text}><Icon aria-hidden="true" />{text}</span>)}
        </div>)}
      </div>
    </div>
    <button type="button" className="home-service-pause" aria-label={paused ? "Resume announcements" : "Pause announcements"}
      aria-controls={trackId} onClick={() => {
        if (paused && track.current) track.current.scrollLeft = 0;
        setPaused(!paused);
      }}>{paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}</button>
  </div>;
}

export function StorefrontDialog({ title, children, onClose, className = "", art, subtitle }: {
  title: string; children: ReactNode; onClose: () => void; className?: string; art?: ReactNode; subtitle?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const subtitleId = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className={`home-dialog ${className}`} aria-labelledby={titleId} aria-describedby={subtitle ? subtitleId : undefined} onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="home-dialog-body">
        {art && <><span className="storefront-dialog-leaf" aria-hidden="true" /><span className="storefront-dialog-leaf storefront-dialog-leaf-bottom" aria-hidden="true" /></>}
        <button type="button" className="home-dialog-close" aria-label="Close" onClick={() => dialog.current?.close()}><X /></button>
        {art}
        <h2 id={titleId}>{title}</h2>
        {subtitle && <p id={subtitleId} className="storefront-dialog-subtitle">{subtitle}</p>}
        {children}
      </div>
    </dialog>
  );
}

export function StorefrontSearch({ onClose }: { onClose: () => void }) {
  return <StorefrontDialog title="Find fresh produce" onClose={onClose}>
    <form action="/shop" className="home-dialog-form">
      <input name="search" autoFocus required placeholder="Search fruits, vegetables…" aria-label="Search produce" />
      <button className="home-button home-primary" type="submit">Search <Search /></button>
    </form>
  </StorefrontDialog>;
}

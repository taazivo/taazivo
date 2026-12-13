"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Clock3, Leaf, MapPin, Pause, Play, Search, ShieldCheck, Truck, X } from "lucide-react";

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

export function StorefrontDialog({ title, children, onClose, className = "" }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className={`home-dialog ${className}`} aria-labelledby={titleId} onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="home-dialog-body">
        <button type="button" className="home-dialog-close" aria-label="Close" onClick={() => dialog.current?.close()}><X /></button>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function StorefrontLocation({ onClose }: { onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [locality,setLocality]=useState("");
  const [result, setResult] = useState<{ pin: string; available: boolean; needsLocality: boolean; deliveryDate?:string|null } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    try { setPin(localStorage.getItem("taazivo-delivery-pin")?.match(/^[1-9][0-9]{5}$/)?.[0] ?? ""); }
    catch { /* The checker also works without saved preferences. */ }
  }, []);

  async function checkDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch(`/api/delivery?${new URLSearchParams({pin,locality})}`);
      const data = await response.json();
      if (!response.ok) {
        setError(response.status === 400 ? data.error : "Could not check delivery. Try again.");
        return;
      }
      setResult(data);
      try { localStorage.setItem("taazivo-delivery-pin", data.pin); }
      catch { /* The availability result is still shown. */ }
    } catch {
      setError("Could not check delivery. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <StorefrontDialog title="Check delivery availability" onClose={onClose} className="delivery-dialog">
    <form className="account-form" onSubmit={checkDelivery}>
      <label>Delivery PIN code
        <input autoFocus inputMode="numeric" autoComplete="postal-code" pattern="[1-9][0-9]{5}"
          title="Enter a 6-digit PIN code that starts with 1–9" maxLength={6} required disabled={pending}
          placeholder="Enter your 6-digit PIN code" value={pin} onChange={(event) => {
            setPin(event.target.value.replace(/\D/g, ""));
            setResult(null);
            setError("");
          }} />
      </label>
      <label>Locality (optional)<input value={locality} autoComplete="address-level3" maxLength={100} disabled={pending}
        onChange={(event)=>{setLocality(event.target.value);setResult(null);}}/></label>
      <button className="home-button home-primary" disabled={pending} type="submit">{pending ? "Checking…" : "Check availability"}</button>
    </form>
    {error && <p role="alert" className="site-dialog-error">{error}</p>}
    {result && <div role="status" className={result.available ? "delivery-result" : "delivery-result is-unavailable"}>
      <MapPin aria-hidden="true" />
      <div>
        <strong>{result.available ? "Delivery is available in this area." : "We don’t deliver to this area yet."}</strong>
        <p>PIN code {result.pin}{result.available && result.deliveryDate ? ` · Earliest available date ${new Intl.DateTimeFormat("en-IN",{timeZone:"UTC",dateStyle:"medium"}).format(new Date(result.deliveryDate+"T00:00:00Z"))}`:
          result.needsLocality ? " · Enter your locality to check the address." : result.available ? " · Confirm a slot at checkout." : ""}</p>
      </div>
    </div>}
  </StorefrontDialog>;
}

export function StorefrontSearch({ onClose }: { onClose: () => void }) {
  return <StorefrontDialog title="Find fresh produce" onClose={onClose}>
    <form action="/shop" className="home-dialog-form">
      <input name="search" autoFocus required placeholder="Search fruits, vegetables…" aria-label="Search produce" />
      <button className="home-button home-primary" type="submit">Search <Search /></button>
    </form>
  </StorefrontDialog>;
}

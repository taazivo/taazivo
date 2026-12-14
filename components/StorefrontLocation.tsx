"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { ChevronDown, LocateFixed, MapPin, Search, Truck } from "lucide-react";
import Link from "next/link";
import { StorefrontDialog } from "@/components/StorefrontParts";
import { validPin } from "@/lib/orderModel";

type DeliveryResult = { pin: string; available: boolean; needsLocality: boolean; deliveryDate?: string | null; localities?: string[] };

async function lookupDelivery(pin: string, locality = "", signal?: AbortSignal): Promise<DeliveryResult> {
  const response = await fetch(`/api/delivery?${new URLSearchParams({ pin, locality })}`, { signal });
  if (!response.ok) throw new Error("Delivery lookup failed");
  return response.json();
}

const deliveryDay = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", dateStyle: "medium" });

export function StorefrontLocation({ onClose }: { onClose: () => void }) {
  const listId = useId();
  const [pin, setPin] = useState("");
  const [locality, setLocality] = useState("");
  const [coverage, setCoverage] = useState<DeliveryResult | null>(null);
  const [result, setResult] = useState<DeliveryResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    try {
      const savedPin = localStorage.getItem("taazivo-delivery-pin") ?? "";
      if (validPin(savedPin)) setPin(savedPin);
    } catch { /* The checker also works without saved preferences. */ }
  }, []);

  useEffect(() => {
    if (!validPin(pin)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      lookupDelivery(pin, "", controller.signal).then(setCoverage).catch(() => {
        // The explicit availability check reports errors and can be retried.
      });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [pin]);

  function updatePin(next: string) {
    setPin(next);
    setLocality("");
    setResult(null);
    setError("");
  }

  function updateLocality(next: string) {
    setLocality(next);
    setResult(null);
    setError("");
  }

  async function checkDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setResult(null);
    try {
      const data = await lookupDelivery(pin, locality);
      setResult(data);
      try { localStorage.setItem("taazivo-delivery-pin", data.pin); }
      catch { /* The availability result is still shown. */ }
    } catch {
      setError("Could not check delivery. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function useCurrentLocation() {
    setError("");
    setResult(null);
    if (!navigator.geolocation) {
      setError("Location is unavailable in this browser. Enter your PIN code to continue.");
      return;
    }
    setLocating(true);
    try {
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000, maximumAge: 60_000 });
      });
      const response = await fetch("/api/delivery/location", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ latitude: coords.latitude, longitude: coords.longitude }),
      });
      if (!response.ok) throw new Error("PIN lookup failed");
      const match = await response.json();
      if (typeof match.pin !== "string" || !validPin(match.pin)) throw new Error("PIN lookup failed");
      updatePin(match.pin);
      setLocality(typeof match.locality === "string" ? match.locality.slice(0, 100) : "");
    } catch {
      setError("We couldn’t find your PIN code automatically. Enter it to check delivery.");
    } finally {
      setLocating(false);
    }
  }

  const currentCoverage = coverage?.pin === pin ? coverage : null;
  const localities = currentCoverage?.localities ?? result?.localities ?? [];
  const busy = pending || locating;
  const waitlist = `/contact?topic=delivery-waitlist${validPin(pin) ? `&pin=${pin}` : ""}#contact-form`;
  return <StorefrontDialog title="Check delivery availability" subtitle="Enter your PIN code and choose your delivery area."
    onClose={onClose} className="storefront-auth-dialog storefront-delivery" art={
      <div className="storefront-dialog-art storefront-map-art" aria-hidden="true">
        <span className="storefront-map-paper" />
        <span className="storefront-map-route" />
        <span className="storefront-map-pin" />
        <Truck className="storefront-map-truck" />
        <span className="storefront-art-rays" />
      </div>
    }>
    <form className="storefront-form" onSubmit={checkDelivery}>
      <label className="storefront-field">Delivery PIN code
        <span className="storefront-field-control"><MapPin aria-hidden="true" />
          <input inputMode="numeric" autoComplete="postal-code" pattern="[1-9][0-9]{5}" title="Enter a 6-digit PIN code that starts with 1–9"
            maxLength={6} required disabled={busy} placeholder="Enter your 6-digit PIN code" value={pin}
            onChange={(event) => updatePin(event.target.value.replace(/\D/g, ""))} />
        </span>
      </label>
      <label className="storefront-field">Select area / locality
        <span className="storefront-field-control"><Search aria-hidden="true" />
          <input value={locality} list={localities.length ? listId : undefined} autoComplete="address-level3" maxLength={100} disabled={busy}
            placeholder="Search or select your area" onChange={(event) => updateLocality(event.target.value)} />
          <ChevronDown aria-hidden="true" className="storefront-field-end" />
        </span>
      </label>
      <datalist id={listId}>{localities.map((area) => <option key={area} value={area} />)}</datalist>
      {(currentCoverage?.available || result?.available || localities.length > 0) && <div className="storefront-coverage">
        <div><MapPin aria-hidden="true" />{localities.length ? <span>Available areas for <strong>{pin}</strong></span> : <span>Delivery coverage for <strong>{pin}</strong></span>}</div>
        {localities.length > 0 && <div className="storefront-area-chips">{localities.map((area) => <button type="button" key={area} disabled={busy}
          aria-pressed={locality.toLowerCase() === area.toLowerCase()} onClick={() => updateLocality(area)}>{area}</button>)}</div>}
        {!localities.length && <div className="storefront-coverage-note">{currentCoverage?.needsLocality ? "Enter your locality to confirm coverage." : "Enter your locality or check availability for this PIN."}</div>}
      </div>}
      {error && <p role="alert" className="site-dialog-error">{error}</p>}
      {result && <div role="status" className={`delivery-result${result.available && !result.needsLocality ? "" : " is-unavailable"}`}>
        <MapPin aria-hidden="true" /><div>
          <strong>{result.needsLocality ? "Confirm your delivery locality." : result.available ? "Delivery is available in this area." : "We don’t deliver to this area yet."}</strong>
          <p>{result.needsLocality ? "Enter your locality and check again." : result.available && result.deliveryDate
            ? `Earliest delivery ${deliveryDay.format(new Date(`${result.deliveryDate}T00:00:00Z`))}.`
            : result.available ? "Check available slots at checkout." : `PIN code ${result.pin}`}</p>
        </div>
      </div>}
      <p className="storefront-waitlist">Can’t find your area? <Link href={waitlist} onClick={onClose}>Join waitlist</Link>.</p>
      <div className="storefront-delivery-actions">
        <button className="storefront-button storefront-outline" type="button" disabled={busy} onClick={useCurrentLocation}>
          <LocateFixed aria-hidden="true" />{locating ? "Finding location…" : "Use current location"}</button>
        <button className="storefront-button storefront-solid" disabled={busy} type="submit">{pending ? "Checking…" : "Check availability"}</button>
      </div>
    </form>
  </StorefrontDialog>;
}

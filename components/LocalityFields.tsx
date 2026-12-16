"use client";
import Link from "next/link";
import { useState, useId, useEffect } from "react";
import { validPin, type Address } from "@/lib/orderModel";
type Area = { id: string; name: string; city: string; state: string };
type Coverage = {
  pin: string;
  areas: Area[];
  available: boolean;
  deliveryDate: string | null;
};
export function LocalityFields({
  address,
  onClose,
  onReadyChange,
  admin = false,
  store = false,
}: {
  address?: Address;
  onClose?: () => void;
  onReadyChange?: (ready:boolean) => void;
  admin?: boolean;
  store?: boolean;
}) {
  const [pin, setPin] = useState(address?.pin ?? "");
  const [name, setName] = useState("");
  const [selected, setSelected] = useState(address?.locality_id ?? "");
  const [data, setData] = useState<Coverage>();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const list = useId();
  const areas = data?.pin === pin ? data.areas : [];
  const area = areas.find((a) => a.id === selected);
  const field = store ? "storefront-field" : undefined;
  useEffect(() => {
    if (store)
      try {
        const saved = localStorage.getItem("taazivo-delivery-pin");
        if (saved && validPin(saved)) setPin(saved);
      } catch {}
  }, [store]);
  useEffect(() => {
    if (!validPin(pin)) return;
    setChecking(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/delivery?" + new URLSearchParams({ pin, locality: selected }),
          { signal: controller.signal },
        );
        if (!response.ok) throw Error();
        const result: Coverage = await response.json();
        if (!Array.isArray(result.areas)) throw Error();
        if (controller.signal.aborted) return;
        setData(result);
        if (store)
          try {
            localStorage.setItem("taazivo-delivery-pin", pin);
          } catch {}
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pin, selected, store, retry]);
  const supported = !!area && data?.available && !checking && !error;
  useEffect(()=>{ onReadyChange?.(!!supported); },[supported,onReadyChange]);
  const region =
    area ??
    (areas.every((a) => a.city === areas[0].city && a.state === areas[0].state)
      ? areas[0]
      : undefined);
  return (
    <>
      <label className={field}>
        Delivery PIN code
        <span className={store ? "storefront-field-control" : undefined}>
          <input
            name="pin"
            value={pin}
            required
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="6-digit PIN"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ""));
              setData(undefined);
              setSelected("");
              setName("");
              setError(false);
            }}
          />
        </span>
      </label>
      <label className={field}>
        Locality
        <span className={store ? "storefront-field-control" : undefined}>
          <input
            required
            list={list}
            value={area?.name ?? name}
            autoComplete="off"
            placeholder="Search or select your area"
            disabled={!areas.length}
            onChange={(e) => {
              const next = e.target.value;
              const match = areas.find(
                (a) => a.name.toLowerCase() === next.trim().toLowerCase(),
              );
              if (match?.id === selected) return;
              setName(next);
              setSelected(match?.id ?? "");
              setError(false);
              setData(
                (current) =>
                  current && {
                    ...current,
                    available: false,
                    deliveryDate: null,
                  },
              );
            }}
          />
        </span>
      </label>
      <datalist id={list}>
        {areas.map((a) => (
          <option key={a.id} value={a.name} />
        ))}
      </datalist>
      {!area && areas.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 6,
            maxHeight: 120,
            overflowY: "auto",
          }}
        >
          {areas
            .filter((a) => a.name.toLowerCase().includes(name.toLowerCase()))
            .map((a) => (
              <button
                type="button"
                key={a.id}
                className={
                  admin ? "admin-secondary" : "home-button home-secondary"
                }
                onClick={() => {
                  setName(a.name);
                  setSelected(a.id);
                  setError(false);
                }}
              >
                {a.name}
              </button>
            ))}
        </div>
      )}
      <input
        type="hidden"
        name="locality_id"
        value={supported ? area.id : ""}
      />
      {region && (
        <p>
          {region.city}, {region.state}
        </p>
      )}
      {validPin(pin) && (
        <div role="status">
          {error ? (
            <>
              Lookup failed.{" "}
              <button
                type="button"
                onClick={() => {
                  setError(false);
                  setRetry((n) => n + 1);
                }}
              >
                Retry
              </button>
            </>
          ) : checking || !data ? (
            "Checking availability…"
          ) : !areas.length ? (
            "Delivery unavailable for this PIN."
          ) : !area ? (
            "Select a listed locality to check delivery."
          ) : supported ? (
            "Earliest delivery · " +
            new Date(data.deliveryDate + "T00:00:00Z").toLocaleDateString(
              "en-IN",
              { dateStyle: "medium", timeZone: "UTC" },
            )
          ) : (
            "No delivery slots available."
          )}
        </div>
      )}
      {!admin && validPin(pin) && (
        <Link
          className="home-text-link"
          href={`/contact?topic=delivery-waitlist&pin=${pin}#contact-form`}
          onClick={onClose}
        >
          My area is not listed
        </Link>
      )}
    </>
  );
}

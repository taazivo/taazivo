"use client";

import { useState, type FormEvent } from "react";

type Coverage = { available: boolean; needsLocality: boolean; deliveryDate?: string; localities?: string[] };

export function DeliveryCoverage() {
  const [pin, setPin] = useState("");
  const [locality, setLocality] = useState("");
  const [result, setResult] = useState<Coverage>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const query = new URLSearchParams({ pin });
      if (locality.trim()) query.set("locality", locality.trim());
      const response = await fetch(`/api/delivery?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      setResult(await response.json() as Coverage);
    } catch {
      setResult(undefined);
      setError("Coverage couldn’t be checked. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <form id="test-delivery-area" className="admin-card catalog-admin-form admin-coverage" onSubmit={lookup}>
    <h2>Test an address</h2>
    <p>Check the same active PIN and locality rules used by shoppers.</p>
    <div className="catalog-admin-toolbar">
      <label>6-digit PIN<input value={pin} onChange={(event) => {
        setPin(event.target.value); setLocality(""); setResult(undefined); setError("");
      }} pattern="[1-9][0-9]{5}" inputMode="numeric" required maxLength={6} disabled={pending} /></label>
      <label>Locality<input value={locality} onChange={(event) => {
        setLocality(event.target.value); setResult(undefined); setError("");
      }} maxLength={100} disabled={pending} /></label>
      <button className="admin-primary" disabled={pending}>{pending ? "Checking…" : "Check coverage"}</button>
    </div>
    {error && <p role="alert" className="admin-error">{error}</p>}
    {result && <div className="admin-coverage-result" role="status">
      <strong>{result.needsLocality && !locality.trim() ? "Enter a locality to confirm delivery."
        : !result.available ? "Delivery unavailable for this address."
        : result.needsLocality ? "This address needs a more specific locality."
        : "Delivery available."}</strong>
      {result.deliveryDate && <p>Next delivery date · {result.deliveryDate}</p>}
      {!!result.localities?.length && <p>Configured localities · {result.localities.join(", ")}</p>}
    </div>}
  </form>;
}

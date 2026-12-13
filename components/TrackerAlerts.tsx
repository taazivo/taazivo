"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bell, CalendarDays, ShoppingCart, X, Zap } from "lucide-react";
import { money, productName, unitName, type StorefrontProduct } from "@/lib/storefrontCatalog";

type Frequency = "Instant" | "Daily" | "Weekly";
type AlertRule = { id: string; products: string[]; threshold: number; frequency: Frequency; checked: number; matches: string[] };
const storageKey = "taazivo-price-alerts-v1";
const frequencies: Frequency[] = ["Instant", "Daily", "Weekly"];
const interval: Record<Frequency, number> = { Instant: 60_000, Daily: 86_400_000, Weekly: 604_800_000 };

export function TrackerAlerts({ items, featured }: { items: StorefrontProduct[]; featured: StorefrontProduct }) {
  const [selection, setSelection] = useState<string[] | null>(null);
  const [limit, setLimit] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("Instant");
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [message, setMessage] = useState("");
  const selected = selection ?? [featured.id];
  const selectedItems = items.filter((item) => selected.includes(item.id));

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(stored)) setRules(stored.filter((rule) =>
        typeof rule.id === "string" && Array.isArray(rule.products) && Number.isFinite(rule.threshold) &&
        frequencies.includes(rule.frequency) && Number.isFinite(rule.checked) && Array.isArray(rule.matches),
      ));
    } catch { /* Use an empty list when browser storage is unavailable. */ }
  }, []);

  useEffect(() => {
    function checkAlerts() {
      const now = Date.now();
      setRules((current) => {
        if (!current.some((rule) => now - rule.checked >= interval[rule.frequency])) return current;
        const next = current.map((rule) => now - rule.checked < interval[rule.frequency] ? rule : {
          ...rule, checked: now,
          matches: items.filter((item) => rule.products.includes(item.id) && item.price <= rule.threshold).map((item) => item.id),
        });
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* The alerts still work in this tab. */ }
        return next;
      });
    }
    checkAlerts();
    const timer = window.setInterval(() => { if (!document.hidden) checkAlerts(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [items]);

  function store(next: AlertRule[]) {
    setRules(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); return true; } catch { return false; }
  }

  function saveAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const threshold = Number(limit || Math.max(1, featured.price - 2));
    if (!selectedItems.length || !Number.isFinite(threshold) || threshold <= 0) return;
    const matches = selectedItems.filter((item) => item.price <= threshold).map((item) => item.id);
    const key = `${[...selected].sort().join(",")}:${threshold}:${frequency}`;
    const saved = store([...rules.filter((rule) => rule.id !== key), { id: key, products: selected, threshold, frequency, checked: Date.now(), matches }]);
    setMessage(saved ? "Price alert saved on this device." : "Price alert active in this tab.");
  }

  return <div className="tracker-alert-panel">
    <form onSubmit={saveAlert}>
      <label htmlFor="alert-products">Select Products</label>
      <div className="tracker-alert-products">
        {selectedItems.map((item) => <button type="button" className="tracker-alert-chip" key={item.id} onClick={() => setSelection(selected.filter((id) => id !== item.id))} aria-label={`Remove ${productName(item)}`}>
          {productName(item).split(" / ")[0]}<X />
        </button>)}
        <select id="alert-products" value="" onChange={(event) => { if (event.target.value) setSelection([...selected, event.target.value]); }}>
          <option value="">Add a product</option>
          {items.filter((item) => !selected.includes(item.id)).map((item) => <option key={item.id} value={item.id}>{productName(item)}</option>)}
        </select>
      </div>
      <label htmlFor="alert-threshold">Price Threshold</label>
      <div className="tracker-threshold"><span>Notify at or below ₹</span><input id="alert-threshold" type="number" min="1" step=".01" value={limit}
        placeholder={String(Math.max(1, featured.price - 2))} onChange={(event) => setLimit(event.target.value)} />
        <span>per listed unit</span></div>
      <span id="alert-frequency">Frequency</span>
      <div className="tracker-frequency" role="group" aria-labelledby="alert-frequency">
        {frequencies.map((option) => <button key={option} type="button" aria-pressed={frequency === option} onClick={() => setFrequency(option)}>
          {option === "Instant" ? <Zap /> : <CalendarDays />}{option}
        </button>)}
      </div>
      <button className="home-button home-primary" type="submit" disabled={!selectedItems.length}><Bell />Set Alert</button>
    </form>
    <p className="tracker-alert-note"><ShoppingCart />Alerts are checked while Price Tracker is open on this device.</p>
    {message && <p className="tracker-alert-message" role="status">{message}</p>}
    {rules.length > 0 && <div className="tracker-saved-alerts"><h3>Saved alerts</h3>
      {rules.map((rule) => {
        const products = items.filter((item) => rule.products.includes(item.id));
        const matches = products.filter((item) => rule.matches.includes(item.id));
        return <div className="tracker-saved-alert" key={rule.id}>
          <div><b>{products.map((item) => productName(item).split(" / ")[0]).join(", ") || "Saved products"}</b><small>₹{money(rule.threshold)} or lower · {rule.frequency}</small>
            {matches.length > 0 && <small className="tracker-alert-message">Threshold reached: {matches.map((item) => `${productName(item).split(" / ")[0]} ₹${money(item.price)}/${unitName(item)}`).join(", ")}</small>}</div>
          <button type="button" aria-label="Remove price alert" onClick={() => { store(rules.filter((item) => item.id !== rule.id)); setMessage("Price alert removed."); }}><X /></button>
        </div>;
      })}
    </div>}
  </div>;
}

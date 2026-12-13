"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { downloadCatalogCsv, parseCatalogCsv, parsePaise } from "@/lib/catalogCsv";
import { money } from "@/lib/storefrontCatalog";
import { changeDailyPricing } from "./catalogActions";
import type { PriceDraft } from "@/lib/catalogAdmin";

export type PricingRow = {
  id: string; sku: string; name: string; label: string; image?: string; available: boolean;
  previous?: number; current?: number; cost?: number; updated?: string; published: boolean;
};
const rupees = (paise?: number) => paise == null ? "—" : `₹${money(paise / 100)}`;

export function DailyPricing({ rows, date, today, draft }: { rows: PricingRow[]; date: string; today: string; draft: PriceDraft }) {
  const [edited, setEdited] = useState<Record<string, string | undefined>>(() => Object.fromEntries(draft.entries.map((item) => [item.variant_id, String(item.price_paise / 100)])));
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulk, setBulk] = useState("");
  const [notice, setNotice] = useState<{ error?: string; success?: string }>({});
  const [pending, start] = useTransition();
  const [version, setVersion] = useState(draft.version);
  const [saved, setSaved] = useState(JSON.stringify(edited));
  const [showPreview, setShowPreview] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const changes = useMemo(() => rows.filter((row) => edited[row.id]), [rows, edited]);
  const visible = rows.filter((row) => [row.name, row.sku, row.label].some((text) => text.toLowerCase().includes(search.trim().toLowerCase())));
  const dirty = JSON.stringify(edited) !== saved;
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" });

  function applyBulk() {
    const paise = parsePaise(bulk.trim());
    if (!selected.size || !paise) { setNotice({ error: "Select packs and enter a positive selling price." }); return; }
    setEdited((old) => ({ ...old, ...Object.fromEntries([...selected].map((id) => [id, String(paise / 100)])) }));
  }
  async function importPrices(file?: File) {
    if (!file) return;
    try {
      if (file.size > 256_000) throw new Error("Choose a CSV up to 256 KB.");
      const bySku = new Map(rows.map((row) => [row.sku, row.id]));
      const updates: Record<string, string> = {};
      for (const row of parseCatalogCsv(await file.text())) {
        const id = bySku.get(row.sku);
        const price = parsePaise(row.price_rupees ?? "");
        if (!id || !price || id in updates) throw new Error(`Check the price or duplicate SKU for ${row.sku || "the CSV row"}.`);
        updates[id] = String(price / 100);
      }
      setEdited((old) => ({ ...old, ...updates }));
      setNotice({ success: `${Object.keys(updates).length} prices loaded for preview.` });
    } catch (error) { setNotice({ error: error instanceof Error ? error.message : "The CSV could not be read." }); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }
  function submit(publish: boolean) {
    const entries = changes.map((row) => ({ variant_id: row.id, price_paise: parsePaise(edited[row.id]?.trim() ?? "") ?? 0 }));
    if ((publish && !entries.length) || entries.some(({ price_paise }) => !price_paise)) { setNotice({ error: "Enter positive prices with up to two decimal places." }); return; }
    start(async () => {
      try {
        const result = await changeDailyPricing(date, version, publish ? [] : entries, publish);
        setNotice(result);
        if (result.version == null) return;
        setVersion(result.version);
        if (publish) { setEdited({}); setSaved("{}"); setShowPreview(false); }
        else setSaved(JSON.stringify(edited));
        router.refresh();
      } catch { setNotice({ error: "The pricing request failed. Reload before retrying." }); }
    });
  }
  return <section className="admin-card catalog-admin-form">
    <div className="catalog-admin-toolbar">
      <label>Search packs<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="button" className="admin-secondary" disabled={pending} onClick={() => {
        const source = selected.size ? rows.filter((row) => selected.has(row.id)) : rows;
        setEdited((old) => ({ ...old, ...Object.fromEntries(source.flatMap((row) => row.previous == null ? [] : [[row.id, String(row.previous / 100)]])) }));
      }}>Copy yesterday’s prices</button>
      <button type="button" className="admin-secondary" onClick={() => downloadCatalogCsv(`taazivo-prices-${date}.csv`, [
        ["sku","price_rupees","product","pack","previous_rupees","cost_rupees","available"],
        ...visible.map((row) => [row.sku, edited[row.id] ?? (row.current == null ? "" : row.current / 100),
          row.name,row.label,row.previous == null ? null : row.previous / 100,row.cost == null ? null : row.cost / 100,String(row.available)]),
      ])}>Export pricing CSV</button>
      <label>Import prices<input ref={fileRef} disabled={pending} type="file" accept=".csv,text/csv" onChange={(event) => void importPrices(event.target.files?.[0])}/></label>
    </div>
    <div className="catalog-admin-toolbar">
      <label>Bulk price for selected packs (₹)<input inputMode="decimal" value={bulk} onChange={(event) => setBulk(event.target.value)} /></label>
      <button type="button" className="admin-secondary" disabled={!selected.size || pending} onClick={applyBulk}>Apply to {selected.size} selected</button>
    </div>
    <div className="catalog-admin-scroll"><table className="catalog-admin-table catalog-pricing-table">
      <thead><tr><th>Select</th><th>Product / pack</th><th>Yesterday</th><th>{date === today ? "Today" : "Effective date"}</th><th>New price (₹)</th><th>Cost</th><th>Change</th><th>Margin</th><th>Availability</th><th>Updated (IST)</th></tr></thead>
      <tbody>{visible.map((row) => {
        const price = edited[row.id] ? parsePaise(edited[row.id]!) ?? undefined : row.current;
        const difference = price != null && row.previous != null ? price - row.previous : null;
        const percent = difference != null && row.previous ? difference / row.previous * 100 : null;
        const margin = price && row.cost != null ? (price - row.cost) / price * 100 : null;
        return <tr key={row.id}>
          <td><input type="checkbox" aria-label={`Select ${row.sku}`} checked={selected.has(row.id)} onChange={(event) => {
            const next = new Set(selected);
            if (event.currentTarget.checked) next.add(row.id); else next.delete(row.id);
            setSelected(next);
          }} /></td>
          <td><div className="pricing-product">{row.image && <img src={row.image} alt="" loading="lazy" />}<span><b>{row.name}</b><small>{row.label} · {row.sku}</small></span></div></td>
          <td>{rupees(row.previous)}</td><td>{rupees(row.current)}{row.published && date > today && <small>Scheduled</small>}</td>
          <td><input aria-label={`Price for ${row.sku}`} inputMode="decimal" value={edited[row.id] ?? ""} placeholder="—" disabled={pending}
            onChange={(event) => setEdited((old) => ({ ...old, [row.id]: event.target.value }))} /></td>
          <td>{rupees(row.cost)}</td>
          <td className={difference == null || difference === 0 ? "" : difference < 0 ? "pricing-drop" : "pricing-rise"}>
            {difference == null ? "—" : `${difference > 0 ? "+" : difference < 0 ? "−" : ""}${rupees(Math.abs(difference))}`}
            {percent != null && <small>{percent.toFixed(1)}%</small>}</td>
          <td>{margin == null ? "—" : `${margin.toFixed(1)}%`}</td><td>{row.available ? "Available" : "Unavailable"}</td>
          <td>{row.updated ? time.format(new Date(row.updated)) : "—"}</td>
        </tr>;
      })}</tbody>
    </table></div>
    {!visible.length && <p>No selling packs match this search.</p>}
    <div className="catalog-admin-toolbar">
      <button type="button" className="admin-secondary" onClick={() => setShowPreview(!showPreview)} disabled={!changes.length}>{showPreview ? "Hide preview" : "Preview changes"}</button>
      <button type="button" className="admin-secondary" onClick={() => submit(false)} disabled={pending || !dirty}>Save draft</button>
      <button type="button" className="admin-primary" disabled={pending || dirty || !changes.length} onClick={() => {
        if (window.confirm(date === today ? "Publish the saved prices to the storefront?" : `Schedule the saved prices from midnight IST on ${date}?`)) submit(true);
      }}>{date === today ? "Publish today’s prices" : "Schedule saved prices"}</button>
    </div>
    {showPreview && <div className="catalog-price-preview"><h3>Price preview for {date}</h3>
      <ul>{changes.map((row) => <li key={row.id}>{row.name} ({row.label}) {rupees(row.current)} → {rupees(parsePaise(edited[row.id]!) ?? undefined)}</li>)}</ul>
    </div>}
    {notice.error && <p className="admin-error" role="alert">{notice.error}</p>}
    {notice.success && <p className="admin-success" role="status">{notice.success}</p>}
  </section>;
}

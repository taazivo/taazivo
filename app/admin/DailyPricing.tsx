"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { downloadCatalogCsv, parseCatalogCsv, parsePaise } from "@/lib/catalogCsv";
import { money } from "@/lib/storefrontCatalog";
import { AdminMetrics } from "./OperationSummary";
import { useAdminUnsavedChanges } from "./useAdminUnsavedChanges";
import { changeDailyPricing } from "./catalogActions";
import type { PriceDraft, PriceEntry } from "@/lib/catalogAdmin";

export type PricingRow = {
  id: string; sku: string; name: string; label: string; image?: string; category: string; available: boolean;
  market?: number | null; previous?: number; current?: number; cost?: number; updated?: string; published: boolean;
};
const rupees = (paise?: number | null) => paise == null ? "—" : `₹${money(paise / 100)}`;

type Edits = Record<string,string | undefined>;
const display = (amount?: number | null) => amount == null ? "" : String(amount / 100);
function initialRates(draft: PriceDraft, key: "price_paise" | "market_paise" | "cost_paise"): Edits {
  return Object.fromEntries(draft.entries.filter(row => key in row).map(row => [row.variant_id, display(row[key])]));
}
const changed = (text: string | undefined, current?: number | null) =>
  !!text?.trim() && (parsePaise(text.trim()) == null || parsePaise(text.trim()) !== current);

export function DailyPricing({ rows, date, today, draft, last }: {last:string; rows: PricingRow[]; date: string; today: string; draft: PriceDraft }) {
  const todayMode = date === today;
  const unified = todayMode && rows.some(row => row.market !== undefined);
  const [edited, setEdited] = useState(() => initialRates(draft, "price_paise"));
  const [markets, setMarkets] = useState(() => initialRates(draft, "market_paise"));
  const [costs, setCosts] = useState(() => initialRates(draft, "cost_paise"));
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulk, setBulk] = useState("");
  const [notice, setNotice] = useState<{ error?: string; success?: string }>({});
  const [pending, start] = useTransition();
  const [version, setVersion] = useState(draft.version);
  const [saved, setSaved] = useState(JSON.stringify([edited,markets,costs]));
  const preview = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const changes = useMemo(() => rows.filter(row =>
    !!edited[row.id]?.trim() || changed(markets[row.id], row.market) || changed(costs[row.id], row.cost)
  ), [rows, edited, markets, costs]);
  const visible = rows.filter((row) => (!category || row.category === category) &&
    (!status || (status === "due" ? row.available && row.current == null : status === "changed" ? changes.includes(row) : !row.available)) &&
    [row.name, row.sku, row.label].some((text) => text.toLowerCase().includes(search.trim().toLowerCase())));
  const categories = [...new Set(rows.map(({ category }) => category))].filter(Boolean);
  const pageSize = 10;
  const lastPage = Math.max(1, Math.ceil(visible.length / pageSize));
  const selectedPage = Math.min(page, lastPage);
  const shown = visible.slice((selectedPage - 1) * pageSize, selectedPage * pageSize);
  const editedPrices = changes.map(row => ({
    ...row, next: edited[row.id]?.trim() ? parsePaise(edited[row.id]!.trim()) : row.current,
    nextMarket: markets[row.id]?.trim() ? parsePaise(markets[row.id]!.trim()) : row.market,
    cost: costs[row.id]?.trim() ? parsePaise(costs[row.id]!.trim()) ?? undefined : row.cost,
  }));
  const belowCost = editedPrices.filter((row) => row.next != null && row.cost != null && row.next < row.cost).length;
  const dirty = JSON.stringify([edited,markets,costs]) !== saved;
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" });

  useAdminUnsavedChanges(dirty);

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
    const entries: PriceEntry[] = [];
    for (const row of changes) {
      const id = row.id;
      const entry: PriceEntry = {variant_id:id};
      if (edited[id]?.trim()) entry.price_paise = parsePaise(edited[id]!.trim()) ?? 0;
      if (changed(markets[id], row.market)) {
        entry.market_paise = parsePaise(markets[id]!.trim()) ?? 0;
        entry.previous_market = row.market ?? null;
      }
      if (changed(costs[id], row.cost)) {
        entry.cost_paise = parsePaise(costs[id]!.trim()) ?? -1;
        entry.previous_cost = row.cost ?? null;
      }
      if (entry.price_paise === 0 || entry.market_paise === 0 || entry.cost_paise === -1) {
        setNotice({error:"Check selling price, market price and cost for " + row.sku + ". Use up to two decimal places."});
        return;
      }
      entries.push(entry);
    }
    if (publish && !entries.length) return;
    start(async () => {
      try {
        let currentVersion = version;
        if (publish && dirty) {
          const savedDraft = await changeDailyPricing(date, version, entries, false, unified);
          if (savedDraft.version == null) { setNotice(savedDraft); return; }
          currentVersion = savedDraft.version;
          setVersion(currentVersion);
          setSaved(JSON.stringify([edited,markets,costs]));
        }
        const result = await changeDailyPricing(date, currentVersion, publish ? [] : entries, publish, unified);
        setNotice(result);
        if (result.version == null) return;
        setVersion(result.version);
        if (publish) { setEdited({}); setMarkets({}); setCosts({}); setSaved("[{},{},{}]"); preview.current?.close(); }
        else setSaved(JSON.stringify([edited,markets,costs]));
        router.refresh();
      } catch { setNotice({ error: "The pricing request failed. Reload before retrying." }); }
    });
  }
  return <>
    <div className="admin-page-heading"><div><h1>Daily pricing</h1><p>Update only the rates that changed. Blank fields keep their current values. Customers never see your costs.</p></div>
      <button type="button" className="admin-primary" disabled={pending || !changes.length} onClick={()=>preview.current?.showModal()}>Publish prices</button></div>
    <AdminMetrics metrics={[
      {label:"Active packs",value:rows.filter(r=>r.available).length,description:"All saleable variants"},
      {label:"Updated for date",value:rows.filter(r=>r.available&&r.published).length,description:"Published effective prices"},
      { label: "Missing selling price", value: rows.filter((row) => row.available && row.current == null).length, description: date },
      { label: "Draft changes", value: changes.length, description: dirty ? "Unsaved changes" : "Saved draft" },
    ]} />
    <nav className="ops-tabs"><Link href="/admin/pricing" aria-current="page">Daily price editor</Link><Link href="/admin/pricing/history">Price history</Link></nav>
    <form id="pricing-schedule" className="admin-card ops-filter" action="/admin/pricing">
      <label>Effective date<input type="date" name="date" min={today} max={last} defaultValue={date} required /></label>
      <button className="admin-secondary" type="submit">Open date</button>
      <button type="button" className="admin-secondary" disabled={pending} onClick={() => {
        const source = selected.size ? rows.filter((row) => selected.has(row.id)) : rows;
        setEdited((old) => ({ ...old, ...Object.fromEntries(source.flatMap((row) => row.previous == null ? [] : [[row.id, String(row.previous / 100)]])) }));
      }}>Copy previous prices</button>
      <input ref={fileRef} className="admin-visually-hidden" aria-label="Import pricing CSV" disabled={pending} type="file" accept=".csv,text/csv" onChange={(event) => void importPrices(event.target.files?.[0])} />
      <button type="button" className="admin-secondary" disabled={pending} onClick={() => fileRef.current?.click()}>Import CSV</button>
      {belowCost>0&&<span className="ops-pill">{belowCost} below cost</span>}
    </form>
    <section className="admin-card catalog-admin-form admin-table-panel admin-pricing-workspace">
    <div className="catalog-admin-toolbar admin-table-toolbar">
      <label><span className="admin-visually-hidden">Search packs</span><input type="search" placeholder="Search product or SKU…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label><span className="admin-visually-hidden">Category</span><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
        <option value="">All categories</option>{categories.map((entry) => <option key={entry}>{entry}</option>)}
      </select></label>
      <label><span className="admin-visually-hidden">Price status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
        <option value="">All statuses</option><option value="due">Missing price</option><option value="changed">Draft changes</option><option value="unavailable">Unavailable</option>
      </select></label>
      <button type="button" className="admin-secondary" onClick={() => downloadCatalogCsv(`taazivo-prices-${date}.csv`, [
        ["sku","price_rupees","product","pack","previous_rupees","cost_rupees","available"],
        ...visible.map((row) => [row.sku, edited[row.id] ?? (row.current == null ? "" : row.current / 100),
          row.name,row.label,row.previous == null ? null : row.previous / 100,row.cost == null ? null : row.cost / 100,String(row.available)]),
      ])}>Export CSV</button>
    </div>
    {selected.size > 0 && <div className="catalog-admin-toolbar admin-table-toolbar">
      <label>Bulk price for selected packs (₹)<input inputMode="decimal" value={bulk} onChange={(event) => setBulk(event.target.value)} /></label>
      <button type="button" className="admin-secondary" disabled={pending} onClick={applyBulk}>Apply to {selected.size} selected</button>
    </div>}
    {todayMode && !unified && <p role="alert">Market and cost editing is unavailable. Refresh to reload pricing.</p>}
    {!todayMode && <p className="admin-caption">Future dates schedule selling prices. Edit market prices and costs in today’s editor.</p>}
    <div className="catalog-admin-scroll"><table className="catalog-admin-table catalog-pricing-table">
      <thead><tr><th><input type="checkbox" aria-label="Select packs on this page"
        checked={shown.length > 0 && shown.every(({ id }) => selected.has(id))}
        onChange={(event) => {
          const next = new Set(selected);
          shown.forEach(({ id }) => { if (event.target.checked) next.add(id); else next.delete(id); });
          setSelected(next);
        }} /></th><th>Product / pack</th><th>Previous</th><th>{date === today ? "Today" : "Effective date"}</th><th>New selling price (₹)</th>{todayMode && <th>Market price (₹)</th>}<th>Cost (private)</th><th>Change</th><th>Margin</th><th>Availability</th><th>Updated (IST)</th></tr></thead>
      <tbody>{shown.map((row) => {
        const price = edited[row.id] ? parsePaise(edited[row.id]!) ?? undefined : row.current;
        const difference = price != null && row.previous != null ? price - row.previous : null;
        const percent = difference != null && row.previous ? difference / row.previous * 100 : null;
        const cost = costs[row.id]?.trim() ? parsePaise(costs[row.id]!.trim()) : row.cost;
        const margin = price && cost != null ? (price - cost) / price * 100 : null;
        return <tr key={row.id}>
          <td><input type="checkbox" aria-label={`Select ${row.sku}`} checked={selected.has(row.id)} onChange={(event) => {
            const next = new Set(selected);
            if (event.currentTarget.checked) next.add(row.id); else next.delete(row.id);
            setSelected(next);
          }} /></td>
          <td><div className="pricing-product">{row.image && <img src={row.image} alt="" loading="lazy" />}<span><b>{row.name}</b><small>{row.label} · {row.sku}</small></span></div></td>
          <td>{rupees(row.previous)}</td><td>{rupees(row.current)}{row.published && date > today && <small>Scheduled</small>}</td>
          <td><input aria-label={`Price for ${row.sku}`} inputMode="decimal" value={edited[row.id] ?? ""} placeholder={rupees(row.current)} disabled={pending}
            onChange={(event) => setEdited((old) => ({ ...old, [row.id]: event.target.value }))} /></td>
          {todayMode && <td><input aria-label={`Market price for ${row.sku}`} inputMode="decimal" placeholder={rupees(row.market)}
            disabled={pending || row.market === undefined} value={markets[row.id] ?? ""}
            onChange={event => setMarkets(old => ({...old,[row.id]:event.target.value}))} /></td>}
          <td>{todayMode ? <input aria-label={`Private cost for ${row.sku}`} inputMode="decimal" placeholder={rupees(row.cost)}
            disabled={pending || row.market === undefined} value={costs[row.id] ?? ""}
            onChange={event => setCosts(old => ({...old,[row.id]:event.target.value}))} /> : rupees(row.cost)}</td>
          <td className={difference == null || difference === 0 ? "" : difference < 0 ? "pricing-drop" : "pricing-rise"}>
            {difference == null ? "—" : `${difference > 0 ? "+" : difference < 0 ? "−" : ""}${rupees(Math.abs(difference))}`}
            {percent != null && <small>{percent.toFixed(1)}%</small>}</td>
          <td>{margin == null ? "—" : `${margin.toFixed(1)}%`}{price != null && cost != null && <small>{rupees(price - cost)} / pack</small>}</td>
          <td><span className="admin-status-pill" data-active={row.available}>{row.available ? row.published ? "Priced" : row.current == null ? "Unpriced" : "Carried over" : "Unavailable"}</span></td>
          <td>{row.updated ? time.format(new Date(row.updated)) : "—"}</td>
        </tr>;
      })}</tbody>
    </table></div>
    {!visible.length && <p className="admin-table-empty">No selling packs match your filters.</p>}
    <div className="admin-table-footer">
      <span>{visible.length ? (selectedPage - 1) * pageSize + 1 : 0}–{Math.min(selectedPage * pageSize, visible.length)} of {visible.length} packs</span>
      <div className="cms-controls">
        <button className="admin-secondary" type="button" disabled={selectedPage === 1} onClick={() => setPage(selectedPage - 1)}>Previous</button>
        <span>{selectedPage} / {lastPage}</span>
        <button className="admin-secondary" type="button" disabled={selectedPage >= lastPage} onClick={() => setPage(selectedPage + 1)}>Next</button>
      </div>
    </div>
    </section>
    <div className="catalog-admin-toolbar admin-data-status">
      <button type="button" className="admin-secondary" onClick={() => submit(false)} disabled={pending || !dirty}>Save draft</button>
      <button type="button" className="admin-primary" disabled={pending || !changes.length} onClick={() => preview.current?.showModal()}>Review & publish</button>
    </div>
    <dialog ref={preview} className="admin-media-dialog" aria-label="Review price publication">
      <div className="admin-media-heading"><h2>Review price publication</h2><button className="admin-secondary" type="button" onClick={() => preview.current?.close()}>Close</button></div>
      <p>Effective date {date} IST.</p>
      <div className="catalog-admin-scroll admin-data-status"><table className="catalog-admin-table">
        <thead><tr><th>Product / pack</th><th>Current price</th><th>Selling price</th>{todayMode && <><th>Market price</th><th>Private cost</th></>}<th>Gross profit / pack</th></tr></thead>
        <tbody>{editedPrices.map((row) => <tr key={row.id}><td>{row.name} · {row.label}</td><td>{rupees(row.current)}</td>
          <td>{rupees(row.next)}</td>{todayMode && <><td>{rupees(row.nextMarket)}</td><td>{rupees(row.cost)}</td></>}<td>{row.next == null || row.cost == null ? "—" : rupees(row.next - row.cost)}</td></tr>)}</tbody>
      </table></div>
      {belowCost > 0 && <p className="admin-error">{belowCost} pack prices are below recorded cost.</p>}
      {dirty && <p>Confirm to save and publish these changes.</p>}
      {notice.error && <p className="admin-error" role="alert">{notice.error}</p>}
      <div className="admin-media-footer">
        <button className="admin-secondary" type="button" onClick={() => preview.current?.close()}>Back to pricing</button>
        <button type="button" className="admin-primary" disabled={pending || !changes.length} onClick={() => submit(true)}>
          {date === today ? "Publish today’s prices" : "Schedule saved prices"}
        </button>
      </div>
    </dialog>
    {notice.error && <p className="admin-error" role="alert">{notice.error}</p>}
    {notice.success && <p className="admin-success" role="status">{notice.success}</p>}
  </>;
}

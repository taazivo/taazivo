import Link from "next/link";
import { readAdminCatalog, readPriceHistory, requireCatalog, businessDay } from "@/lib/catalogAdmin";
import { indiaDateTime } from "@/lib/adminTime";
import { isCmsId } from "@/lib/cmsModel";
import { money } from "@/lib/storefrontCatalog";

export const metadata = { title: "Price history" };
export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ variant?: string; page?: string }> }) {
  const query = await searchParams;
  const variant = isCmsId(query.variant) ? query.variant : undefined;
  const page = /^\d{1,4}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const { auth } = await requireCatalog();
  const [catalog, history, audit] = await Promise.all([
    readAdminCatalog(auth), readPriceHistory(auth, variant, page),
    auth.from("taazivo_admin_audit").select("id,action,created_at,new_value")
      .in("action", ["prices_published", "prices_scheduled"]).order("created_at", { ascending: false }).limit(10),
  ]);
  const packs = new Map(catalog?.products.flatMap((product) => product.product_variants.map((pack) =>
    [pack.id, `${product.display_name || product.name} · ${pack.label} (${pack.sku})`] as const)));
  const today = businessDay();
  const href = (number: number) => `/admin/pricing/history?page=${number}${variant ? `&variant=${variant}` : ""}`;
  return <>
    <div className="admin-page-heading"><div><h1>Price history</h1><p>Published selling prices and upcoming scheduled prices.</p></div>
      <Link className="admin-secondary" href="/admin/pricing">Daily Pricing</Link></div>
    <form className="admin-card catalog-admin-toolbar">
      <label>Product pack<select name="variant" defaultValue={variant ?? ""}>
        <option value="">All packs</option>{[...packs].map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <button type="submit" className="admin-secondary">Filter</button>
    </form>
    <section className="admin-card">
      {history.error || !catalog ? <p role="alert">Price history could not be loaded.</p> : history.data.length ?
        <div className="catalog-admin-scroll"><table className="catalog-admin-table">
          <thead><tr><th>Effective date</th><th>Product / pack</th><th>Selling price</th><th>Status</th><th>Recorded (IST)</th></tr></thead>
          <tbody>{history.data.map((entry) => <tr key={`${entry.product_variant_id}/${entry.effective_on}`}>
            <td>{entry.effective_on}</td><td>{packs.get(entry.product_variant_id) ?? "Unavailable pack"}</td>
            <td>₹{money(entry.price_paise / 100)}</td><td>{entry.effective_on > today ? "Scheduled" : "Published"}</td>
            <td>{entry.created_at ? indiaDateTime(entry.created_at) : "—"}</td>
          </tr>)}</tbody>
        </table></div> : <p>No prices recorded for this selection.</p>}
      <div className="catalog-admin-toolbar">
        {page > 1 && <Link className="admin-secondary" href={href(page - 1)}>Previous</Link>}
        {(history.count ?? 0) > page * 50 && <Link className="admin-secondary" href={href(page + 1)}>Next</Link>}
      </div>
    </section>
    <section className="admin-card admin-data-status"><h2>Recent pricing activity</h2>
      {audit.error ? <p role="alert">Pricing activity could not be loaded.</p> : audit.data.length ?
        <ul>{audit.data.map((event) => <li key={event.id}>{event.action === "prices_published" ? "Published" : "Scheduled"} {event.new_value.entries?.length ?? 0} pack prices for {event.new_value.effective_on} · {indiaDateTime(event.created_at)} IST</li>)}</ul>
        : <p>No pricing publications recorded yet.</p>}
    </section>
  </>;
}

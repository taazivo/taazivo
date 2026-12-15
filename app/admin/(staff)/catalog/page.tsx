import Link from "next/link";
import { businessDay, readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { readCatalogOverview } from "@/lib/adminData";
import { money } from "@/lib/storefrontCatalog";
import { AdminMetrics } from "../../OperationSummary";

export const metadata = { title: "Catalog readiness" };

export default async function AdminCatalog({ searchParams }: { searchParams: Promise<{ q?: string; issues?: string; page?: string }> }) {
  const { auth, role, modules } = await requireCatalog();
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const term = search.toLowerCase();
  const filter = ["due", "media", "inactive"].includes(query.issues ?? "") ? query.issues! : "";
  const [catalog, overview, effective] = await Promise.all([
    readAdminCatalog(auth), readCatalogOverview(auth, role,modules),
    auth.from("taazivo_effective_prices").select("product_variant_id,price_paise,effective_on"),
  ]);
  if (!catalog || effective.error) return <p className="admin-error" role="alert">Catalog readiness could not be loaded.</p>;
  const date = businessDay();
  const categories = new Map(catalog.categories.map((category) => [category.id, category]));
  const prices = new Map(effective.data.map((price) => [price.product_variant_id, price]));
  const rows = catalog.products.map((product) => {
    const category = categories.get(product.category_id);
    const activePacks = product.product_variants.filter(({ is_active }) => is_active);
    const priceRows = activePacks.flatMap(({ id }) => { const price = prices.get(id); return price ? [price] : []; });
    const active = product.is_active && Boolean(category?.is_active);
    return {
      product, category,
      active,
      image: product.product_images.length > 0,
      due: active && activePacks.some(({ id }) => (prices.get(id)?.effective_on ?? "") < date),
      price: priceRows.length ? Math.min(...priceRows.map(({ price_paise }) => price_paise)) : null,
    };
  });
  const visible = rows.filter(({ product, category, due, image, active }) =>
    (filter === "due" ? due : filter === "media" ? !image : filter === "inactive" ? !active : true) &&
    [product.name, product.slug, product.display_name, category?.name].some((value) => value?.toLowerCase().includes(term)));
  const pageSize = 20;
  const lastPage = Math.max(1, Math.ceil(visible.length / pageSize));
  const page = typeof query.page === "string" && /^[1-9]\d{0,4}$/.test(query.page) ? Math.min(lastPage, Number(query.page)) : 1;
  const url = (issues: string, number = 1) => `?${new URLSearchParams({ issues, q: search, page: String(number) })}`;
  return <>
    <div className="admin-page-heading"><div><h1>Catalog readiness</h1><p>Find missing prices, images and inactive listings.</p></div>
      <Link className="admin-primary" href="/admin/pricing">Open daily pricing</Link></div>
    <AdminMetrics metrics={[
      { label: "Active products", value: overview?.active_products },
      { label: "Active packs", value: overview?.active_variants },
      { label: "Prices due", value: overview?.variants_due },
      { label: "Missing media", value: rows.filter(({ image }) => !image).length },
    ]} />
    <nav className="order-admin-tabs admin-data-status" aria-label="Catalog readiness filters">
      {[["", "All products"], ["due", "Prices due"], ["media", "Missing media"], ["inactive", "Inactive"]].map(([value, label]) =>
        <Link key={value} href={url(value)} aria-current={filter === value ? "page" : undefined}>{label}</Link>)}
    </nav>
    <section className="admin-card admin-table-panel">
      <form className="catalog-admin-toolbar admin-table-toolbar" action="/admin/catalog">
        <input type="hidden" name="issues" value={filter} />
        <label><span className="admin-visually-hidden">Search catalog readiness</span><input type="search" name="q" defaultValue={search} placeholder="Search product or category…" /></label>
        <button className="admin-secondary">Search</button>
      </form>
      <div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th>Product</th><th>Category</th><th>Packs</th><th>Effective price</th><th>Image</th><th>Status</th></tr></thead>
        <tbody>{visible.slice((page - 1) * pageSize, page * pageSize).map(({ product, category, due, image, active, price }) => <tr key={product.id}>
          <td><Link className="admin-text-link" href={`/admin/products/${product.id}`}>{product.display_name || product.name}</Link></td>
          <td>{category?.name ?? "—"}</td><td>{product.product_variants.length}</td><td>{price === null ? "—" : `₹${money(price / 100)}`}</td>
          <td>{image ? "Present" : "Missing"}</td><td><span className="admin-status-pill" data-active={active && !due}>{!active ? "Inactive" : due ? "Price due" : "Active"}</span></td>
        </tr>)}</tbody>
      </table></div>
      {!visible.length && <p className="admin-table-empty">No products match your filters.</p>}
      <div className="admin-table-footer"><span>{visible.length} products</span><div className="cms-controls">
        {page > 1 && <Link className="admin-secondary" href={url(filter, page - 1)}>Previous</Link>}
        <span>{page} / {lastPage}</span>
        {page < lastPage && <Link className="admin-secondary" href={url(filter, page + 1)}>Next</Link>}
      </div></div>
    </section>
  </>;
}

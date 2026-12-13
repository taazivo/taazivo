import Link from "next/link";
import { BadgeIndianRupee, Store, CalendarDays, Clock3, PackageCheck, ShoppingBasket } from "lucide-react";
import { requireAdmin, readBusinessSettings, readCatalogOverview } from "@/lib/adminData";
import { canEditWebsite, canManageOrders, canManageSettings, canReadCatalog } from "@/lib/adminPermissions";
import { indiaDateTime, nextOrderCutoff } from "@/lib/adminTime";
import { cmsDocuments } from "@/lib/cmsModel";
import { readPublicCatalog } from "@/lib/publicCatalogData";
import { readStorefrontProducts } from "@/lib/storefrontCatalog";
import { storefrontMedia } from "@/lib/storefrontMedia";
import { CutoffCountdown } from "../CutoffCountdown";

export default async function AdminOverview() {
  const { auth, role } = await requireAdmin();
  const [settings, catalog, publicCatalog, operations] = await Promise.all([
    readBusinessSettings(auth), readCatalogOverview(auth, role), readPublicCatalog().catch(() => null),
    canManageOrders(role) ? auth.rpc("taazivo_operations_summary") : null,
  ]);
  const productCount = publicCatalog ? readStorefrontProducts(publicCatalog.products).length : null;
  const now = Date.now();
  const deadline = settings ? nextOrderCutoff(now, settings.order_cutoff) : null;
  const stats=operations?.data as {today_orders:number;tomorrow_deliveries:number;cod_today_paise:number}|null;
  const metrics = [
    ...(canManageOrders(role) ? [
      { Icon: ShoppingBasket, label: "Today’s orders", value: stats?.today_orders ?? null, description: "Orders received today" },
      { Icon: CalendarDays, label: "Tomorrow’s deliveries", value: stats?.tomorrow_deliveries ?? null, description: "Scheduled for tomorrow" },
      { Icon: BadgeIndianRupee, label: "Payments collected today (₹)", value: stats ? stats.cod_today_paise/100 : null, description: "Confirmed COD and reconciled UPI receipts" },
    ] : []),
    { Icon: Store, label: "Products in Shop", value: productCount,
      description: publicCatalog ? "Active products with a selling price in Supabase" : "Catalog unavailable" },
  ];

  return <>
    <div className="admin-page-heading">
      <div><h1>Operations overview</h1><p>Review the order cutoff and current catalog status.</p></div>
      <time dateTime={new Date(now).toISOString()}>{indiaDateTime(now)} IST</time>
    </div>
    <section className="admin-metrics" aria-label="Business metrics">
      {metrics.map(({ Icon, label, value, description }) => <article className="admin-card admin-metric" key={label}>
        <div className="admin-metric-icon"><Icon aria-hidden="true" /></div>
        <p>{label}</p><strong>{value === null ? <span aria-label="Unavailable">—</span> : value.toLocaleString("en-IN")}</strong>
        <small>{description}</small>
      </article>)}
    </section>

    <div className="admin-overview-grid">
      <section className="admin-card admin-cutoff">
        <h2><Clock3 aria-hidden="true" /> Order cutoff</h2>
        {deadline !== null ? <>
          <CutoffCountdown serverNow={now} deadline={deadline} />
          <p>Next cutoff <strong>{indiaDateTime(deadline)} IST</strong></p>
        </> : <p role="alert">Business settings are currently unavailable.</p>}
        {canManageSettings(role) && <Link className="admin-text-link" href="/admin/settings">Manage cutoff</Link>}
      </section>
      {canReadCatalog(role) && <section className="admin-card">
        <h2><PackageCheck aria-hidden="true" /> Pricing readiness</h2>
        {catalog ? <dl className="admin-stat-list">
          <div><dt>Active variants</dt><dd>{catalog.active_variants}</dd></div>
          <div><dt>Variants with an effective price</dt><dd>{catalog.priced_variants}</dd></div>
          <div><dt>Variants due for a daily price update</dt><dd>{catalog.variants_due}</dd></div>
        </dl> : <p role="alert">Catalog data could not be loaded.</p>}
        <Link className="admin-text-link" href="/admin/catalog">View catalog status</Link>
      </section>}
    </div>
    {canEditWebsite(role) && <section className="admin-card admin-data-status">
      <h2>Taazivo storefront</h2>
      <p>{cmsDocuments.length} website editors and {storefrontMedia.length} storefront images.</p>
      <div className="cms-controls">
        <Link className="admin-secondary" href="/admin/website">Edit website</Link>
        <Link className="admin-secondary" href="/admin/website/media">Browse images</Link>
        <Link className="admin-secondary" href="/shop">Open Shop</Link>
      </div>
    </section>}
    {canManageOrders(role)&&<section className="admin-card admin-data-status">
      <h2>Orders and delivery</h2>
      <div className="cms-controls"><Link className="admin-secondary" href="/admin/orders">View orders</Link>
        <Link className="admin-secondary" href="/admin/delivery-batches">Delivery batches</Link>
        <Link className="admin-secondary" href="/admin/delivery-zones">Delivery zones</Link></div>
    </section>}
  </>;
}

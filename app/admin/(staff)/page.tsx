import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { requireAdmin, readBusinessSettings, readCatalogOverview } from "@/lib/adminData";
import { readScheduledOperations } from "@/lib/adminOperations";
import { canEditWebsite, canManageFinance, canManageOrders, canManageProcurement, canManageSettings, canPackOrders, canReadCatalog } from "@/lib/adminPermissions";
import { indiaDateTime, nextOrderCutoff } from "@/lib/adminTime";
import { businessDay } from "@/lib/catalogAdmin";
import { readZones } from "@/lib/orderData";
import { money } from "@/lib/storefrontCatalog";
import { CutoffCountdown } from "../CutoffCountdown";
import { AdminMetrics, CollectionTrend, DeliveryAreas, DeliveryProgress } from "../OperationSummary";

const dayInMs = 86_400_000;
const trendDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" });

export default async function AdminOverview() {
  const { auth, role } = await requireAdmin();
  const managesOrders = canManageOrders(role);
  const seesFinance = canManageFinance(role);
  const now = Date.now();
  const today = businessDay(new Date(now));
  const tomorrow = businessDay(new Date(now + dayInMs));
  const weekStart = businessDay(new Date(now - dayInMs * 6));

  const [settings, catalog, summary, scheduled, zones, todayReport, weekReport, newOrders] = await Promise.all([
    readBusinessSettings(auth),
    readCatalogOverview(auth, role),
    managesOrders ? auth.rpc("taazivo_operations_summary") : null,
    managesOrders ? readScheduledOperations(auth, tomorrow) : null,
    managesOrders ? readZones(auth) : null,
    seesFinance ? auth.rpc("taazivo_finance_report", { p_from: today, p_to: today, p_period: "day" }) : null,
    seesFinance ? auth.rpc("taazivo_finance_report", { p_from: weekStart, p_to: today, p_period: "day" }) : null,
    managesOrders ? auth.from("taazivo_orders").select("id", { count: "exact", head: true }).eq("status", "new") : null,
  ]);

  const deadline = settings ? nextOrderCutoff(now, settings.order_cutoff) : null;
  const stats = summary?.data as { today_orders: number; tomorrow_deliveries: number; cod_today_paise: number } | null | undefined;
  const report = todayReport?.data as { delivered_produce: number; estimated_cogs: number | null; receipts: number } | null | undefined;
  const grossProfit = report && report.estimated_cogs !== null ? report.delivered_produce - report.estimated_cogs : null;
  const periods = weekReport?.data?.periods as { period: string; receipts: number }[] | undefined;
  const dailyReceipts = new Map(periods?.map(({ period, receipts }) => [period, receipts]));
  const trend = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now - (6 - index) * dayInMs);
    return { label: trendDay.format(day), amount: dailyReceipts.get(businessDay(day)) ?? 0 };
  });
  const metrics = [
    ...(managesOrders ? [
      { label: "Orders today", value: stats?.today_orders, description: "Received today, excluding cancellations" },
      { label: "Tomorrow’s deliveries", value: stats?.tomorrow_deliveries, description: scheduled ? `${scheduled.zones.size} confirmed delivery areas` : undefined },
      { label: "Collected payments", value: report ? `₹${money(report.receipts / 100)}` : stats ? `₹${money(stats.cod_today_paise / 100)}` : null, description: "Today’s collections" },
    ] : []),
    ...(seesFinance ? [{ label: "Est. produce gross profit", value: grossProfit === null ? null : `₹${money(grossProfit / 100)}`,
      description: grossProfit === null ? "Requires cost for all delivered packs" : "Today’s delivered produce at current recorded costs" }] : []),
    ...(!managesOrders && catalog ? [{ label: "Active variants", value: catalog.active_variants },
      { label: "Variants with a selling price", value: catalog.priced_variants }] : []),
  ];
  const priorities = [
    ...(canReadCatalog(role) ? [{ label: "Prices due", count: catalog?.variants_due, href: "/admin/pricing" }] : []),
    ...(managesOrders ? [
      { label: "New orders", count: newOrders?.count, href: "/admin/orders?status=new" },
      { label: "Tomorrow’s packing", count: scheduled?.readyToPack, href: `/admin/packing?day=${tomorrow}` },
      { label: "Unassigned for tomorrow", count: scheduled?.unassigned, href: `/admin/area-orders?delivery=${tomorrow}` },
    ] : []),
  ];
  const actions = [
    ...(canReadCatalog(role) ? [{ title: "Update prices", href: "/admin/pricing" }] : []),
    ...(managesOrders ? [{ title: "View new orders", href: "/admin/orders?status=new" }] : []),
    ...(canManageProcurement(role) ? [{ title: "Purchase list", href: `/admin/procurement?day=${tomorrow}` }] : []),
    ...(canPackOrders(role) && !managesOrders ? [{ title: "Packing queue", href: `/admin/packing?day=${tomorrow}` }] : []),
    ...(managesOrders ? [{ title: "Plan deliveries", href: `/admin/area-orders?delivery=${tomorrow}` }] : []),
    ...(canEditWebsite(role) ? [{ title: "Open Website CMS", href: "/admin/website" }] : []),
  ];

  return <div className="admin-dashboard">
    <div className="admin-page-heading">
      <div><h1>Business overview</h1><p>Today’s business and tomorrow’s deliveries.</p></div>
      {actions.length > 0 && <a className="admin-primary" href="#admin-quick-actions">Quick actions <Plus aria-hidden="true" /></a>}
    </div>
    {metrics.length > 0 && <AdminMetrics metrics={metrics} />}
    <div className="admin-dashboard-top">
      <section className="admin-card admin-cutoff-panel">
        <h2>Daily order cutoff</h2>
        {deadline !== null ? <>
          <CutoffCountdown serverNow={now} deadline={deadline} />
          <p>Next cutoff <strong>{indiaDateTime(deadline)} IST</strong></p>
        </> : <p role="status">Cutoff is currently unavailable.</p>}
        {managesOrders ? <Link className="admin-secondary" href="/admin/fulfillment">Open operations <ArrowUpRight aria-hidden="true" /></Link> :
          canManageSettings(role) && <Link className="admin-secondary" href="/admin/settings">Manage cutoff</Link>}
      </section>
      {seesFinance && <section className="admin-card">
        <h2>Collections trend</h2><p>Last 7 days</p>
        {periods ? <CollectionTrend days={trend} /> : <p role="status">Payment history is unavailable.</p>}
      </section>}
      {priorities.length > 0 && <section className="admin-card">
        <h2>Today’s priorities</h2>
        <ul className="admin-priorities">{priorities.map(({ label, count, href }) => <li key={label}>
          <Link href={href}>{label}<span data-attention={!!count}>{count ?? "—"}</span></Link>
        </li>)}</ul>
      </section>}
    </div>
    {managesOrders && <div className="admin-dashboard-delivery">
      <section className="admin-card">
        <h2>Tomorrow’s fulfillment</h2>
        {scheduled ? <DeliveryProgress operations={scheduled} /> : <p role="status">Fulfillment data is unavailable.</p>}
        <Link className="admin-text-link" href={`/admin/fulfillment?day=${tomorrow}`}>View daily operations</Link>
      </section>
      <section className="admin-card">
        <h2>Area-wise deliveries</h2><p>Tomorrow’s confirmed orders</p>
        {scheduled && zones?.data ? <DeliveryAreas operations={scheduled} zones={zones.data} day={tomorrow} /> :
          <p role="status">Delivery areas are unavailable.</p>}
      </section>
    </div>}
    {actions.length > 0 && <section className="admin-card admin-dashboard-actions" id="admin-quick-actions">
      <h2>Quick actions</h2>
      <div>{actions.map(({ title, href }, i) => <Link className={i === 0 ? "admin-primary" : "admin-secondary"} href={href} key={href}>{title}</Link>)}</div>
    </section>}
  </div>;
}

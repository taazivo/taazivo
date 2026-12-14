import Link from "next/link";
import { readScheduledOperations } from "@/lib/adminOperations";
import { businessDay } from "@/lib/catalogAdmin";
import { isoDay, readZones, requireOrders } from "@/lib/orderData";
import { deliveryDate } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { canManageProcurement } from "@/lib/adminPermissions";
import { AdminMetrics, DeliveryAreas, DeliveryProgress } from "../../OperationSummary";

export const metadata = { title: "Daily operations" };

export default async function FulfillmentPage({ searchParams }: {
  searchParams: Promise<{ day?: string }>;
}) {
  const { auth, role } = await requireOrders();
  const { day: requestedDay } = await searchParams;
  const day = isoDay(requestedDay) ?? businessDay(new Date(Date.now() + 86_400_000));
  const [operations, zones] = await Promise.all([readScheduledOperations(auth, day), readZones(auth)]);
  const managesProcurement = canManageProcurement(role);
  const links = [
    { label: "Orders", href: `/admin/orders?delivery=${day}` },
    { label: "Delivery batches", href: `/admin/delivery-batches?day=${day}` },
    ...(managesProcurement ? [{ label: "Procurement", href: `/admin/procurement?day=${day}` }] : []),
    { label: "Packing", href: `/admin/packing?day=${day}` },
    { label: "Dispatch", href: `/admin/dispatch?day=${day}` },
    { label: "Area planning", href: `/admin/area-orders?delivery=${day}` },
  ];

  return <div className="admin-dashboard">
    <div className="admin-page-heading">
      <div><h1>Daily operations center</h1><p>{deliveryDate(day)}</p></div>
      <Link className="admin-primary" href={`/admin/delivery-batches?day=${day}`}>Manage delivery batches</Link>
    </div>
    <form className="admin-card catalog-admin-toolbar">
      <label>Delivery date<input name="day" type="date" defaultValue={day} required /></label>
      <button className="admin-secondary">Apply date</button>
    </form>
    <nav aria-label="Fulfillment workspaces" className="order-admin-tabs admin-data-status">
      {links.map(({ label, href }) => <Link key={href} href={href}>{label}</Link>)}
    </nav>
    {!operations ? <p role="alert">Fulfillment data could not be loaded. Try refreshing this page.</p> : <>
      <AdminMetrics metrics={[
        { label: "Confirmed orders", value: operations.confirmed, description: "Orders scheduled for this date" },
        { label: "Packed", value: operations.packed, description: `${operations.readyToPack} ready to pack` },
        { label: "Dispatched", value: operations.dispatched, description: `${operations.delivered} delivered` },
        { label: "Payment due", value: `₹${money(operations.pendingPaise / 100)}`, description: "Pending on confirmed orders still in progress" },
      ]} />
      <div className="admin-dashboard-delivery">
        <section className="admin-card"><h2>Batch progress</h2><DeliveryProgress operations={operations} /></section>
        <section className="admin-card"><h2>Delivery areas</h2>
          {zones.data ? <DeliveryAreas operations={operations} zones={zones.data} day={day} /> : <p role="status">Delivery area data is unavailable.</p>}
        </section>
      </div>
      <section className="admin-card admin-data-status">
        <h2>Tasks requiring attention</h2>
        <ul className="admin-priorities">{[
          { label: "Confirm orders", count: operations.awaitingConfirmation, href: `/admin/orders?delivery=${day}&status=new` },
          ...(managesProcurement ? [{ label: "Prepare procurement", count: operations.awaitingProcurement, href: `/admin/procurement?day=${day}` }] : []),
          { label: "Complete packing", count: operations.readyToPack, href: `/admin/packing?day=${day}` },
          { label: "Assign delivery agents", count: operations.unassigned, href: `/admin/area-orders?delivery=${day}` },
        ].map(({ label, count, href }) => <li key={label}><Link href={href}>{label}<span data-attention={count > 0}>{count}</span></Link></li>)}</ul>
      </section>
    </>}
  </div>;
}

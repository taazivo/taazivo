import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminMetrics } from "../../../OperationSummary";
import { isCmsId } from "@/lib/cmsModel";
import { requireOrders } from "@/lib/orderData";
import { addressText, orderStatuses, type Order } from "@/lib/orderModel";
import { indiaDateTime } from "@/lib/adminTime";
import { money } from "@/lib/storefrontCatalog";

export const metadata = { title: "Customer profile" };
type CustomerOrder = Pick<Order, "id" | "order_number" | "created_at" | "delivery_date" | "status" | "total_paise" | "address_snapshot">;

export default async function CustomerProfile({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { auth } = await requireOrders();
  const { id } = await params;
  if (!isCmsId(id)) notFound();
  const { page: requestedPage } = await searchParams;
  const page = typeof requestedPage === "string" && /^[1-9][0-9]{0,4}$/.test(requestedPage) ? Number(requestedPage) : 1;
  const size = 25;
  const orders = auth.from("taazivo_orders").select("id,order_number,created_at,delivery_date,status,total_paise,address_snapshot", { count: "exact" })
    .eq("customer_id", id).order("created_at", { ascending: false }).order("id").range((page - 1) * size, page * size - 1).returns<CustomerOrder[]>();
  const latest = auth.from("taazivo_orders").select("created_at,address_snapshot").eq("customer_id", id)
    .order("created_at", { ascending: false }).order("id").limit(1)
    .maybeSingle<Pick<CustomerOrder, "address_snapshot" | "created_at">>();
  const delivered = auth.from("taazivo_orders").select("id", { count: "exact", head: true }).eq("customer_id", id)
    .in("status", ["delivered", "replacement_requested"]);
  const [orderPage, profile, completed] = await Promise.all([orders, latest, delivered]);
  if (orderPage.error || profile.error || completed.error) return <p role="alert">Customer history could not be loaded.</p>;
  if (!profile.data) notFound();
  const address = profile.data.address_snapshot;
  return <>
    <Link className="cms-back" href="/admin/customers">← Customers</Link>
    <div className="admin-page-heading"><div><h1>{address.full_name}</h1><p>Order history and latest delivery details.</p></div></div>
    <AdminMetrics metrics={[
      { label: "Orders", value: orderPage.count },
      { label: "Completed deliveries", value: completed.count },
      { label: "Latest order", value: indiaDateTime(profile.data.created_at) },
    ]} />
    <section className="admin-card admin-data-status">
      <h2>Latest order address</h2><p>{addressText(address)}</p>
      {address.phone && <p>{address.phone}</p>}
    </section>
    <section className="admin-card catalog-admin-scroll admin-data-status">
      <h2>Orders</h2>
      {orderPage.data.length ? <table className="catalog-admin-table">
        <thead><tr><th>Order</th><th>Delivery date</th><th>Locality</th><th>Status</th><th>Total</th></tr></thead>
        <tbody>{orderPage.data.map((order) => <tr key={order.id}>
          <td><Link className="admin-text-link" href={`/admin/orders/${order.id}`}>{order.order_number}</Link></td>
          <td>{order.delivery_date}</td><td>{order.address_snapshot.locality}</td>
          <td>{orderStatuses[order.status]}</td><td>₹{money(order.total_paise / 100)}</td>
        </tr>)}</tbody>
      </table> : <p>No orders on this page.</p>}
      <nav className="catalog-admin-toolbar admin-data-status" aria-label="Order history pages">
        {page > 1 && <Link className="admin-secondary" href={`?page=${page - 1}`}>Previous</Link>}
        {(orderPage.count ?? 0) > page * size && <Link className="admin-secondary" href={`?page=${page + 1}`}>Next</Link>}
      </nav>
    </section>
  </>;
}

import Link from "next/link";
import { AdminMetrics } from "../../OperationSummary";
import { readZones, requireOrders } from "@/lib/orderData";
import { indiaDateTime } from "@/lib/adminTime";
import { money } from "@/lib/storefrontCatalog";
import type { AddressSnapshot } from "@/lib/orderModel";
import { isCmsId } from "@/lib/cmsModel";

export const metadata = { title: "Customers" };

type CustomerOrder = {
  id: string;
  customer_id: string;
  zone_id: string;
  address_snapshot: Pick<AddressSnapshot, "full_name" | "phone" | "locality" | "pin">;
  total_paise: number;
  created_at: string;
  status: string;
};

export default async function CustomersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; zone?: string; page?: string }>;
}) {
  const { auth } = await requireOrders();
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const zone = isCmsId(params.zone) ? params.zone : "";
  const zones = await readZones(auth);
  const customers = new Map<string, { latest: CustomerOrder; orders: number; spent: number }>();
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await auth.from("taazivo_orders")
      .select("id,customer_id,zone_id,address_snapshot,created_at,total_paise,status")
      .not("customer_id", "is", null).neq("status", "cancelled")
      .order("created_at", { ascending: false }).order("id")
      .range(offset, offset + pageSize - 1).returns<CustomerOrder[]>();
    if (error) return <p role="alert">Could not load customers from order history.</p>;
    for (const order of data) {
      const customer = customers.get(order.customer_id) ?? { latest: order, orders: 0, spent: 0 };
      customer.orders++;
      if (order.status === "delivered" || order.status === "replacement_requested") customer.spent += order.total_paise;
      customers.set(order.customer_id, customer);
    }
    if (data.length < pageSize) break;
  }
  const zoneNames = new Map(zones.data?.map(({ id, name }) => [id, name]));
  const normalized = search.toLowerCase();
  const results = [...customers.values()].filter(({ latest }) =>
    (!zone || latest.zone_id === zone) &&
    (!normalized || [latest.address_snapshot.full_name, latest.address_snapshot.phone, latest.address_snapshot.locality, latest.address_snapshot.pin]
      .some((value) => value?.toLowerCase().includes(normalized))));
  const rowsPerPage = 35;
  const pageCount = Math.max(1, Math.ceil(results.length / rowsPerPage));
  const page = typeof params.page === "string" && /^[1-9][0-9]{0,5}$/.test(params.page) ? Math.min(Number(params.page), pageCount) : 1;
  const visible = results.slice((page - 1) * rowsPerPage, page * rowsPerPage);
  const pageHref = (number: number) => `?${new URLSearchParams({ q: search, zone, page: String(number) })}`;

  return <>
    <div className="admin-page-heading"><div><h1>Customers</h1><p>Customer activity and delivery areas from order history.</p></div></div>
    <AdminMetrics metrics={[
      { label: "Customers with orders", value: results.length },
      { label: "Repeat buyers", value: results.filter(({ orders }) => orders > 1).length },
      { label: "Latest delivery areas", value: new Set(results.map(({ latest }) => latest.zone_id)).size },
    ]} />
    <form className="admin-card catalog-admin-toolbar admin-data-status" method="get" action="/admin/customers" key={`${search}:${zone}`}>
      <label>Search customers<input name="q" type="search" defaultValue={search} maxLength={100} placeholder="Name, phone, locality or PIN" /></label>
      <label>Latest delivery area<select name="zone" defaultValue={zone}><option value="">All zones</option>
        {zones.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <button className="admin-primary">Filter</button>
    </form>
    <section className="admin-card catalog-admin-scroll admin-data-status">
      <h2>Customer directory</h2>
      {results.length ? <table className="catalog-admin-table">
        <thead><tr><th>Customer</th><th>Locality</th><th>PIN code</th><th>Orders</th><th>Delivered value</th><th>Latest order</th></tr></thead>
        <tbody>{visible.map(({ latest, orders, spent }) => <tr key={latest.customer_id}>
          <td><Link className="admin-text-link" href={`/admin/customers/${latest.customer_id}`}>{latest.address_snapshot.full_name}</Link><small>{latest.address_snapshot.phone}</small></td>
          <td>{latest.address_snapshot.locality || zoneNames.get(latest.zone_id) || "—"}</td>
          <td>{latest.address_snapshot.pin}</td>
          <td>{orders}</td><td>₹{money(spent / 100)}</td>
          <td><Link className="admin-text-link" href={`/admin/orders/${latest.id}`}>{indiaDateTime(latest.created_at)} IST</Link></td>
        </tr>)}</tbody>
      </table> : <p>No customers match this selection.</p>}
      {pageCount > 1 && <nav className="catalog-admin-toolbar admin-data-status" aria-label="Customer pages">
        {page > 1 && <Link className="admin-secondary" href={pageHref(page - 1)}>Previous</Link>}
        <span>Page {page} of {pageCount}</span>
        {page < pageCount && <Link className="admin-secondary" href={pageHref(page + 1)}>Next</Link>}
      </nav>}
    </section>
  </>;
}

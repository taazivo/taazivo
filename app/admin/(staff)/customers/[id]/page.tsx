import {Phase6Form} from "@/components/Phase6Form";
import {addCustomerNote} from "../../../orderActions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrders } from "@/lib/orderData";
import { directory, pageOf } from "@/lib/customerDirectory";
import { addressText,orderStatuses,type Order } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { indiaDateTime } from "@/lib/adminTime";
import { isCmsId } from "@/lib/cmsModel";
import { AdminMetrics } from "../../../OperationSummary";

export default async function CustomerProfile({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){
  const {auth}=await requireOrders();
  const {id}=await params;
  if(!isCmsId(id))notFound();
  const page=pageOf((await searchParams).page);
  const [data,orders]=await Promise.all([directory(auth,{},id),auth.from("taazivo_orders")
    .select("id,order_number,created_at,payment_status,status,total_paise",{count:"exact"}).eq("customer_id",id)
    .order("created_at",{ascending:false}).range((page-1)*10,page*10-1).returns<Order[]>()]);
  if(!data||orders.error)return <p role="alert">Customer details could not be loaded.</p>;
  const c=data.rows[0];
  if(!c)notFound();
  const notes=data.source === "orders" ? null : await auth.from("taazivo_customer_notes").select("id,body,created_at").eq("customer_id",id).order("created_at",{ascending:false}).limit(25);
  return <>
    <div className="admin-page-heading"><div><h1>{c.name}</h1><p>Customer {c.id.slice(0,8)} {c.created_at&&"• Registered "+indiaDateTime(c.created_at)}</p></div>
      <a href="#history" className="admin-primary">View orders</a></div>
    <AdminMetrics metrics={[
      {label:"Paid orders",value:c.orders,description:"Verified payments"},
      {label:"Delivered value",value:"₹"+money(c.delivered/100),description:"Delivered orders"},
      ...(data.source === "orders" ? [] : [{label:"Saved addresses",value:data.addresses.length,description:"Customer account"}]),
      ...(data.tickets?[{label:"Support requests",value:data.tickets.filter(t=>["open","in_progress"].includes(t.status)).length,description:"Open tickets"}]:[])
    ]}/>
    <div className="ops-pair">
      <section className="admin-card"><h2>Contact & saved addresses</h2><p>{c.name} · {c.phone}</p>
        {data.addresses.map(a=><div key={a.id} className="ops-block"><b>{a.kind}{a.is_default?" • Default":""}</b><p>{addressText(a)}</p></div>)}
        {data.source === "orders" ? <p>Latest order · {c.locality} {c.pin}</p> : !data.addresses.length&&<p>No saved addresses.</p>}</section>
      {data.tickets&&<section className="admin-card"><h2>Account support</h2>
        {data.tickets.map(t=><Link className="ops-priority" href={"/admin/support/"+t.id} key={t.id}>{t.category} • {t.status} →</Link>)}
        {!data.tickets.length&&<p>No support requests.</p>}</section>}
    </div>
    {notes && !notes.error && <details className="admin-card ops-block"><summary>Internal notes</summary>
      <Phase6Form action={addCustomerNote.bind(null,id)} requestKey className="phase-fields" label="Save internal note">
        <label>Staff only<textarea name="body" required maxLength={1200} rows={2}/></label>
      </Phase6Form>
      {notes.data.map(n=><article key={n.id}><small>{indiaDateTime(n.created_at)} IST</small><p>{n.body}</p></article>)}
    </details>}
    {notes?.error && <p role="alert">Internal notes unavailable.</p>}
    <section className="admin-card ops-block" id="history"><h2>Order history</h2>
      <div className="catalog-admin-scroll"><table><thead><tr>{["Order","Date","Payment","Status","Total",""].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{orders.data.map(o=><tr key={o.id}><td>{o.order_number}</td><td>{indiaDateTime(o.created_at)}</td><td>{o.payment_status}</td>
        <td>{orderStatuses[o.status]}</td><td>₹{money(o.total_paise/100)}</td><td><Link href={"/admin/orders/"+o.id}>View →</Link></td></tr>)}</tbody></table></div>
      {!orders.data.length&&<p>No orders on this page.</p>}
      <nav className="admin-table-footer">{page>1&&<Link href={"?page="+(page-1)}>Previous</Link>}{page*10<(orders.count??c.orders)&&<Link href={"?page="+(page+1)}>Next</Link>}</nav>
    </section>
  </>;
}

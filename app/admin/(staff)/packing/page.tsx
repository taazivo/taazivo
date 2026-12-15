import { AdminMetrics } from "../../OperationSummary";
import Link from "next/link";
import { notFound } from "next/navigation";
import { businessDay } from "@/lib/catalogAdmin";
import { isCmsId } from "@/lib/cmsModel";
import { isoDay } from "@/lib/orderData";
import { canManageOrders } from "@/lib/adminPermissions";
import { readPacking,requireFulfillment } from "@/lib/fulfillmentData";
import { orderStatuses } from "@/lib/orderModel";
import { PackingChecklist,ShortageApproval } from "../../FulfillmentForms";
import { PrintSheet } from "../../OrderForms";

export const metadata={title:"Packing"};
export default async function PackingPage({searchParams}:{searchParams:Promise<{day?:string;order?:string;print?:string;q?:string;locality?:string;stage?:string}>}) {
  const {auth,role,modules}=await requireFulfillment("packing");
  const query=await searchParams;
  const day=isoDay(query.day)??businessDay(new Date(Date.now()+86400000));
  const orderId=isCmsId(query.order)?query.order:undefined;
  const {data,error}=await readPacking(auth,day,orderId);
  if(error)return <p role="alert">Packing orders could not be loaded.</p>;
  if(orderId) {
    const order=data[0];
    if(!order)notFound();
    const print=query.print==="label";
    const issues=order.lines.filter((line)=>!line.approved&&line.issue&&line.quality!=="pending"&&line.packed_quantity!==null&&line.packed_quantity<line.quantity);
    return <>
      <Link className="cms-back order-no-print" href={`/admin/packing?day=${order.delivery_date}`}>← Packing queue</Link>
      <div className="admin-page-heading"><div><h1>{print?"Packing label":"Pack order "+order.order_number}</h1>
        <p>{orderStatuses[order.status]} · {order.delivery_date} · {order.delivery_slot}</p></div>
      {print?<PrintSheet label="Print order label"/>:<Link className="admin-secondary" href={`?order=${orderId}&print=label`}>Order label</Link>}</div>
      <section className="admin-card fulfill-label">
        {print&&<h2>{order.order_number}</h2>}<p><b>{order.customer_name}</b></p>
        <p>{order.zone_name} · {order.locality} · {order.pin} · {order.lines.length} items · Prepaid</p>
        {print&&<p>{order.lines.reduce((sum,line)=>sum+(line.packed_quantity??0),0)} packs checked</p>}
      </section>
      {!print&&<div className="admin-data-status">
        {order.status==="ready_for_packing"?<PackingChecklist order={order}/>:<section className="admin-card catalog-admin-scroll">
          <table className="catalog-admin-table"><thead><tr><th>Product</th><th>Pack</th><th>Requested</th><th>Packed</th><th>Quality check</th></tr></thead>
            <tbody>{order.lines.map((line)=><tr key={line.variant_id}><td>{line.product_name}</td><td>{line.pack_label}</td><td>{line.quantity}</td><td>{line.packed_quantity??"—"}</td><td>{line.quality}</td></tr>)}</tbody>
          </table></section>}
        {issues.length>0&&<section className="admin-card catalog-admin-form admin-data-status"><h2>Shortage resolution</h2><p>Approval reduces the order total. Reconcile the difference in Refunds after packing.</p>
          {canManageOrders(role,modules)?issues.map((line)=><ShortageApproval key={line.variant_id} order={order.id} line={line}/>):
            <p>An Order Manager must approve the quantity adjustment before packing can complete.</p>}
        </section>}
      </div>}
    </>;
  }
  const stage=(o:typeof data[number])=>o.status!=="ready_for_packing"?"Packed":o.lines.some(l=>!l.approved&&l.quality!=="pending"&&(l.packed_quantity??0)<l.quantity)?"Shortage":o.lines.some(l=>l.packed_quantity!==null)?"In progress":"Ready";
  const term=String(query.q??"").trim().toLowerCase();
  const stages=["Ready","In progress","Packed","Shortage"];
  const rows=data.filter(o=>(!query.stage||stage(o)===query.stage)&&(!query.locality||o.locality===query.locality)&&
    [o.order_number,o.customer_name,o.locality,o.zone_name].some(s=>s?.toLowerCase().includes(term)));
  return <>
    <div className="admin-page-heading"><div><h1>Packing</h1><p>Pack paid orders by area, record actual quantities and quality.</p></div><PrintSheet label="Print packing slips"/></div>
    <AdminMetrics metrics={stages.map((key,i)=>({label:["Ready to pack","In packing","Packed","Shortages"][i],value:data.filter(o=>stage(o)===key).length,description:["Paid and queued","Checklists open","Ready for dispatch","Needs resolution"][i]}))}/>
    <form className="admin-card ops-filter order-no-print">
      <input name="q" type="search" aria-label="Order or customer" defaultValue={term} placeholder="Search order or customer"/>
      <input type="date" aria-label="Delivery date" name="day" defaultValue={day} required/>
      <select name="locality" aria-label="Locality" defaultValue={query.locality}><option value="">All localities</option>{[...new Set(data.map(o=>o.locality))].map(l=><option key={l}>{l}</option>)}</select>
      <select name="stage" aria-label="Packing status" defaultValue={query.stage}><option value="">All packing status</option>{stages.map(s=><option key={s}>{s}</option>)}</select>
      <button className="admin-secondary">Filters</button>
    </form>
    <section className="admin-card ops-block catalog-admin-scroll order-no-print"><h2>Packing queue</h2>
      <table className="catalog-admin-table"><thead><tr><th>Order / customer</th><th>Locality</th><th>Items</th><th>Packing progress</th><th>Quality</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{rows.map(o=><tr key={o.id}><td><Link className="admin-text-link" href={`?order=${o.id}`}>{o.order_number}</Link><small>{o.customer_name}</small></td>
        <td>{o.locality}<small>{o.zone_name} · {o.delivery_slot}</small></td><td>{o.lines.length}</td>
        <td>{o.lines.reduce((sum,l)=>sum+(l.packed_quantity??0),0)} / {o.lines.reduce((sum,l)=>sum+l.quantity,0)} packs</td>
        <td>{o.lines.some(l=>l.quality==="rejected")?"Issue":o.lines.every(l=>l.quality==="passed")?"Passed":"Pending"}</td>
        <td><span className="ops-pill">{stage(o)}</span></td><td><Link className="admin-text-link" href={`?order=${o.id}`}>{stage(o)==="Ready"?"Pack":stage(o)==="Packed"?"View":stage(o)==="Shortage"?"Resolve":"Continue"} →</Link></td></tr>)}</tbody></table>
      {!rows.length&&<p>No matching orders for this date.</p>}
    </section>
    <div className="ops-slips">{rows.map(o=><article key={o.id}><h2>{o.order_number} · {o.customer_name}</h2><p>{day} · {o.delivery_slot} · {o.locality} · {o.zone_name}</p>
      {o.lines.map(l=><p key={l.variant_id}>□ {l.product_name} · {l.pack_label} × {l.quantity} · Packed {l.packed_quantity??"—"} · Quality {l.quality}</p>)}</article>)}</div>
  </>;
}

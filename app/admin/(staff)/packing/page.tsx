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
export default async function PackingPage({searchParams}:{searchParams:Promise<{day?:string;order?:string;print?:string}>}) {
  const {auth,role}=await requireFulfillment("packing");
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
      <div className="admin-page-heading"><div><h1>{print?"Packing label":order.order_number}</h1>
        <p>{orderStatuses[order.status]} · {order.delivery_date} · {order.delivery_slot}</p></div>
      {print?<PrintSheet label="Print order label"/>:<Link className="admin-secondary" href={`?order=${orderId}&print=label`}>Order label</Link>}</div>
      <section className="admin-card fulfill-label">
        {print&&<h2>{order.order_number}</h2>}<p><b>{order.customer_name}</b></p>
        <p>{order.zone_name} · {order.locality} · {order.pin}</p>
        {print&&<p>{order.lines.reduce((sum,line)=>sum+(line.packed_quantity??0),0)} packs checked</p>}
      </section>
      {!print&&<div className="admin-data-status">
        {order.status==="ready_for_packing"?<PackingChecklist order={order}/>:<section className="admin-card catalog-admin-scroll">
          <table className="catalog-admin-table"><thead><tr><th>Product</th><th>Pack</th><th>Requested</th><th>Packed</th><th>Quality check</th></tr></thead>
            <tbody>{order.lines.map((line)=><tr key={line.variant_id}><td>{line.product_name}</td><td>{line.pack_label}</td><td>{line.quantity}</td><td>{line.packed_quantity??"—"}</td><td>{line.quality}</td></tr>)}</tbody>
          </table></section>}
        {issues.length>0&&<section className="admin-card catalog-admin-form admin-data-status"><h2>Shortages requiring approval</h2>
          {canManageOrders(role)?issues.map((line)=><ShortageApproval key={line.variant_id} order={order.id} line={line}/>):
            <p>An Order Manager must approve the quantity adjustment before packing can complete.</p>}
        </section>}
      </div>}
    </>;
  }
  const zones=new Map<string,typeof data>();
  for(const order of data) {
    const group=zones.get(order.zone_name);
    if(group)group.push(order);else zones.set(order.zone_name,[order]);
  }
  return <>
    <div className="admin-page-heading"><div><h1>Packing</h1><p>Check produce quality and pack quantities before dispatch.</p></div></div>
    <form className="admin-card catalog-admin-toolbar"><label>Delivery date<input type="date" name="day" defaultValue={day} required/></label><button className="admin-primary">Open queue</button></form>
    {!data.length&&<section className="admin-card admin-data-status"><p>No orders waiting for packing or dispatch on this date.</p></section>}
    {[...zones].map(([zone,orders])=><section className="admin-card admin-data-status catalog-admin-scroll" key={zone}><h2>{zone}</h2>
      <table className="catalog-admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Slot</th><th>Packed / ordered</th><th>Status</th></tr></thead>
      <tbody>{orders.map((order)=><tr key={order.id}><td><Link className="admin-text-link" href={`?order=${order.id}`}>{order.order_number}</Link></td><td>{order.customer_name}</td>
        <td>{order.delivery_slot}</td><td>{order.lines.reduce((sum,line)=>sum+(line.packed_quantity??0),0)} / {order.lines.reduce((sum,line)=>sum+line.quantity,0)}</td>
        <td>{orderStatuses[order.status]}</td></tr>)}</tbody></table>
    </section>)}
  </>;
}

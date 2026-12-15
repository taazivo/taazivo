import { Archive } from "../../../Archive";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isCmsId } from "@/lib/cmsModel";
import { readAgents,readStaffOrder,readZones,requireOrders } from "@/lib/orderData";
import { addressText,orderStatuses,type OrderStatus } from "@/lib/orderModel";
import { indiaDateTime } from "@/lib/adminTime";
import { money } from "@/lib/storefrontCatalog";
import { OrderUpdate,PrintSheet } from "../../../OrderForms";
import { OrderProgress } from "@/components/OrderProgress";
import "../../../../checkout/ordering.css";

export default async function StaffOrderPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{print?:string}>}) {
  const {auth}=await requireOrders();
  const {id}=await params;
  if(!isCmsId(id))notFound();
  const requested=(await searchParams).print;
  const mode=requested==="invoice"||requested==="packing"?requested:null;
  const [result,zones,agents,history]=await Promise.all([
    readStaffOrder(auth,id),readZones(auth),readAgents(auth),
    auth.from("taazivo_order_history").select("id,from_status,to_status,created_at").eq("order_id",id).order("created_at",{ascending:false}).order("id",{ascending:false}),
  ]);
  if(result.error||zones.error||agents.error||history.error)return <p role="alert">Order details could not be loaded.</p>;
  const order=result.data;
  if(!order)notFound();
  const printable=order.payment_status==="collected" && !["new","cancelled"].includes(order.status);
  if(mode&&!printable)notFound();
  const packing=mode==="packing";
  const zone=zones.data.find((entry)=>entry.id===order.zone_id);
  return <>

    <div className="admin-page-heading">
      <div><h1>{packing?"Packing slip":mode==="invoice"?"Order invoice":"Order "+order.order_number}</h1>
        <p>{packing||mode==="invoice"?`${order.order_number} · `:""}{orderStatuses[order.status]} · {indiaDateTime(order.created_at)} IST</p></div>
      <div className="catalog-admin-toolbar order-no-print">{mode?<PrintSheet label={packing?"Print packing slip":"Print invoice"}/>:
        printable&&<><Link className="admin-primary" href="?print=invoice">Print order</Link><Link className="admin-secondary" href="?print=packing">Packing slip</Link></>}</div>
    </div>
    {!mode&&<section className="admin-card admin-order-progress">
      <h2>Order progress</h2>
      <OrderProgress status={order.status}/>
    </section>}
    <div className="ops-split ops-block">
    <section className="admin-card catalog-admin-scroll"><h2>Order items</h2>
      <table className="catalog-admin-table"><thead><tr><th>Product</th><th>Pack</th><th>Quantity</th>{!packing&&<><th>Unit price</th><th>Line total</th></>}</tr></thead>
        <tbody>{order.items?.map((item)=><tr key={item.variant_id}><td>{item.product_name}</td><td>{item.pack_label}</td><td>{item.quantity}</td>
          {!packing&&<><td>₹{money(item.price_paise/100)}</td><td>₹{money(item.price_paise*item.quantity/100)}</td></>}</tr>)}</tbody></table>
    </section>
    <div className="catalog-admin-form">
      <section className="admin-card"><h2>Customer & delivery</h2><p>{order.delivery_date.slice(0,10)} · {order.delivery_slot}</p>
        <p>{zone?.name??"—"} · {agents.data.find(({id:agent})=>agent===order.ops?.agent_id)?.name??"Unassigned"}</p>
        {order.ops?.delivery_sequence&&<p>Delivery stop {order.ops.delivery_sequence}</p>}
        {!packing&&<p>{order.address_snapshot.full_name} · {order.address_snapshot.phone}<br/>{addressText(order.address_snapshot)}</p>}
        {order.address_snapshot.instructions&&<p>{order.address_snapshot.instructions}</p>}
      </section>
      {!packing&&<section className="admin-card"><h2>Payment summary</h2><p>{order.payment_method === "upi" || order.settled_method === "upi" ? "Prepaid UPI" : "Cash on Delivery"} · {order.payment_status}</p>
        {order.payment_method === "upi" && order.status === "new" && <p>Bank verification is required before fulfillment. <Link href={`/admin/payments?order=${encodeURIComponent(order.order_number)}`}>Open payments</Link></p>}
        <dl className="admin-stat-list"><div><dt>Subtotal</dt><dd>₹{money(order.subtotal_paise/100)}</dd></div>
          <div><dt>Delivery</dt><dd>₹{money(order.delivery_fee_paise/100)}</dd></div>
          <div><dt>Discount</dt><dd>₹{money(order.discount_paise/100)}</dd></div>
          <div><dt>Total</dt><dd>₹{money(order.total_paise/100)}</dd></div></dl>
      </section>}
    </div>
    </div>
    {!mode&&<div className="admin-data-status order-no-print">
      <details><summary>Order operations</summary>
      <Archive kind="order" id={order.id} blocked={!["cancelled","delivered"].includes(order.status)}/>
      <OrderUpdate key={order.updated_at} order={order} zones={zones.data} agents={agents.data}/></details>
      <section className="admin-card admin-data-status"><h2>Order timeline</h2><ul className="order-history-list">{history.data.map((event)=>
        <li key={event.id}>{event.from_status?`${orderStatuses[event.from_status as OrderStatus]} → `:""}{orderStatuses[event.to_status as OrderStatus]} · {indiaDateTime(event.created_at)} IST</li>)}</ul></section>
    </div>}
  </>;
}

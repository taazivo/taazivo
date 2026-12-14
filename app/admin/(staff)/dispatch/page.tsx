import Link from "next/link";
import { randomUUID } from "node:crypto";
import { businessDay } from "@/lib/catalogAdmin";
import { isoDay,readZones } from "@/lib/orderData";
import { readDeliveryWorkspace,readRoster,requireFulfillment } from "@/lib/fulfillmentData";
import { addressText,orderStatuses } from "@/lib/orderModel";
import { isCmsId } from "@/lib/cmsModel";
import { money } from "@/lib/storefrontCatalog";
import { DeliveryStopCard } from "@/app/delivery/DeliveryStopCard";
import { AgentForm } from "../../FulfillmentForms";
import { PrintSheet } from "../../OrderForms";
import { AdminMetrics } from "../../OperationSummary";
import "../../../delivery/delivery.css";

export const metadata={title:"Dispatch"};
export default async function DispatchPage({searchParams}:{searchParams:Promise<{day?:string;agent?:string;print?:string}>}) {
  const {auth,role}=await requireFulfillment("dispatch");
  const query=await searchParams;
  const day=isoDay(query.day)??businessDay();
  const selected=isCmsId(query.agent)?query.agent:undefined;
  const [roster,zones,work]=await Promise.all([readRoster(auth),readZones(auth),readDeliveryWorkspace(auth,day)]);
  if(roster.error||zones.error||work.error)return <p role="alert">Dispatch data could not be loaded.</p>;
  const rows=selected?work.data.filter((stop)=>stop.agent_id===selected):work.data;
  const print=query.print==="manifest";
  return <>
    <div className="admin-page-heading"><div><h1>{print?"Delivery manifest":"Dispatch & delivery tracker"}</h1>
      <p>{day} · Review packed orders, route stops and COD status.</p></div>
      <div className="catalog-admin-toolbar order-no-print">{print?<PrintSheet label="Print delivery manifest"/>:
        <><Link className="admin-secondary" href={`?day=${day}${selected?`&agent=${selected}`:""}&print=manifest`}>Daily manifest</Link>
        <Link className="admin-secondary" href={`/delivery?day=${day}`}>Mobile delivery view</Link></>}</div></div>
    {!print&&<AdminMetrics metrics={[
      {label:"Ready to dispatch",value:rows.filter(({status})=>status==="packed"||status==="ready_for_dispatch").length},
      {label:"Out for delivery",value:rows.filter(({status})=>status==="out_for_delivery").length},
      {label:"Delivered",value:rows.filter(({status})=>status==="delivered").length},
      {label:"Needs attention",value:rows.filter(({last_event})=>last_event==="failed"||last_event==="customer_unavailable").length},
    ]}/>}
    {!print&&<form className="admin-card catalog-admin-toolbar order-no-print admin-data-status">
      <label>Delivery date<input name="day" type="date" defaultValue={day} required/></label>
      <label>Agent<select name="agent" defaultValue={selected??""}><option value="">All agents and unassigned</option>
        {roster.data.map(({id,name})=><option key={id} value={id}>{name}</option>)}</select></label>
      <button className="admin-primary">Open route</button>
    </form>}
    {!rows.length&&<section className="admin-card admin-data-status"><p>No packed or dispatched orders for this selection.</p></section>}
    {print?<ol className="order-manifest">{rows.map((stop)=><li key={stop.id}>
      <strong>{stop.delivery_sequence??"—"} · {stop.order_number} · {stop.zone_name}</strong>
      <p>{stop.address_snapshot.full_name} · {stop.address_snapshot.phone}<br/>{addressText(stop.address_snapshot)}</p>
      <p>{stop.delivery_slot} · {orderStatuses[stop.status]} · ₹{money(stop.total_paise/100)} ({stop.payment_status})</p>
    </li>)}</ol>:<>
      <div className="fulfill-dispatch-grid admin-data-status">{rows.map((stop)=><DeliveryStopCard key={stop.id} stop={stop} office initialRequest={randomUUID()}/>)}</div>
      <section className="admin-card admin-data-status catalog-admin-form"><h2>Delivery agents</h2>
        <Link className="admin-text-link" href="/admin/orders">Assign orders and update stop sequence</Link>
        {roster.data.map((agent)=><details key={agent.id}><summary>{agent.name} · {agent.available?"Available":"Unavailable"}</summary><AgentForm agent={agent} zones={zones.data}/></details>)}
        {role==="super_admin"&&<details><summary>Add delivery agent</summary><AgentForm zones={zones.data}/></details>}
      </section>
    </>}
  </>;
}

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
import { DispatchSelection, PrintSheet } from "../../OrderForms";
import { AdminMetrics } from "../../OperationSummary";
import "../../../delivery/delivery.css";

export const metadata={title:"Dispatch"};
export default async function DispatchPage({searchParams}:{searchParams:Promise<{day?:string;agent?:string;print?:string;q?:string;status?:string}>}) {
  const {auth,role}=await requireFulfillment("dispatch");
  const query=await searchParams;
  const day=isoDay(query.day)??businessDay();
  const selected=isCmsId(query.agent)?query.agent:undefined;
  const [roster,zones,work]=await Promise.all([readRoster(auth),readZones(auth),readDeliveryWorkspace(auth,day)]);
  if(roster.error||zones.error||work.error)return <p role="alert">Dispatch data could not be loaded.</p>;
  const q=String(query.q??"").trim().toLowerCase();
  const needsAttention=(stop:typeof work.data[number])=>["failed","customer_unavailable"].includes(stop.last_event??"");
  const rows=work.data.filter(stop=>(!selected||stop.agent_id===selected)&&
    (!query.status||(query.status==="failed"?needsAttention(stop):stop.status===query.status))&&
    [stop.order_number,stop.address_snapshot.full_name,stop.address_snapshot.locality,stop.zone_name].some(v=>v?.toLowerCase().includes(q)));
  const manifest=new URLSearchParams({day,agent:selected??"",q,status:String(query.status??""),print:"manifest"});
  const print=query.print==="manifest";
  return <>
    <div className="admin-page-heading"><div><h1>{print?"Delivery manifest":"Dispatch & delivery"}</h1>
      <p>{day} · Assign packed orders and update delivery status.</p></div>
      <div className="catalog-admin-toolbar order-no-print">{print?<PrintSheet label="Print delivery manifest"/>:
        <><Link className="admin-secondary" href={`?${manifest}`}>Print manifest</Link>
        <Link className="admin-secondary" href={`/delivery?day=${day}`}>Mobile delivery view</Link></>}</div></div>
    {!print&&<AdminMetrics metrics={[
      {label:"Ready to dispatch",value:rows.filter(({status})=>status==="packed"||status==="ready_for_dispatch").length,description:"Packed orders"},
      {label:"Assigned",value:rows.filter(s=>s.agent_id).length,description:"Assigned to staff"},
      {label:"Out for delivery",value:rows.filter(({status})=>status==="out_for_delivery").length,description:"On route"},
      {label:"Delivered",value:rows.filter(({status})=>status==="delivered").length,description:"Completed"},
    ]}/>}
    {!print&&<form className="admin-card ops-filter order-no-print">
      <input type="search" aria-label="Search order or locality" name="q" defaultValue={q} placeholder="Search order or locality"/><input aria-label="Delivery date" name="day" type="date" defaultValue={day} required/>
      <select aria-label="Agent" name="agent" defaultValue={selected??""}><option value="">All agents and unassigned</option>
        {roster.data.map(({id,name})=><option key={id} value={id}>{name}</option>)}</select>
      <select aria-label="Delivery status" name="status" defaultValue={query.status}><option value="">All statuses</option>
        {(["packed","ready_for_dispatch","out_for_delivery","delivered"] as const).map(k=><option value={k} key={k}>{orderStatuses[k]}</option>)}<option value="failed">Needs attention</option></select>
      <button className="admin-secondary">Filters</button>
    </form>}

    {print?<ol className="order-manifest">{rows.map((stop)=><li key={stop.id}>
      <strong>{stop.delivery_sequence??"—"} · {stop.order_number} · {stop.zone_name}</strong>
      <p>{stop.address_snapshot.full_name} · {stop.address_snapshot.phone}<br/>{addressText(stop.address_snapshot)}</p>
      <p>{stop.delivery_slot} · {orderStatuses[stop.status]} · ₹{money(stop.total_paise/100)} ({stop.payment_status})</p>
    </li>)}</ol>:<>
      <section className="admin-card ops-block catalog-admin-scroll"><h2>Delivery queue</h2>
        <table className="catalog-admin-table"><thead><tr><th aria-label="Select"/><th>Order / customer</th><th>Area</th><th>Delivery slot</th><th>Assigned to</th><th>Status</th><th>Stop</th><th>Action</th></tr></thead>
          <tbody>{rows.map(stop=><tr key={stop.id}>
            <td>{(stop.status==="packed"||stop.status==="ready_for_dispatch")&&
              <input type="checkbox" name="stops" form="dispatch-selection" aria-label={`Select ${stop.order_number}`}
                value={[stop.id,stop.status,stop.agent_id].join("|")}/>}</td>
            <td><Link className="admin-text-link" href={`/admin/orders/${stop.id}`}>{stop.order_number}</Link><small>{stop.address_snapshot.full_name}</small></td>
            <td>{stop.address_snapshot.locality}<small>{stop.zone_name}</small></td><td>{stop.delivery_slot}</td><td>{roster.data.find(a=>a.id===stop.agent_id)?.name??"Unassigned"}</td>
            <td>{needsAttention(stop)?"Needs attention":orderStatuses[stop.status]}</td><td>{stop.delivery_sequence??"—"}</td>
            <td>{!stop.agent_id&&<Link className="admin-text-link" href={`/admin/orders/${stop.id}`}>Assign →</Link>}
              <details><summary>View</summary><DeliveryStopCard stop={stop} office initialRequest={randomUUID()}/></details></td></tr>)}</tbody></table>
        {rows.some(stop=>stop.status==="packed"||stop.status==="ready_for_dispatch")&&
          <DispatchSelection day={day} agents={roster.data.filter(a=>a.available)}/>}
        {!rows.length&&<p>No packed or dispatched orders for this selection.</p>}
      </section>
      <section className="admin-card admin-data-status catalog-admin-form"><h2>Delivery agents</h2>
        <Link className="admin-text-link" href="/admin/orders">Assign orders and update stop sequence</Link>
        {roster.data.map((agent)=><details key={agent.id}><summary>{agent.name} · {agent.available?"Available":"Unavailable"}</summary><AgentForm agent={agent} zones={zones.data}/></details>)}
        {role==="super_admin"&&<details><summary>Add delivery agent</summary><AgentForm zones={zones.data}/></details>}
      </section>
    </>}
  </>;
}

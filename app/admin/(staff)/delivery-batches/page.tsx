import Link from "next/link";
import { businessDay } from "@/lib/catalogAdmin";
import { isoDay,listStaffOrders,readAgents,readZones,requireOrders,type OrderFilters } from "@/lib/orderData";
import type { Order } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { BatchActions, ExportOrders } from "../../OrderForms";
import { AdminMetrics } from "../../OperationSummary";

export const metadata={title:"Delivery batches"};
export default async function BatchesPage({searchParams}:{searchParams:Promise<OrderFilters>}) {
  const {auth}=await requireOrders();
  const query=await searchParams;
  const day=isoDay(query.day)??businessDay(new Date(Date.now()+86400000));
  const [zones,agents,batches]=await Promise.all([
    readZones(auth),readAgents(auth),
    auth.from("taazivo_delivery_batches").select("id,zone_id,delivery_date,closed_at").eq("delivery_date",day),
  ]);
  if(zones.error||agents.error||batches.error)return <p role="alert">Delivery batches could not be loaded.</p>;
  const names=new Map(zones.data.map(z=>[z.id,z.name]));
  const people=new Map(agents.data.map(a=>[a.id,a.name]));
  const orders:Order[]=[];
  for(let page=1;;page++){
    const result=await listStaffOrders(auth,{delivery:day,zone:query.zone,agent:query.agent,payment:"collected"},{page,size:500,confirmedOnly:true});
    if(result.error)return <p role="alert">Orders could not be loaded.</p>;
    orders.push(...result.data);
    if(!result.data.length||orders.length>=(result.count??0))break;
  }
  const groups=new Map<string,Order[]>();
  const term=String(query.q??"").trim().toLowerCase();
  const filtered=orders.filter(o=>[o.order_number,o.address_snapshot.locality,o.address_snapshot.pin,names.get(o.zone_id)].some(s=>s?.toLowerCase().includes(term)));
  for(const order of filtered){
    const a=order.address_snapshot;
    const key=JSON.stringify([order.batch_id,a.locality_id??[a.pin,a.locality],order.delivery_slot,order.ops?.agent_id]);
    const group=groups.get(key)??[];
    group.push(order);
    groups.set(key,group);
  }
  return <>
    <div className="admin-page-heading"><div><h1>Delivery batches</h1><p>Group confirmed orders by delivery day and approved locality.</p></div>
      <ExportOrders orders={filtered} zones={zones.data} agents={agents.data} label="Export manifest"/></div>
    <AdminMetrics metrics={[
      {label:"Delivery date",value:new Date(day).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"Asia/Kolkata"}),description:"Selected day"},
      {label:"Confirmed",value:filtered.length,description:"Paid orders only"},
      {label:"Localities",value:new Set(filtered.map(o=>o.address_snapshot.locality_id??o.address_snapshot.locality)).size,description:"Grouped by zone"},
      {label:"Unassigned",value:filtered.filter(o=>!o.ops?.agent_id).length,description:"Needs assignment"}
    ]}/>
    <form className="admin-card ops-filter">
      <input name="q" aria-label="Search orders" type="search" placeholder="Search batch, locality or order" defaultValue={query.q}/>
      <input type="date" name="day" aria-label="Delivery date" defaultValue={day}/>
      <select name="zone" aria-label="Zone" defaultValue={query.zone}><option value="">All zones</option>{zones.data.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select>
      <select name="agent" aria-label="Agent" defaultValue={query.agent}><option value="">All agents</option>{agents.data.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
      <button className="admin-secondary">Filters</button>
    </form>
    <section className="admin-card ops-block"><h2>Area-wise orders</h2><div className="catalog-admin-scroll">
      <table><thead><tr>{["Zone / locality","Orders","Paid value","Slot","Agent","Status",""].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{[...groups].map(([key,rows])=>{
          const o=rows[0],a=o.address_snapshot;
          const batch=batches.data.find(b=>b.id===o.batch_id);
          return <tr key={key}><td><Link href={"/admin/delivery-batches/"+o.batch_id}>{names.get(o.zone_id)}</Link><small>{a.locality} · {a.pin}</small></td>
            <td>{rows.length}</td><td>₹{money(rows.reduce((n,r)=>n+r.total_paise,0)/100)}</td><td>{o.delivery_slot}</td><td>{people.get(o.ops?.agent_id??"")??"Unassigned"}</td>
            <td><span className="ops-pill">{batch?(batch.closed_at?"Closed":"Open"):"Unavailable"}</span></td>
            <td><Link href={"/admin/area-orders?"+new URLSearchParams({delivery:day,group:"locality",selected:a.locality_id??a.pin+" "+a.locality})}>View →</Link></td></tr>;
        })}</tbody></table></div>
      {!groups.size&&<p>No confirmed paid orders for this selection.</p>}
    </section>
    <details className="admin-card ops-block"><summary>Manage delivery batches</summary>
      {batches.data.map(b=><Link className="ops-priority" key={b.id} href={"/admin/delivery-batches/"+b.id}>{names.get(b.zone_id)} · {b.closed_at?"Closed":"Open"}</Link>)}
      <BatchActions zones={zones.data} today={day}/></details>
    <Link className="admin-secondary ops-block" href={"/admin/fulfillment?day="+day}>View daily operations</Link>
  </>;
}

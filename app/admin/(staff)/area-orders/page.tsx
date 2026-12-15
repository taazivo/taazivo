import Link from "next/link";
import { businessDay } from "@/lib/catalogAdmin";
import { isoDay,listStaffOrders,readAgents,readZones,requireOrders,type OrderFilters } from "@/lib/orderData";
import { addressText,type Order } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { AreaAssignment,ExportOrders,PrintSheet } from "../../OrderForms";
import { OrderTable } from "../../OrderTable";

const groups={zone:"Delivery zone",city:"City",pin:"PIN code",locality:"Locality",building:"Society / apartment",delivery:"Delivery date",agent:"Delivery agent"} as const;
type Group=keyof typeof groups;

export const metadata={title:"Area-wise orders"};
export default async function AreaOrdersPage({searchParams}:{searchParams:Promise<OrderFilters>}) {
  const {auth}=await requireOrders();
  const filters=await searchParams;
  const grouping=filters.group && Object.hasOwn(groups,filters.group)?filters.group as Group:"zone";
  const day=filters.delivery==="all"?undefined:isoDay(filters.delivery)??businessDay(new Date(Date.now()+86_400_000));
  const [zones,agents,first]=await Promise.all([readZones(auth),readAgents(auth),listStaffOrders(auth,{delivery:day,payment:"collected"},{size:500,confirmedOnly:true})]);
  if(zones.error||agents.error||first.error)return <p role="alert">Area orders could not be loaded.</p>;
  const orders=[...first.data];
  for(let page=2;orders.length<(first.count??0);page++) {
    const result=await listStaffOrders(auth,{delivery:day,payment:"collected"},{size:500,page,confirmedOnly:true});
    if(result.error)return <p role="alert">Area orders could not be loaded.</p>;
    if(!result.data.length)break;
    orders.push(...result.data);
  }
  const zoneNames=new Map(zones.data.map(({id,name})=>[id,name]));
  const agentNames=new Map(agents.data.map(({id,name})=>[id,name]));
  const keyFor=(order:Order)=>{
    switch(grouping) {
      case "city":return order.address_snapshot.city;
      case "pin":return order.address_snapshot.pin;
      case "locality":return order.address_snapshot.locality_id ?? order.address_snapshot.pin+" "+order.address_snapshot.locality;
      case "building":return order.address_snapshot.building || "No society listed";
      case "delivery":return order.delivery_date;
      case "agent":return agentNames.get(order.ops?.agent_id??"")??"Unassigned";
      default:return order.zone_id;
    }
  };
  const grouped=new Map<string,Order[]>();
  for(const order of orders) {
    const key=keyFor(order);
    if(filters.selected && filters.selected!==key)continue;
    const group=grouped.get(key);
    if(group)group.push(order); else grouped.set(key,[order]);
  }
  const table=filters.view==="table";
  const manifest=filters.print==="manifest"||filters.print==="addresses" ? filters.print : undefined;
  const printUrl=(key:string,kind:string)=>"/admin/area-orders?"+new URLSearchParams({group:grouping,delivery:day??"all",selected:key,print:kind});
  return <>
    <div className="admin-page-heading"><div><h1>{manifest==="manifest"?"Delivery manifest":manifest==="addresses"?"Customer address sheet":"Area-wise orders"}</h1><p>Confirmed orders grouped for delivery planning.</p></div>
      {manifest?<PrintSheet/>:<Link className="admin-secondary" href="/admin/orders">All orders</Link>}</div>
    {!manifest&&<form className="admin-card catalog-admin-toolbar order-no-print">
      <label>Group by<select name="group" defaultValue={grouping}>{Object.entries(groups).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
      <label>Delivery date<input type="date" name="delivery" defaultValue={day??""}/></label>
      <label>View<select name="view" defaultValue={table?"table":"cards"}><option value="cards">Cards</option><option value="table">Table</option></select></label>
      <button className="admin-primary">Apply</button>
      <Link className="admin-secondary" href={`?delivery=all&group=${grouping}&view=${table?"table":"cards"}`}>All delivery dates</Link>
    </form>}
    {!grouped.size&&<div className="admin-card admin-data-status"><p>No confirmed orders for this view.</p></div>}
    {table && grouped.size>0 && <div className="admin-card admin-data-status">
      <OrderTable orders={Array.from(grouped.values()).flat()} zones={zones.data} agents={agents.data}/>
      <ExportOrders orders={Array.from(grouped.values()).flat()} zones={zones.data} agents={agents.data}/>
    </div>}
    {!table&&<div className={manifest?"":"order-area-grid"}>{[...grouped.entries()].map(([key,group])=>{
      const label=grouping==="zone"?zoneNames.get(key)??"Unknown zone":grouping==="locality"?group[0].address_snapshot.locality:key;
      const sorted=[...group].sort((a,b)=>(a.ops?.delivery_sequence??Number.MAX_SAFE_INTEGER)-(b.ops?.delivery_sequence??Number.MAX_SAFE_INTEGER));
      const pins=[...new Set(group.map((order)=>order.address_snapshot.pin))];
      const count=(status:string)=>group.filter((order)=>order.status===status).length;
      const assigned=[...new Set(group.map((order)=>agentNames.get(order.ops?.agent_id??"")??"Unassigned"))];
      const total=group.reduce((sum,order)=>sum+order.total_paise,0);
      const pendingPayment=group.filter((order)=>order.payment_status==="pending").reduce((sum,order)=>sum+order.total_paise,0);
      return <section className="admin-card catalog-admin-form" key={key}>
        <div><h2>{label}</h2><p>{pins.join(", ")} · {assigned.join(", ")}</p></div>
        {!manifest&&<dl className="order-area-metrics">
          <div><dt>Orders</dt><dd>{group.length}</dd></div><div><dt>Customers</dt><dd>{new Set(group.map((order)=>order.customer_id??order.address_snapshot.phone)).size}</dd></div>
          <div><dt>Pending</dt><dd>{count("confirmed")+count("procurement_pending")+count("ready_for_packing")}</dd></div>
          <div><dt>Packed</dt><dd>{count("packed")}</dd></div><div><dt>Ready for dispatch</dt><dd>{count("ready_for_dispatch")}</dd></div>
          <div><dt>Delivered</dt><dd>{count("delivered")+count("replacement_requested")}</dd></div>
          <div><dt>Order value</dt><dd>₹{money(total/100)}</dd></div><div><dt>Pending payment</dt><dd>₹{money(pendingPayment/100)}</dd></div>
        </dl>}
        {manifest?<ol className="order-manifest">
          {sorted.map((order)=><li key={order.id}><strong>{order.order_number} · {order.address_snapshot.full_name}</strong>
            <p>{order.address_snapshot.phone} · {addressText(order.address_snapshot)}</p>
            {manifest==="manifest"&&<p>{order.delivery_date} · {order.delivery_slot} · Stop {order.ops?.delivery_sequence??"—"} · {order.payment_method==="upi"?"Prepaid UPI":"Legacy COD"} · {order.payment_status}</p>}
            {order.address_snapshot.instructions&&<p>{order.address_snapshot.instructions}</p>}
          </li>)}</ol>:<>
          <details><summary>View {group.length} orders</summary><OrderTable orders={sorted} zones={zones.data} agents={agents.data}/></details>
          <div className="catalog-admin-toolbar">
            <ExportOrders orders={sorted} zones={zones.data} agents={agents.data} label="Export area orders"/>
            <Link className="admin-secondary" href={printUrl(key,"manifest")}>Manifest</Link>
            <Link className="admin-secondary" href={printUrl(key,"addresses")}>Address sheet</Link>
          </div>
          {grouping==="zone"&&day&&<AreaAssignment zone={key} day={day} agents={agents.data}/>}
        </>}
      </section>;
    })}</div>}
  </>;
}

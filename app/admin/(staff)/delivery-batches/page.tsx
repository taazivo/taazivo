import Link from "next/link";
import { canManageSettings } from "@/lib/adminPermissions";
import { businessDay } from "@/lib/catalogAdmin";
import { indiaDateTime } from "@/lib/adminTime";
import { readZones,requireOrders } from "@/lib/orderData";
import { BatchActions } from "../../OrderForms";

export const metadata={title:"Delivery batches"};
type Batch={id:string;zone_id:string;delivery_date:string;closed_at:string|null;orders:{count:number}[]};
export default async function BatchesPage() {
  const {auth,role}=await requireOrders();
  const [zones,batches]=await Promise.all([
    readZones(auth),
    auth.from("taazivo_delivery_batches").select("id,zone_id,delivery_date,closed_at,orders:taazivo_orders(count)").order("delivery_date",{ascending:false}).limit(100).returns<Batch[]>(),
  ]);
  if(zones.error||batches.error)return <p role="alert">Delivery batches could not be loaded.</p>;
  const zoneNames=new Map(zones.data.map(({id,name})=>[id,name]));
  return <>
    <div className="admin-page-heading"><div><h1>Delivery batches</h1><p>Orders join a zone’s daily batch automatically. At cutoff, due batches close for procurement.</p></div>
      {canManageSettings(role)&&<Link className="admin-secondary" href="/admin/settings">Order cutoff</Link>}</div>
    <BatchActions zones={zones.data} today={businessDay()}/>
    <div className="admin-card admin-data-status catalog-admin-scroll">
      {batches.data.length?<table className="catalog-admin-table">
        <thead><tr><th>Delivery date</th><th>Zone</th><th>Orders</th><th>Batch status</th></tr></thead>
        <tbody>{batches.data.map((batch)=><tr key={batch.id}>
          <td><Link className="admin-text-link" href={`/admin/delivery-batches/${batch.id}`}>{batch.delivery_date}</Link></td>
          <td>{zoneNames.get(batch.zone_id)??"—"}</td><td>{batch.orders?.[0]?.count??0}</td>
          <td>{batch.closed_at?`Closed · ${indiaDateTime(batch.closed_at)} IST`:"Open"}</td>
        </tr>)}</tbody>
      </table>:<p>No batches have been opened yet.</p>}
    </div>
  </>;
}

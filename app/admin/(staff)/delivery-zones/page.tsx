import Link from "next/link";
import { readZones,requireOrders } from "@/lib/orderData";
import { money } from "@/lib/storefrontCatalog";

export const metadata={title:"Delivery zones"};
export default async function DeliveryZonesPage() {
  const {auth}=await requireOrders();
  const zones=await readZones(auth);
  return <>
    <div className="admin-page-heading"><div><h1>Delivery zones</h1><p>Configure PIN and locality rules, fees, capacity and delivery slots.</p></div>
      <Link className="admin-primary" href="/admin/delivery-zones/new">Add zone</Link></div>
    {zones.error?<p role="alert">Zones could not be loaded.</p>:<section className="admin-card catalog-admin-scroll">
      <table className="catalog-admin-table"><thead><tr><th>Zone</th><th>PIN codes</th><th>Delivery fee</th><th>Capacity / day</th><th>Status</th></tr></thead>
        <tbody>{zones.data.map((zone)=><tr key={zone.id}>
          <td><Link className="admin-text-link" href={`/admin/delivery-zones/${zone.id}`}>{zone.name}</Link><small>{zone.city}, {zone.state}</small></td>
          <td>{[...new Set(zone.rules?.map(({pin})=>pin))].join(", ")}</td><td>₹{money(zone.fee_paise/100)}</td>
          <td>{zone.capacity??"Unlimited"}</td><td>{zone.is_active?"Active":"Inactive"}</td>
        </tr>)}</tbody>
      </table>{!zones.data.length&&<p>No delivery zones configured.</p>}
    </section>}
  </>;
}

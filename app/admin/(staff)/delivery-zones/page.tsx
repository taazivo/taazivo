import Link from "next/link";
import { readZones,requireOrders } from "@/lib/orderData";
import { DeliveryCoverage } from "../../DeliveryCoverage";
import { AdminMetrics } from "../../OperationSummary";
import { money } from "@/lib/storefrontCatalog";

export const metadata={title:"Delivery zones"};
export default async function DeliveryZonesPage() {
  const {auth}=await requireOrders();
  const zones=await readZones(auth,true);
  return <>
    <div className="admin-page-heading"><div><h1>Service area manager</h1><p>Configure PIN and locality rules, fees, capacity and delivery slots.</p></div>
      <Link className="admin-primary" href="/admin/delivery-zones/new">Add zone</Link></div>
    {!zones.error && <AdminMetrics metrics={[
      { label: "Delivery zones", value: zones.data.length },
      { label: "Active zones", value: zones.data.filter((zone) => zone.is_active && zone.rules?.some(r=>r.enabled)).length },
      { label: "Active PIN codes", value: new Set(zones.data.filter((zone) => zone.is_active)
        .flatMap((zone) => (zone.rules ?? []).filter(r=>r.enabled).map((rule) => rule.pin))).size },
    ]} />}
    <DeliveryCoverage />
    {zones.error?<p role="alert">Zones could not be loaded.</p>:<section className="admin-card catalog-admin-scroll">
      <table className="catalog-admin-table"><thead><tr><th>Zone</th><th>PIN and locality coverage</th><th>Delivery fee</th><th>Capacity / day</th><th>Status</th></tr></thead>
        <tbody>{zones.data.map((zone)=><tr key={zone.id}>
          <td><Link className="admin-text-link" href={`/admin/delivery-zones/${zone.id}`}>{zone.name} · Edit</Link><small>{zone.city}, {zone.state}</small></td>
          <td>{zone.rules?.length ? <ul className="admin-coverage-rules">{zone.rules.map(({ pin, locality, enabled }) =>
            <li key={`${pin}:${locality}`}><b>{pin}</b> · {locality || "Select localities"}{!enabled && " · Off"}</li>)}</ul> : "—"}</td><td>₹{money(zone.fee_paise/100)}</td>
          <td>{zone.capacity??"Unlimited"}</td><td>{zone.is_active && zone.rules?.some(r=>r.enabled)?"Active":"Inactive"}</td>
        </tr>)}</tbody>
      </table>{!zones.data.length&&<p>No delivery zones configured.</p>}
    </section>}
  </>;
}

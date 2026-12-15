import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import type { DeliveryAgent,DeliveryZone } from "@/lib/orderModel";
import type { OrderFilters } from "@/lib/orderData";

export function OrderFilterBar({filters:f,zones,agents}:{filters:OrderFilters;zones:DeliveryZone[];agents:DeliveryAgent[]}){
  return <form className="admin-card ops-filter" key={JSON.stringify(f)}>
    {f.status&&<input type="hidden" name="status" value={f.status}/>}
    {f.batch&&<input type="hidden" name="batch" value={f.batch}/>}
    <input type="search" name="q" aria-label="Search orders" defaultValue={f.q} placeholder="Search order ID, customer or phone" maxLength={100}/>
    <input type="date" name="delivery" aria-label="Delivery date" defaultValue={f.delivery}/>
    <select name="zone" aria-label="Delivery area" defaultValue={f.zone}><option value="">All areas</option>{zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select>
    <select name="payment" aria-label="Payment status" defaultValue={f.payment}><option value="">Payment status</option>
      <option value="pending">Pending</option><option value="collected">Paid</option><option value="cancelled">Cancelled</option></select>
    <details open={Boolean(f.pin||f.locality||f.date||f.agent)}>
      <summary className="admin-secondary"><SlidersHorizontal/> Filters</summary>
      <div className="ops-filter">
        <label>Order date<input type="date" name="date" defaultValue={f.date}/></label>
        <label>PIN code<input name="pin" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" defaultValue={f.pin}/></label>
        <label>Locality<input name="locality" maxLength={100} defaultValue={f.locality}/></label>
        <label>Agent<select name="agent" defaultValue={f.agent}><option value="">All agents</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      </div>
    </details>
    <button className="admin-secondary">Apply</button>
    {Object.values(f).some(Boolean)&&<Link href="/admin/orders">Reset</Link>}
  </form>;
}

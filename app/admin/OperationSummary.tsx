import { ShoppingBasket, CalendarDays, Truck, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ScheduledOperations } from "@/lib/adminOperations";
import type { DeliveryZone } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";

export function AdminMetrics({ metrics }: {
  metrics: { label: string; value: ReactNode; description?: string; href?: string; Icon?: LucideIcon }[];
}) {
  return <section className="admin-metrics" aria-label="Key metrics">
    {metrics.map(({ label, value, description, href, Icon }, index) => {
      const Symbol = Icon ?? [ShoppingBasket, CalendarDays, Truck, Wallet][index % 4];
      const body = <>
        <span className="ops-icon"><Symbol aria-hidden="true" /></span>
        <p>{label}</p>
        <strong>{value ?? <span aria-label="Unavailable">—</span>}</strong>
        {description && <small>{description}</small>}
      </>;
      return href ? <Link key={label} href={href} className="admin-card admin-metric">{body}</Link>
        : <article key={label} className="admin-card admin-metric">{body}</article>;
    })}
  </section>;
}

export function DeliveryProgress({ operations }: { operations: ScheduledOperations }) {
  const percentage = operations.confirmed ? Math.round(operations.packed / operations.confirmed * 100) : 0;
  return <>
    <dl className="admin-operation-stages">
      {[
        ["Confirmed", operations.confirmed], ["Ready to pack or later", operations.procured],
        ["Packed", operations.packed], ["Dispatched", operations.dispatched], ["Delivered", operations.delivered],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {operations.confirmed > 0 && <>
      <progress className="admin-progress" value={operations.packed} max={operations.confirmed} aria-label="Orders packed" />
      <p className="admin-caption">{percentage}% packed</p>
    </>}
  </>;
}

export function DeliveryAreas({ operations, zones, day }: {
  operations: ScheduledOperations; zones: DeliveryZone[]; day: string;
}) {
  const names = new Map(zones.map(({ id, name }) => [id, name]));
  return operations.zones.size === 0 ? <p>No confirmed orders for this date.</p> :
    <ul className="admin-area-bars">
      {[...operations.zones].sort(([, a], [, b]) => b - a).map(([zoneId, count]) => <li key={zoneId}>
        <div><Link href={`/admin/orders?delivery=${day}&zone=${zoneId}`}>{names.get(zoneId) ?? "Delivery zone"}</Link><span>{count} {count === 1 ? "order" : "orders"}</span></div>
        <progress className="admin-progress" value={count} max={operations.confirmed} aria-label={`${names.get(zoneId) ?? "Zone"} share of confirmed orders`} />
      </li>)}
    </ul>;
}

export function CollectionTrend({ days, emptyText = "No payments collected in the last 7 days." }: { days: { label: string; amount: number }[]; emptyText?: string }) {
  if (!days.some(({ amount }) => amount > 0)) return <p>{emptyText}</p>;
  const max = Math.max(...days.map(({ amount }) => amount));
  const x = (i: number) => 18 + i * 324 / Math.max(days.length - 1, 1);
  const y = (amount: number) => 102 - amount / max * 91;
  const points = days.map(({ amount }, i) => `${x(i)},${y(amount)}`).join(" ");
  return <figure className="admin-collection-trend">
    <svg preserveAspectRatio="none" viewBox="0 0 360 110" aria-hidden="true">
      {[24, 50, 76, 102].map((position) => <line key={position} x1="18" x2="342" y1={position} y2={position} />)}
      <polygon points={`18,102 ${points} 342,102`} />
      <polyline points={points} />
      {days.map(({ amount, label }, i) => <circle key={label} cx={x(i)} cy={y(amount)} r="3.5"><title>{label+" · ₹"+money(amount / 100)}</title></circle>)}
    </svg>
    <figcaption>{days.filter((_,i)=>i===days.length-1||i%Math.ceil(days.length/6)===0).map(({ label, amount }) => <span key={label}>
      <span className="admin-visually-hidden">{label} ₹{money(amount / 100)}. </span>
      <span aria-hidden="true">{label.length===10?label.slice(5):label}</span>
    </span>)}</figcaption>
  </figure>;
}

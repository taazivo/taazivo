import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageSettings } from "@/lib/adminPermissions";
import { readZones } from "@/lib/orderData";
import { readReportDates } from "@/lib/reportDates";
import { AdminMetrics } from "../../OperationSummary";

export const metadata = { title: "Area demand" };
type Request = { id: string; ticket_id: string; body: string; created_at: string };
const requestedPin = /^Join the delivery waitlist \(PIN ([1-9][0-9]{5})\):/;

export default async function AreaDemandPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { auth, role } = await requireAdmin();
  if (!canManageSettings(role)) notFound();
  const dates = readReportDates(await searchParams);
  const start = new Date(`${dates.from}T00:00:00+05:30`).toISOString();
  const end = new Date(Date.parse(`${dates.to}T00:00:00+05:30`) + 86_400_000).toISOString();
  const zones = await readZones(auth,true);
  const zonePins = new Set(zones.data?.filter(({ is_active }) => is_active)
    .flatMap(({ rules }) => rules?.filter(r=>r.enabled).map(({ pin }) => pin) ?? []));
  const requestedAreas = new Map<string,Set<string>>();
  const groups = new Map<string, Set<string>>();
  const pageSize = 500;
  for (let offset = 0; !dates.error; offset += pageSize) {
    const { data, error } = await auth.from("taazivo_support_messages").select("id,ticket_id,body,created_at")
      .eq("kind", "customer").like("body", "Join the delivery waitlist (PIN %")
      .gte("created_at", start).lt("created_at", end).order("id")
      .range(offset, offset + pageSize - 1).returns<Request[]>();
    if (error) return <p role="alert">Could not load delivery waitlist requests.</p>;
    for (const entry of data) {
      const pin = requestedPin.exec(entry.body)?.[1];
      if (!pin) continue;
      const names=requestedAreas.get(pin)??new Set<string>();
      names.add(entry.body.replace(requestedPin,"").trim().slice(0,100));
      requestedAreas.set(pin,names);
      const tickets = groups.get(pin) ?? new Set<string>();
      tickets.add(entry.ticket_id);
      groups.set(pin, tickets);
    }
    if (data.length < pageSize) break;
  }
  const ranking = [...groups].sort(([, a], [, b]) => b.size - a.size);
  const max = ranking[0]?.[1].size ?? 1;
  return <>
    <div className="admin-page-heading"><div><h1>Area demand</h1><p>Delivery waitlist requests grouped by PIN code.</p></div>
      <Link className="admin-primary" href="/admin/delivery-zones">Manage coverage</Link></div>
    <form className="admin-card catalog-admin-toolbar">
      <label>From<input type="date" name="from" defaultValue={dates.from} required /></label>
      <label>To<input type="date" name="to" defaultValue={dates.to} required /></label>
      <button className="admin-secondary">Apply date range</button>
    </form>
    {dates.error ? <p role="alert">{dates.error}</p> : <div className="admin-data-status">
      <AdminMetrics metrics={[
        { label: "Requests with a PIN", value: ranking.reduce((total, [, tickets]) => total + tickets.size, 0) },
        { label: "PIN codes requested", value: groups.size },
        { label: "PINs outside active rules", value: zones.data ? ranking.filter(([pin]) => !zonePins.has(pin)).length : null },
      ]} />
      <section className="admin-card admin-data-status"><h2>Requested PIN codes</h2>
        {ranking.length ? <ul className="admin-area-bars">{ranking.map(([pin, tickets]) => <li key={pin}>
          <div><strong>{pin}</strong><small>{[...(requestedAreas.get(pin)??[])].join(", ")}</small><span>{tickets.size} {tickets.size === 1 ? "request" : "requests"}</span></div>
          <progress className="admin-progress" aria-label={`Requests for PIN ${pin}`} value={tickets.size} max={max} />
          <details><summary>View requests</summary><ul>{[...tickets].map((id) => <li key={id}><Link className="admin-text-link" href={`/admin/support/${id}`}>Open request {id.slice(0, 8)}</Link></li>)}</ul></details>
        </li>)}</ul> : <p>No delivery waitlist requests with a PIN in this period.</p>}
      </section>
    </div>}
  </>;
}

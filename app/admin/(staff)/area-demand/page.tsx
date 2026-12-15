import {Phase6Form} from "@/components/Phase6Form";
import {deferRequests} from "../../orderActions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageSettings } from "@/lib/adminPermissions";

import { readReportDates } from "@/lib/reportDates";
import { ExportCsv } from "../../ExportCsv";

export const metadata = { title: "Area demand" };
type Request = { id: string; ticket_id: string; body: string; created_at: string };
const requestedPin = /^Join the delivery waitlist \(PIN ([1-9][0-9]{5})\):/;

export default async function AreaDemandPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; q?:string;status?:string }>;
}) {
  const { auth, role } = await requireAdmin();
  if (!canManageSettings(role)) notFound();
  const query=await searchParams;
  const dates=readReportDates(query);
  const start = new Date(`${dates.from}T00:00:00+05:30`).toISOString();
  const end = new Date(Date.parse(`${dates.to}T00:00:00+05:30`) + 86_400_000).toISOString();
  const groups=new Map<string,{pin:string;name:string;last:string;ids:Set<string>}>();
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
      const name=entry.body.replace(requestedPin,"").trim().replace(/\s+/g," ").slice(0,100);
      const key=pin+" "+name.toLowerCase();
      if(!key.includes(String(query.q??"").trim().toLowerCase()))continue;
      const group=groups.get(key)??{name,pin,last:entry.created_at,ids:new Set<string>()};
      group.ids.add(entry.ticket_id);
      if(entry.created_at>group.last)group.last=entry.created_at;
      groups.set(key,group);
    }
    if(data.length<pageSize)break;
  }
  const deferred=new Set<string>();
  const tickets=[...groups.values()].flatMap(g=>[...g.ids]);
  for(let index=0;index<tickets.length;index+=80){
    const states=await auth.from("taazivo_request_reviews").select("ticket_id").eq("deferred",true).in("ticket_id",tickets.slice(index,index+80));
    if(states.error)return <p role="alert">Request decisions unavailable.</p>;
    states.data.forEach(r=>deferred.add(r.ticket_id));
  }
  const rows=[...groups.values()].map(g=>({...g,deferred:[...g.ids].every(id=>deferred.has(id))}))
   .filter(g=>!query.status||(query.status==="deferred")===g.deferred).sort((a,b)=>b.last.localeCompare(a.last));
  return <>
    <div className="admin-page-heading"><div><h1>Area demand</h1><p>See where customers want delivery before expanding.</p></div>
    <ExportCsv label="Export requests" file="area-demand" rows={[["Locality","PIN","Tickets","Last request","Status"],...rows.map(r=>[r.name,r.pin,r.ids.size,r.last,r.deferred?"Deferred":"New"])]}/></div>
    <nav className="ops-tabs"><Link href="/admin/delivery-zones">Service areas</Link><Link aria-current="page" href="/admin/area-demand">Area demand</Link></nav>
    <form className="admin-card ops-filter">
      <input type="search" name="q" aria-label="Search requested areas" defaultValue={query.q} placeholder="Search requested colony or PIN"/>
      <input type="date" name="from" aria-label="From" defaultValue={dates.from} required/><input type="date" name="to" aria-label="To" defaultValue={dates.to} required/>
      <select name="status" aria-label="Status" defaultValue={query.status}><option value="">All statuses</option><option value="new">New</option><option value="deferred">Deferred</option></select>
      <button className="admin-secondary">Filters</button></form>
    {dates.error?<p role="alert">{dates.error}</p>:<section className="admin-card ops-block"><h2>Requests grouped by locality</h2>
      <div className="catalog-admin-scroll"><table><thead><tr><th>Requested locality</th><th>PIN code</th><th>Tickets</th><th>Last requested</th><th>Status</th><th>Review</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.pin+r.name}><td>{r.name}</td><td>{r.pin}</td><td>{r.ids.size}</td><td>{r.last.slice(0,10)}</td>
          <td>{r.deferred?"Deferred":"New"}</td><td><details><summary>Review →</summary>{[...r.ids].map(id=><p key={id}><Link href={"/admin/support/"+id}>Ticket {id.slice(0,8)}</Link></p>)}
          <Link href={"/admin/delivery-zones/new?pin="+r.pin}>Open area setup</Link>
          <Phase6Form action={deferRequests.bind(null,[...r.ids],!r.deferred)} label={r.deferred?"Reopen":"Defer"} className="phase-fields"><input type="hidden" value={r.pin} name="pin"/></Phase6Form></details></td></tr>)}</tbody>
      </table></div>{!rows.length&&<p>No requests for this period.</p>}</section>}
    <section className="admin-card ops-block"><h2>Review request</h2><p>Check serviceability before adding a locality. Waitlist requests never activate delivery.</p>
      <Link className="admin-secondary" href="/admin/delivery-zones/new">Open delivery area setup</Link></section>
  </>;
}

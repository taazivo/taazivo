import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageSupport } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import { ticketCategories, ticketStatuses, type Ticket } from "@/lib/phase6";

export const metadata = { title: "Customer support" };
export default async function SupportInbox({ searchParams }: { searchParams: Promise<{ status?: string; email?: string }> }) {
  const { auth, role } = await requireAdmin();
  if (!canManageSupport(role)) notFound();
  const params = await searchParams;
  const status = typeof params.status === "string" && Object.hasOwn(ticketStatuses, params.status) ? params.status : "active";
  const email = typeof params.email === "string" ? params.email.trim().slice(0, 180).toLowerCase() : "";
  let query = auth.from("taazivo_support_tickets").select("id,name,email,status,category,updated_at")
    .order("updated_at", { ascending: false }).limit(150);
  query = status === "active" ? query.in("status", ["open", "in_progress"]) : query.eq("status", status);
  if (email) query = query.eq("email", email);
  const result = await query.returns<Ticket[]>();
  return <>
    <div className="admin-page-heading"><div><h1>Customer support</h1><p>Manage contact enquiries, order issues and resolutions.</p></div></div>
    <form className="admin-card phase-filter">
      <label>Status<select name="status" defaultValue={status}><option value="active">Active tickets</option>
        {Object.entries(ticketStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Customer email<input type="email" name="email" defaultValue={email} maxLength={180} /></label><button>Apply filters</button>
    </form>
    {result.error ? <p role="alert">Could not load support tickets.</p> : <section className="admin-card phase-table-scroll">
      {result.data.length ? <table className="phase-table"><thead><tr><th scope="col">Issue</th><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Updated</th></tr></thead>
        <tbody>{result.data.map((ticket) => <tr key={ticket.id}><td><Link href={`/admin/support/${ticket.id}`}>{ticketCategories[ticket.category]}</Link></td>
          <td>{ticket.name}<br />{ticket.email}</td><td>{ticketStatuses[ticket.status]}</td><td>{indiaDateTime(ticket.updated_at)} IST</td></tr>)}</tbody>
      </table> : <p>No tickets in this view.</p>}
    </section>}
  </>;
}

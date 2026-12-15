import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageSupport } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import { ticketCategories, ticketStatuses, type Ticket } from "@/lib/phase6";

export const metadata = { title: "Customer support" };
export default async function SupportInbox({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; email?: string; q?: string; agent?: string; category?: string }>;
}) {
  const { auth, role, modules } = await requireAdmin();
  if (!canManageSupport(role, modules)) notFound();
  const params = await searchParams;
  const status =
    typeof params.status === "string" && Object.hasOwn(ticketStatuses, params.status) ? params.status : "all";
  const email = typeof params.email === "string" ? params.email.trim().slice(0, 180).toLowerCase() : "";
  let query = auth
    .from("taazivo_support_tickets")
    .select("id,name,email,status,category,updated_at,order_id,assigned_to")
    .order("updated_at", { ascending: false })
    .limit(150);
  if (status !== "all") query = query.eq("status", status);
  if (email) query = query.eq("email", email);
  if (params.category && Object.hasOwn(ticketCategories, params.category))
    query = query.eq("category", params.category);
  if (params.agent === "none") query = query.is("assigned_to", null);
  else if (params.agent && /^[0-9a-f-]{36}$/.test(params.agent)) query = query.eq("assigned_to", params.agent);
  const [result, agents] = await Promise.all([query.returns<Ticket[]>(), auth.rpc("taazivo_support_staff")]);
  const staff = (agents.data ?? []) as { user_id: string; email: string }[];
  const term = String(params.q ?? "")
    .trim()
    .toLowerCase();
  const rows = (result.data ?? []).filter((t) =>
    [t.id, t.order_id, t.email, t.name].some((v) => v?.toLowerCase().includes(term)),
  );
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Customer support</h1>
          <p>Manage order issues and contact enquiries in one inbox.</p>
        </div>
      </div>
      <nav className="ops-tabs">
        {Object.entries({ all: "All tickets", ...ticketStatuses }).map(([k, v]) => (
          <Link key={k} href={`?status=${k}`} aria-current={status === k ? "page" : undefined}>
            {v}
          </Link>
        ))}
      </nav>
      <form className="admin-card ops-filter">
        <input type="hidden" name="status" value={status} />
        <input
          type="search"
          name="q"
          aria-label="Search tickets"
          placeholder="Search ticket, order ID or customer"
          defaultValue={term}
        />
        <select name="category" aria-label="Issue type" defaultValue={params.category}>
          <option value="">All issue types</option>
          {Object.entries(ticketCategories).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select name="agent" aria-label="Assignee" defaultValue={params.agent}>
          <option value="">All assignees</option>
          <option value="none">Unassigned</option>
          {staff.map((a) => (
            <option key={a.user_id} value={a.user_id}>
              {a.email}
            </option>
          ))}
        </select>
        <button className="admin-secondary">Filters</button>
      </form>
      {result.error || agents.error ? (
        <p role="alert">Could not load tickets or staff.</p>
      ) : (
        <section className="admin-card ops-block catalog-admin-scroll">
          <h2>Support tickets</h2>
          <table className="catalog-admin-table">
            <thead>
              <tr>
                <th>Ticket / customer</th>
                <th>Issue</th>
                <th>Related order</th>
                <th>Updated</th>
                <th>Assigned to</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link className="admin-text-link" href={`/admin/support/${t.id}`}>
                      {t.id.slice(0, 8)}
                    </Link>
                    <small>
                      {t.name} · {t.email}
                    </small>
                  </td>
                  <td>{ticketCategories[t.category]}</td>
                  <td>{t.order_id?.slice(0, 8) ?? "—"}</td>
                  <td>{indiaDateTime(t.updated_at)}</td>
                  <td>{staff.find((a) => a.user_id === t.assigned_to)?.email ?? "—"}</td>
                  <td>
                    <span className="ops-pill">{ticketStatuses[t.status]}</span>
                  </td>
                  <td>
                    <Link href={`/admin/support/${t.id}`}>View →</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p>No tickets in this view.</p>}
          {result.data?.length === 150 && <p>Search covers the latest 150 matching tickets.</p>}
        </section>
      )}
    </>
  );
}

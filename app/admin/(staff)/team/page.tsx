import Link from "next/link";
import { adminRoles } from "@/lib/adminPermissions";
import { readTeam, requireTeamOwner } from "@/lib/adminTeam";
import { indiaDateTime } from "@/lib/adminTime";

export const metadata = { title: "Team & permissions" };

export default async function TeamPage() {
  await requireTeamOwner();
  const team = await readTeam();
  return <>
    <div className="admin-page-heading"><div><h1>Team & permissions</h1><p>Manage staff access for existing Taazivo accounts.</p></div>
      {team && <Link className="admin-primary" href="/admin/team/new">Add team member</Link>}</div>
    {team ? <section className="admin-card admin-table-panel">
      <div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th>Employee</th><th>Employee ID</th><th>Role</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead>
        <tbody>{team.map((member) => <tr key={member.user_id}>
          <td><b>{member.display_name}</b><small>{member.email}</small></td><td>{member.employee_code ?? "—"}</td>
          <td>{adminRoles[member.role]}</td><td><span className="admin-status-pill" data-active={member.active}>{member.active ? "Active" : "Suspended"}</span></td>
          <td>{member.updated_at ? indiaDateTime(member.updated_at) : "—"}</td>
          <td>{member.role !== "super_admin" ? <Link className="admin-text-link" href={`/admin/team/${member.user_id}`}>Edit</Link> : "Owner"}</td>
        </tr>)}</tbody>
      </table></div>
      {!team.length && <p className="admin-table-empty">No staff profiles found.</p>}
    </section> : <p role="alert" className="admin-error">The team directory is unavailable. Check the team workspace migration.</p>}
  </>;
}

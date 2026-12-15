"use client";

import Link from "next/link";
import { useState } from "react";
import { ShieldCheck, Users } from "lucide-react";
import { adminRoles } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import type { TeamMember } from "@/lib/adminTeam";
import { AdminMetrics } from "./OperationSummary";

const statusOf = (member: TeamMember) => member.invitation_pending ? "Invited" : member.active ? "Active" : "Suspended";

export function TeamDirectory({ team }: { team: TeamMember[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const list = team.filter((member) =>
    (!status || statusOf(member) === status) && (!role || member.role === role) &&
    [member.display_name, member.email, member.employee_code].some((value) => value?.toLowerCase().includes(search.trim().toLowerCase())));
  return <>
    <AdminMetrics metrics={[
      { label: "Total team members", value: team.length },
      { label: "Active accounts", value: team.filter((member) => member.active).length },
      { label: "Pending invitations", value: team.filter((member) => member.invitation_pending).length },
      { label: "Suspended accounts", value: team.filter((member) => statusOf(member) === "Suspended").length },
    ]} />
    <nav className="ops-tabs"><Link href="/admin/team" aria-current="page">Team members</Link><Link href="#roles">Roles & permissions</Link><Link href="/admin/team/tasks">Team tasks</Link></nav>
    <section className="admin-card admin-table-panel" aria-label="Team member directory">
      <div className="catalog-admin-toolbar admin-table-toolbar">
        <label>Search employees<input type="search" placeholder="Name, email or employee ID" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>{["Active", "Invited", "Suspended"].map((label) => <option key={label}>{label}</option>)}
        </select></label>
        <label>Role<select value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="">All roles</option>{Object.entries(adminRoles).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select></label>
      </div>
      <div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th>Employee</th><th>Employee ID</th><th>Role</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead>
        <tbody>{list.map((member) => <tr key={member.user_id}>
          <td><div className="admin-team-employee"><span className="admin-team-avatar" aria-hidden>{member.display_name.slice(0, 1).toUpperCase()}</span>
            <div><b>{member.display_name}</b><small>{member.email}</small></div></div></td>
          <td>{member.employee_code ?? "—"}</td><td>{adminRoles[member.role]}</td>
          <td><span className="admin-status-pill" data-active={member.active}>{statusOf(member)}</span></td>
          <td>{member.updated_at ? indiaDateTime(member.updated_at) : "—"}</td>
          <td>{member.role !== "super_admin" ? <Link className="admin-text-link" href={`/admin/team/${member.user_id}`}>Edit</Link> : "Owner"}</td>
        </tr>)}</tbody>
      </table></div>
      {!list.length && <p className="admin-table-empty"><Users size={16} aria-hidden /> {team.length ? "No employees match these filters." : "Add a team member to start assigning access."}</p>}
    </section>
    <section className="admin-card admin-form">
      <h2 id="roles"><ShieldCheck size={18} aria-hidden /> Roles &amp; permissions</h2>
      <p>Open an employee to edit their role, additional modules or access status.</p>
    </section>
  </>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { readTeam, requireTeamOwner } from "@/lib/adminTeam";
import { indiaDateTime } from "@/lib/adminTime";
import { TeamForm } from "../../../TeamForm";

export default async function TeamMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { auth } = await requireTeamOwner();
  const { id } = await params;
  const team = await readTeam();
  if (!team) return <p role="alert">The team directory is unavailable.</p>;
  const member = team.find((entry) => entry.user_id === id);
  if (id !== "new" && (!member || member.role === "super_admin")) notFound();
  const activity = member && await auth.from("taazivo_admin_audit").select("id,action,created_at,new_value")
    .eq("new_value->>user_id", member.user_id).in("action", ["team_member_saved", "team_task_assigned", "team_task_status_changed"])
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(20);
  return <>
    <Link className="cms-back" href="/admin/team">← Team & permissions</Link>
    <div className="admin-page-heading"><div><h1>{member?.display_name ?? "Add team member"}</h1>
      <p>{member ? "Update their staff profile, role and access status." : "Enter the employee’s confirmed Taazivo account email to grant staff access."}</p></div></div>
    <TeamForm member={member} />
    {activity && <section className="admin-card catalog-admin-form admin-form"><h2>Recent staff activity</h2>
      {activity.error ? <p role="alert">Activity couldn’t be loaded.</p> : !activity.data.length ? <p>No recorded activity yet.</p> :
        <div className="catalog-admin-scroll"><table className="catalog-admin-table">
          <thead><tr><th>Activity</th><th>Details</th><th>Time (IST)</th></tr></thead>
          <tbody>{activity.data.map((entry) => <tr key={entry.id}>
            <td>{entry.action === "team_member_saved" ? "Staff profile saved" : entry.action === "team_task_assigned" ? "Task assigned" : "Task status updated"}</td>
            <td>{entry.new_value.title ?? (entry.new_value.active ? "Access active" : "Access suspended")}</td>
            <td>{indiaDateTime(entry.created_at)}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
  </>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { readTeam, requireTeamOwner } from "@/lib/adminTeam";
import { TeamForm } from "../../../TeamForm";

export default async function TeamMemberPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeamOwner();
  const { id } = await params;
  const team = await readTeam();
  if (!team) return <p role="alert">The team directory is unavailable.</p>;
  const member = team.find((entry) => entry.user_id === id);
  if (id !== "new" && (!member || member.role === "super_admin")) notFound();
  return <>
    <Link className="cms-back" href="/admin/team">← Team & permissions</Link>
    <div className="admin-page-heading"><div><h1>{member?.display_name ?? "Add team member"}</h1>
      <p>{member ? "Update their staff profile, role and access status." : "Enter the employee’s confirmed Taazivo account email to grant staff access."}</p></div></div>
    <TeamForm member={member} />
  </>;
}

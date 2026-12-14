import Link from "next/link";
import { Plus } from "lucide-react";
import { readTeam, requireTeamOwner } from "@/lib/adminTeam";
import { TeamDirectory } from "../../TeamDirectory";

export const metadata = { title: "Team & permissions" };

export default async function TeamPage() {
  await requireTeamOwner();
  const team = await readTeam();
  return <>
    <div className="admin-page-heading"><div><h1>Team & permissions</h1><p>Manage employee accounts, invitations and access.</p></div>
      {team && <Link className="admin-primary" href="/admin/team/new"><Plus size={16} aria-hidden /> Add team member</Link>}</div>
    {team ? <TeamDirectory team={team} /> : <p role="alert" className="admin-error">The team directory is unavailable. Try again or contact your administrator.</p>}
  </>;
}

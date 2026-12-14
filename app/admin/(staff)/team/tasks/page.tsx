import { requireAdmin } from "@/lib/adminData";
import { readTeam, readTeamTasks } from "@/lib/adminTeam";
import { businessDay } from "@/lib/catalogAdmin";
import { TeamTasksWorkspace } from "../../../TeamTasks";

export const metadata = { title: "Team tasks" };

export default async function TeamTasksPage() {
  const viewer = await requireAdmin();
  const owner = viewer.role === "super_admin";
  const [tasks, team] = await Promise.all([readTeamTasks(viewer.auth), owner ? readTeam() : null]);
  return tasks ? <TeamTasksWorkspace tasks={tasks} today={businessDay()}
    assignees={team?.filter((member) => member.active).map(({ user_id, display_name }) => ({ id: user_id, name: display_name })) ?? []} />
    : <div className="admin-page-heading"><div><h1>Team tasks</h1><p role="alert">Tasks are currently unavailable.</p></div></div>;
}

import "server-only";

import { notFound } from "next/navigation";
import { requireAdmin, readAdminAccess } from "./adminData";
import type { AdminRole } from "./adminPermissions";
import type { TeamTask } from "./teamTasks";

export type TeamMember = {
  user_id: string; email: string; display_name: string; employee_code: string | null;
  invitation_pending?: boolean;
  phone: string | null; role: AdminRole; active: boolean; updated_at: string | null;
};

export async function requireTeamOwner() {
  const viewer = await requireAdmin();
  if (viewer.role !== "super_admin") notFound();
  return viewer;
}

export async function readTeam() {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return null;
  const [result, invitations] = await Promise.all([viewer.auth.rpc("taazivo_team_directory"), viewer.auth.rpc("taazivo_team_invite_status")]);
  if (result.error) console.error("Team directory query failed", { code: result.error.code });
  if (result.error || !Array.isArray(result.data)) return null;
  if (invitations.error && invitations.error.code !== "PGRST202") console.error("Team invitation status failed", { code: invitations.error.code });
  const pending = new Set((invitations.data ?? []).filter((entry: { invitation_pending: boolean }) => entry.invitation_pending)
    .map((entry: { user_id: string }) => entry.user_id));
  return (result.data as TeamMember[]).map((member) => ({ ...member, invitation_pending: pending.has(member.user_id) }));
}

export async function readTeamTasks(auth: Awaited<ReturnType<typeof requireAdmin>>["auth"]) {
  const tasks: TeamTask[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const query = auth.from("taazivo_team_tasks").select("id,title,assignee_id,assignee_name,due_at,priority,status,version,description,business_module,internal_notes");
    const { data, error } = await query.order("due_at").order("id").range(offset, offset + size - 1).returns<TeamTask[]>();
    if (error) { console.error("Team tasks query failed", { code: error.code }); return null; }
    tasks.push(...data);
    if (data.length < size) return tasks;
  }
}

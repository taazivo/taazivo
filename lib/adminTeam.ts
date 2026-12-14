import "server-only";

import { notFound } from "next/navigation";
import { requireAdmin, readAdminAccess } from "./adminData";
import type { AdminRole } from "./adminPermissions";

export type TeamMember = {
  user_id: string; email: string; display_name: string; employee_code: string | null;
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
  const result = await viewer.auth.rpc("taazivo_team_directory");
  return result.error || !Array.isArray(result.data) ? null : result.data as TeamMember[];
}

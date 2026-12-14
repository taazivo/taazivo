"use server";

import { revalidatePath } from "next/cache";
import { readAdminAccess } from "@/lib/adminData";
import { isAdminRole } from "@/lib/adminPermissions";

type TeamResult = { error?: string; success?: string };

export async function saveTeamMember(_: TeamResult, form: FormData): Promise<TeamResult> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return { error: "Owner access required." };
  const read = (name: string) => String(form.get(name) ?? "").trim();
  const email = read("email"), display_name = read("display_name"), employee_code = read("employee_code");
  const phone = read("phone"), role = read("role"), status = read("status");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !display_name || display_name.length > 100 || !/^[A-Za-z0-9_-]{1,32}$/.test(employee_code) ||
      (phone && !/^\+?[0-9]{10,14}$/.test(phone)) || !isAdminRole(role) || role === "super_admin" ||
      !["active", "suspended"].includes(status)) return { error: "Check the employee name, code, email, phone, role and status." };
  const { error } = await viewer.auth.rpc("taazivo_save_team_member", {
    member: { email, display_name, employee_code, phone, role, active: status === "active" },
  });
  if (error) {
    if (error.code === "22023") return { error: error.message };
    if (error.code === "23505") return { error: "That employee code is already in use." };
    return { error: "Team access could not be updated." };
  }
  revalidatePath("/admin/team");
  revalidatePath("/admin/team/[id]", "page");
  return { success: status === "suspended" ? "Staff access suspended." : "Staff profile and access saved." };
}

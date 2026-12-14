"use server";

import { revalidatePath } from "next/cache";
import { readAdminAccess } from "@/lib/adminData";
import { isCmsId } from "@/lib/cmsModel";
import { taskStatuses } from "@/lib/teamTasks";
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

export async function assignTeamTask(request: string, form: FormData): Promise<TeamResult> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return { error: "Owner access required." };
  const title = String(form.get("title") ?? "").trim();
  const assignee = String(form.get("assignee") ?? "");
  const due = String(form.get("due") ?? "");
  const priority = form.get("priority");
  if (!isCmsId(request) || !isCmsId(assignee) || !title || title.length > 120 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(due) || !Number.isFinite(Date.parse(due + "+05:30")) ||
      (priority !== "normal" && priority !== "high")) return { error: "Enter a task, active assignee and due time." };
  const { error } = await viewer.auth.rpc("taazivo_assign_team_task", {
    p_id: request, p_title: title, p_assignee: assignee, p_due: due + "+05:30", p_priority: priority,
  });
  if (error) return { error: error.code === "22023" ? error.message : "Could not assign this task." };
  revalidatePath("/admin/team/tasks");
  revalidatePath("/delivery");
  return { success: "Task assigned." };
}

export async function updateTeamTask(id: string, version: number, status: string): Promise<TeamResult> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff") return { error: "Staff access required." };
  if (!isCmsId(id) || !Number.isSafeInteger(version) || !Object.hasOwn(taskStatuses, status)) return { error: "Invalid task update." };
  const { error } = await viewer.auth.rpc("taazivo_update_team_task", { p_id: id, p_version: version, p_status: status });
  revalidatePath("/admin/team/tasks");
  revalidatePath("/delivery");
  return error ? { error: error.code === "40001" ? "This task changed. Check its current status and retry." : "Could not update this task." }
    : { success: "Status updated." };
}

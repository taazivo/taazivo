"use server";

import { createClient } from "@supabase/supabase-js";
import { storefrontOrigin } from "@/lib/storefrontAuth";
import { inviteConfigError, teamInviteError } from "@/lib/authFeedback";
import { revalidatePath } from "next/cache";
import { readAdminAccess } from "@/lib/adminData";
import { isCmsId } from "@/lib/cmsModel";
import { taskModules, taskStatuses } from "@/lib/teamTasks";
import { isAdminRole,operationalModules } from "@/lib/adminPermissions";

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
  const modules=form.getAll("modules").map(String);
  if(modules.some(m=>!Object.hasOwn(operationalModules,m)||(role==="delivery_agent"?!["packing","procurement","release"].includes(m):m==="release"))||(modules.length&&role==="website_manager"))return {error:"Choose valid operational permissions."};
  if (form.has("invite")) {
    const url = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key || key.startsWith("sb_publishable_") || key === process.env.SUPABASE_ANON_KEY?.trim()) {
      return { error: inviteConfigError };
    }
    const zones = form.getAll("zones").map(String);
    if (zones.length > 100 || !zones.every(isCmsId)) return { error: "Choose valid delivery areas." };
    const { data: owner } = await viewer.auth.auth.getUser();
    if (!owner.user) return { error: "Sign in again before inviting an employee." };
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const invite = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: new URL("/auth/callback?flow=invite", storefrontOrigin()).href, data: { display_name },
    });
    if (invite.error || !invite.data.user) {
      console.error("Team invitation failed", { code: invite.error?.code, status: invite.error?.status });
      return { error: teamInviteError(invite.error ?? {}) };
    }
    const staged = await admin.rpc("taazivo_stage_team_invite", { p_owner: owner.user.id, p_user: invite.data.user.id,
      p_entry: { email, display_name, employee_code, phone, role, modules, zones } });
    if (staged.error) {
      console.error("Team invitation profile failed", { code: staged.error.code });
      return { error: "The invite email was sent, but staff access could not be saved. After the employee confirms their account, add them using the existing-account option." };
    }
    revalidatePath("/admin/team");
    return { success: "Invitation sent. Staff access becomes active when the employee confirms their email." };
  }
  const { error } = await viewer.auth.rpc("taazivo_save_team_member", {
    member: { email, display_name, employee_code, phone, role, modules, active: status === "active" },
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

export async function assignTeamTask(request: string, form: FormData, version: number | null = null): Promise<TeamResult> {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || viewer.role !== "super_admin") return { error: "Owner access required." };
  const title = String(form.get("title") ?? "").trim();
  const assignee = String(form.get("assignee") ?? "");
  const due = String(form.get("due") ?? "");
  const priority = form.get("priority");
  if (!isCmsId(request) || !isCmsId(assignee) || !title || title.length > 120 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(due) || !Number.isFinite(Date.parse(due + "+05:30")) ||
      (priority !== "normal" && priority !== "high")) return { error: "Enter a task, active assignee and due time." };
  const description = String(form.get("description") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  const module = taskModules.find((value) => value === form.get("module")) ?? "general";
  if (description.length > 3000 || notes.length > 3000 || (version !== null && (!Number.isSafeInteger(version) || version < 1))) {
    return { error: "Check the task description and internal notes." };
  }
  const { error } = await viewer.auth.rpc("taazivo_save_task", {
    p_id: request, p_version: version,
    p_entry: { title, assignee, due: due + "+05:30", priority, description, module, notes },
  });
  if (error) return { error: error.code === "22023" ? error.message : error.code === "40001" ? "This task changed. Reopen it and try again." : "Could not save this task." };
  revalidatePath("/admin/team/tasks");
  revalidatePath("/delivery");
  return { success: version === null ? "Task assigned." : "Task updated." };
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

export async function readTaskActivity(id: string) {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || !isCmsId(id)) return null;
  const { data, error } = await viewer.auth.rpc("taazivo_task_activity", { p_id: id });
  return error ? null : data as { id: number; action: string; created_at: string; status: string | null }[];
}

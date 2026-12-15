"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { findAdminAccess } from "@/lib/adminData";
import { canManageSettings } from "@/lib/adminPermissions";
import { storefrontAuth } from "@/lib/storefrontAuth";

type AdminFormState = { error?: string; success?: string };

export async function signInAdmin(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 128) {
    return { error: "Enter a valid email address and password." };
  }
  const auth = await storefrontAuth();
  if (!auth) return { error: "Staff sign-in is unavailable." };

  let destination = "/admin";
  try {
    const { error } = await auth.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.status === 429) return { error: "Too many attempts. Wait and try again." };
      if (!error.status || error.status >= 500) return { error: "Sign-in is unavailable. Try again shortly." };
      return { error: "Sign-in failed. Check your credentials and confirm your email." };
    }
    const access = await findAdminAccess(auth);
    if (access.state !== "staff") {
      const { error: signOutError } = await auth.auth.signOut({ scope: "local" });
      if (signOutError) return { error: "Staff access could not be confirmed. Try again." };
      return { error: access.state === "unavailable" ? "Staff access is unavailable. Check the admin database setup." : "This account has no staff access." };
    }
    if (access.role === "delivery_agent") destination = "/delivery";
  } catch {
    return { error: "Sign-in is unavailable. Try again shortly." };
  }
  redirect(destination);
}

export async function signOutAdmin(_: AdminFormState): Promise<AdminFormState> {
  const auth = await storefrontAuth();
  if (auth) {
    const { error } = await auth.auth.signOut({ scope: "local" });
    if (error) return { error: "Could not sign out. Try again." };
  }
  redirect("/admin/login");
}

export async function saveOrderCutoff(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const access = await findAdminAccess(await storefrontAuth());
  if (access.state !== "staff" || !canManageSettings(access.role)) {
    return { error: "Business settings require Super Admin access." };
  }
  const cutoff = String(form.get("cutoff") ?? "");
  const minutes = String(form.get("review_minutes") ?? "");
  if ((form.has("review_minutes") || form.has("city")) && (!/^\d{1,4}$/.test(minutes) || Number(minutes)>1440)) return { error: "Enter a review window between 0 and 1440 minutes." };
  const version = Number(form.get("version"));
  if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(cutoff) || !Number.isSafeInteger(version) || version < 1) {
    return { error: "Enter a valid order cutoff time." };
  }
  const schedule = { p_cutoff: cutoff, p_version: version };
  const { error } = form.has("city")
    ? await access.auth.rpc("taazivo_save_business", {
        ...schedule, p_minutes: Number(minutes),
        p_city: String(form.get("city") ?? "").trim(),
        p_email: String(form.get("email") ?? "").trim(),
        p_phone: String(form.get("phone") ?? "").trim(),
      })
    : form.has("review_minutes")
      ? await access.auth.rpc("taazivo_update_schedule", { ...schedule, p_minutes: Number(minutes) })
      : await access.auth.rpc("taazivo_update_cutoff", schedule);
  if (error) {
    if (error.code === "40001") {
      revalidatePath("/admin/settings");
      return { error: "Someone changed these settings. Review the current time and try again." };
    }
    return { error: error.code==="22023"?error.message:"Business settings could not be saved." };
  }
  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  return { success: "Business settings saved." };
}

import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { storefrontAuth } from "@/lib/storefrontAuth";
import { canReadCatalog, isAdminRole, type AdminRole } from "@/lib/adminPermissions";
import type { User } from "@supabase/supabase-js";

type AuthClient = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;
type AdminAccess =
  | { state: "staff"; modules:string[]; role: AdminRole; email: string; auth: AuthClient }
  | { state: "signed-out" | "forbidden" | "unavailable" };

export type BusinessSettings = { city:string; support_email:string; support_phone:string; order_cutoff: string; review_minutes: number; timezone: string; version: number; updated_at: string | null };
export type CatalogOverview = {
  active_products: number;
  active_categories: number;
  active_variants: number;
  priced_variants: number;
  variants_due: number;
  last_price_update: string | null;
};

export async function readStaffRole(auth: AuthClient, user: User) {
  if (!user.email_confirmed_at) return { role: null, error: null };
  const { data, error } = await auth.from("taazivo_staff_roles").select("role").eq("user_id", user.id).maybeSingle();
  return { role: !error && isAdminRole(data?.role) ? data.role : null, error };
}

export async function findAdminAccess(auth: Awaited<ReturnType<typeof storefrontAuth>>): Promise<AdminAccess> {
  if (!auth) return { state: "unavailable" };
  const { data, error } = await auth.auth.getUser();
  if (!data.user) {
    const unavailable = error && error.name !== "AuthSessionMissingError" && (!error.status || error.status >= 500);
    return { state: unavailable ? "unavailable" : "signed-out" };
  }
  if (!data.user.email_confirmed_at) return { state: "forbidden" };
  const staff = await readStaffRole(auth, data.user);
  if (staff.error) return { state: "unavailable" };
  if (!staff.role) return { state: "forbidden" };
  const grants=["super_admin","website_manager"].includes(staff.role)?null:await auth.rpc("taazivo_modules");
  return { state: "staff", modules:Array.isArray(grants?.data)?grants.data:[], role: staff.role, email: data.user.email ?? "", auth };
}

export const readAdminAccess = cache(async () => findAdminAccess(await storefrontAuth({ writable: false })));

export async function requireAdmin() {
  const access = await readAdminAccess();
  if (access.state === "staff") return access;
  redirect(access.state === "signed-out" ? "/admin/login" : `/admin/login?status=${access.state}`);
}

export const readBusinessSettings = cache(async (auth: AuthClient) => {
  const { data, error } = await auth.from("taazivo_business_settings")
    .select("city,support_email,support_phone,order_cutoff,review_minutes,timezone,version,updated_at").eq("singleton", true).single<BusinessSettings>();
  return error ? null : data;
});

export async function readCatalogOverview(auth: AuthClient, role: AdminRole): Promise<CatalogOverview | null> {
  if (!canReadCatalog(role)) return null;
  const { data, error } = await auth.rpc("taazivo_catalog_overview");
  if (error || !data) return null;
  return data as CatalogOverview;
}

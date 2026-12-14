import "server-only";

import type { User } from "@supabase/supabase-js";
import { readStaffRole } from "@/lib/adminData";
import type { AdminRole } from "@/lib/adminPermissions";
import { storefrontAuth } from "@/lib/storefrontAuth";

export const accountUnavailable = "Account service is unavailable right now. Try again later.";
export type AccountSummary = { email?: string; name?: string; phone?: string; staffRole?: AdminRole | null; error?: string };
export const profilePhotosBucket = "taazivo-profile-photos";
export const profilePhotoPath = (userId: string) => `${userId}/avatar.webp`;

export async function accountDetails(auth: NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>, user: User): Promise<AccountSummary> {
  const { role } = await readStaffRole(auth, user);
  const name = user.user_metadata?.display_name ?? user.user_metadata?.full_name;
  const phone = user.user_metadata?.phone_number;
  return { email: user.email, name: typeof name === "string" ? name.slice(0, 80) : "",
    phone: typeof phone === "string" ? phone.slice(0, 24) : user.phone, staffRole: role };
}

export async function readAccount({ writable = true }: { writable?: boolean } = {}): Promise<AccountSummary> {
  try {
    const auth = await storefrontAuth({ writable });
    if (!auth) return { error: accountUnavailable };
    const { data, error } = await auth.auth.getUser();
    if (error && (!error.status || error.status >= 500) && error.name !== "AuthSessionMissingError") {
      return { error: accountUnavailable };
    }
    return data.user ? await accountDetails(auth, data.user) : {};
  } catch {
    return { error: accountUnavailable };
  }
}

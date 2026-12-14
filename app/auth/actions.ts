"use server";

import type { AuthError } from "@supabase/supabase-js";
import { accountDetails, accountUnavailable as unavailable, readAccount, type AccountSummary } from "@/lib/accountProfile";
import { storefrontAuth, storefrontOrigin } from "@/lib/storefrontAuth";
import { profileName, profilePhone } from "@/lib/profileFields";

export type AccountMode = "login" | "register" | "forgot" | "reset";
export type AccountResult = AccountSummary & { message?: string };

function authError(error: AuthError, fallback: string): AccountResult {
  if (error.status === 429) return { error: "Too many attempts. Wait a moment and try again." };
  if (!error.status || error.status >= 500) return { error: unavailable };
  if (error.code === "email_not_confirmed") return { error: "Confirm your email before signing in. Check your inbox." };
  if (error.code === "weak_password") return { error: "Choose a stronger password." };
  if (error.code === "same_password") return { error: "Choose a different password from your current one." };
  return { error: fallback };
}

export async function getAccount(): Promise<AccountResult> {
  return readAccount();
}

export async function submitAccount(mode: AccountMode, form: FormData): Promise<AccountResult> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!["login", "register", "forgot", "reset"].includes(mode)) return { error: "Invalid account request." };
  if (mode !== "reset" && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { error: "Enter a valid email address." };
  }
  if (mode !== "forgot" && (!password || password.length > 128 || (mode !== "login" && password.length < 8))) {
    return { error: mode === "login" ? "Enter a valid password." : "Use a password with 8 to 128 characters." };
  }

  try {
    const auth = await storefrontAuth();
    if (!auth) return { error: unavailable };
    const callback = new URL("/auth/callback", storefrontOrigin());

    switch (mode) {
      case "login": {
        const { data, error } = await auth.auth.signInWithPassword({ email, password });
        return error ? authError(error, "The email or password is incorrect.") : await accountDetails(auth, data.user);
      }
      case "register": {
        const name = profileName(form.get("name"));
        const phone = profilePhone(form.get("phone"));
        if (!name) return { error: "Enter your full name with up to 80 characters." };
        if (!phone) return { error: "Enter a valid 10-digit mobile number." };
        if (password !== form.get("confirmPassword")) return { error: "The passwords do not match." };
        const { data, error } = await auth.auth.signUp({ email, password, options: {
          emailRedirectTo: callback.href,
          data: { display_name: name, phone_number: phone },
        } });
        if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
          return authError(error, "Could not create your account. Check your details and try again.");
        }
        if (data.session && data.user) return await accountDetails(auth, data.user);
        return { message: "If registration can proceed, you’ll receive a confirmation email. Check your inbox and spam folder." };
      }
      case "forgot": {
        callback.searchParams.set("flow", "recovery");
        const { error } = await auth.auth.resetPasswordForEmail(email, { redirectTo: callback.href });
        if (error && error.code !== "user_not_found") return authError(error, "Could not request a reset. Try again.");
        return { message: "If an account exists for that email, you’ll receive a password reset link." };
      }
      case "reset": {
        const { data } = await auth.auth.getUser();
        if (!data.user) return { error: "Your reset session has expired. Request a new link." };
        if (password !== form.get("confirmPassword")) return { error: "The passwords do not match." };
        const { error } = await auth.auth.updateUser({ password });
        return error ? authError(error, "Could not update your password.") : { ...await accountDetails(auth, data.user), message: "Your password has been updated." };
      }
    }
  } catch {
    return { error: unavailable };
  }
}

export async function signOutAccount(): Promise<AccountResult> {
  try {
    const auth = await storefrontAuth();
    if (!auth) return { error: unavailable };
    const { error } = await auth.auth.signOut({ scope: "local" });
    return error ? authError(error, "Could not sign out. Try again.") : { message: "You’re signed out." };
  } catch {
    return { error: unavailable };
  }
}

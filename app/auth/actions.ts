"use server";

import { emailFeedback } from "@/lib/authFeedback";
import { createClient, type AuthError } from "@supabase/supabase-js";
import { accountDetails, accountUnavailable as unavailable, readAccount, type AccountSummary } from "@/lib/accountProfile";
import { storefrontAuth, storefrontOrigin } from "@/lib/storefrontAuth";
import { profileName, profilePhone } from "@/lib/profileFields";

export type AccountMode = "login" | "register" | "forgot" | "reset";
export type AccountResult = AccountSummary & { message?: string; retryAfter?: number; verification?: boolean };

function authError(error: AuthError, fallback: string): AccountResult {
  const feedback = emailFeedback(error);
  if (feedback) return feedback;
  if (!error.status || error.status >= 500) return { error: unavailable };
  if (error.code === "email_not_confirmed") return { verification: true, message: "Confirm your email before signing in." };
  if (error.code === "weak_password") return { error: "Choose a stronger password." };
  if (error.code === "same_password") return { error: "Choose a different password from your current one." };
  return { error: fallback };
}

export async function getAccount(): Promise<AccountResult> {
  return readAccount();
}

export async function submitAccount(mode: AccountMode | "resend", form: FormData): Promise<AccountResult> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!["login", "register", "forgot", "reset", "resend"].includes(mode)) return { error: "Invalid account request." };
  if (mode !== "reset" && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { error: "Enter a valid email address." };
  }
  if (mode !== "forgot" && mode !== "resend" && (!password || password.length > 128 || (mode !== "login" && password.length < 8))) {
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
        return { verification: true, retryAfter: 60, message: "If your address needs verification, follow the confirmation link in your email. If you already have an account, sign in." };
      }
      case "resend": {
        const { error } = await auth.auth.resend({ type: "signup", email, options: { emailRedirectTo: callback.href } });
        if (error && !["email_exists","user_already_exists","user_not_found"].includes(error.code ?? "")) {
          return authError(error, "Could not request a confirmation link. Try again later.");
        }
        return { verification: true, retryAfter: 60, message: "If verification is pending, check your inbox for a new link." };
      }
      case "forgot": {
        callback.searchParams.set("flow", "recovery");
        const { error } = await auth.auth.resetPasswordForEmail(email, { redirectTo: callback.href });
        if (error && error.code !== "user_not_found") return authError(error, "Could not request a reset. Try again.");
        return { retryAfter: 60, message: "If an account exists for that email, you’ll receive a password reset link." };
      }
      case "reset": {
        const { data } = await auth.auth.getUser();
        if (!data.user) return { error: "Your reset session has expired. Request a new link." };
        const expectedEmail = String(form.get("expectedEmail") ?? "").trim().toLowerCase();
        if (!expectedEmail || expectedEmail !== data.user.email?.toLowerCase()) {
          return { error: "The signed-in account changed. Request a new password link." };
        }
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

// Verify the address before changing browser sessions, even if another account is signed in.
export async function acceptEmailSession(email: string, access: string, refresh: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key || !email || !access || !refresh || email.length > 254 ||
      access.length > 16384 || refresh.length > 1024) return "invalid";
  try {
    const isolated = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user } } = await isolated.auth.getUser(access);
    if (!user?.email_confirmed_at || !user.email) return "invalid";
    if (user.email.toLowerCase() !== email.trim().toLowerCase()) return "mismatch";
    const { data: { session } } = await isolated.auth.refreshSession({ refresh_token: refresh });
    if (!session || session.user.id !== user.id) return "invalid";
    const auth = await storefrontAuth();
    if (!auth) return "invalid";
    const { error } = await auth.auth.setSession(session);
    return error ? "invalid" : "ready";
  } catch {
    return "invalid";
  }
}

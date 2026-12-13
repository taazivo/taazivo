"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { signOutAccount } from "@/app/auth/actions";
import { storefrontAuth } from "@/lib/storefrontAuth";

type ProfileState = { error?: string; message?: string };

export async function saveProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const value = form.get("name");
  if (typeof value !== "string" || value.length > 80 || /[\u0000-\u001f\u007f]/.test(value)) {
    return { error: "Enter a name with up to 80 characters." };
  }
  try {
    const auth = await storefrontAuth();
    if (!auth) return { error: "The account service is unavailable right now." };
    const { data } = await auth.auth.getUser();
    if (!data.user) return { error: "Sign in before updating your profile." };
    const { error } = await auth.auth.updateUser({ data: { display_name: value.trim() } });
    if (error) return { error: "Your profile could not be saved. Try again." };
    revalidatePath("/account");
    return { message: "Profile saved." };
  } catch {
    return { error: "The account service is unavailable right now." };
  }
}

export async function leaveProfile(): Promise<ProfileState> {
  const result = await signOutAccount();
  if (result.error) return { error: result.error };
  redirect("/");
}

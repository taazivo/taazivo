"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { profileName, profilePhone } from "@/lib/profileFields";
import { profilePhotoPath, profilePhotosBucket } from "@/lib/accountProfile";
import { storefrontAuth } from "@/lib/storefrontAuth";

type ProfileState = { error?: string; message?: string };

export async function saveProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const name = profileName(form.get("name"));
  const phone = profilePhone(form.get("phone"));
  if (name === null) return { error: "Enter a name with up to 80 characters." };
  if (phone === null) return { error: "Enter a valid 10-digit mobile number." };
  try {
    const auth = await storefrontAuth();
    if (!auth) return { error: "The account service is unavailable right now." };
    const { data } = await auth.auth.getUser();
    if (!data.user) return { error: "Sign in before updating your profile." };
    const { error } = await auth.auth.updateUser({ data: { display_name: name, phone_number: phone } });
    if (error) return { error: "Your profile could not be saved. Try again." };
    revalidatePath("/account");
    return { message: "Profile saved." };
  } catch {
    return { error: "The account service is unavailable right now." };
  }
}

export async function saveProfilePhoto(_: ProfileState, form: FormData): Promise<ProfileState> {
  const file = form.get("photo");
  if (!(file instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 5_000_000) {
    return { error: "Choose a JPG, PNG or WebP image up to 5 MB." };
  }
  let photo: Buffer;
  try {
    photo = await sharp(await file.arrayBuffer(), { limitInputPixels: 32_000_000 }).rotate()
      .resize(256, 256, { fit: "cover" }).webp({ quality: 85 }).toBuffer();
  } catch {
    return { error: "This image could not be opened. Choose a different photo." };
  }
  try {
    const auth = await storefrontAuth();
    if (!auth) return { error: "The account service is unavailable right now." };
    const { data } = await auth.auth.getUser();
    if (!data.user?.email_confirmed_at) return { error: "Sign in before changing your photo." };
    const { error } = await auth.storage.from(profilePhotosBucket).upload(profilePhotoPath(data.user.id), photo, {
      upsert: true, contentType: "image/webp", cacheControl: "0",
    });
    if (!error) {
      revalidatePath("/account");
      return { message: "Profile photo updated." };
    }
  } catch { /* Return the same retry message for a network error. */ }
  return { error: "Your photo could not be saved. Try again." };
}

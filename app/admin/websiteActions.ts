"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { cmsActionAccess, cmsBucket, cmsCacheTag, cmsMediaColumns } from "@/lib/cmsData";
import { cmsCollections, cmsEditorPath, cmsPage, isCmsId, type CmsMedia } from "@/lib/cmsModel";
import { storefrontOverrides } from "@/lib/storefrontCms";
import { optimizeCmsImage } from "@/lib/cmsImages";

type ChangeResult = { error?: string; message?: string; version?: number };

export async function changeWebsite(key: string, version: number, action: "save" | "publish" | "restore", content?: unknown, revision?: string): Promise<ChangeResult> {
  if (!cmsPage(key) || !Number.isSafeInteger(version) || version < 0 ||
    !["save", "publish", "restore"].includes(action) || (action === "restore" && !isCmsId(revision))) {
    return { error: "Invalid website change." };
  }
  const editor = await cmsActionAccess();
  if (!editor) return { error: "Website Manager access is required." };
  const normalized = action === "save" ? storefrontOverrides(key, content) : null;
  if (normalized && Buffer.byteLength(JSON.stringify(normalized)) > 110000) return { error: "This draft is too large. Shorten the text or remove a section." };
  const { data, error } = await editor.auth.rpc("taazivo_cms_change", {
    p_key: key, p_version: version, p_action: action, p_content: normalized, p_revision: revision ?? null,
  });
  if (error) {
    if (error.code === "40001") return { error: "This draft changed in another session. Reload the editor before retrying." };
    return { error: action === "publish" ? "Could not publish. Check for missing or archived media, then try again." : "Could not save this draft. Try again." };
  }
  revalidatePath("/admin/website");
  revalidatePath(cmsEditorPath(key));
  if (action === "publish") revalidateTag(cmsCacheTag);
  return { version: Number(data), message: action === "publish" ? "Published on the storefront."
    : action === "restore" ? "Revision restored as a draft." : "Draft saved." };
}

function mediaFields(form: FormData) {
  const collection = cmsCollections.find((entry) => entry === form.get("collection"));
  const alt = form.get("alt");
  if (!collection || typeof alt !== "string" || alt.length > 240) return null;
  return { collection, alt_text: alt.trim() };
}

export async function uploadWebsiteMedia(form: FormData): Promise<{ media?: CmsMedia; error?: string }> {
  const editor = await cmsActionAccess();
  if (!editor) return { error: "Website Manager access is required." };
  const values = mediaFields(form);
  const file = form.get("file");
  if (!values || !(file instanceof File) || file.size === 0 || file.size > 6 * 1024 * 1024) {
    return { error: "Choose an image up to 6 MB and a collection." };
  }
  try {
    const optimized = await optimizeCmsImage(await file.arrayBuffer(), file.type);
    const id = randomUUID();
    const object_path = id + ".webp";
    const storage = editor.auth.storage.from(cmsBucket);
    const uploaded = await storage.upload(object_path, optimized.data, { contentType: "image/webp", upsert: false });
    if (uploaded.error) return { error: "Storage could not save the image." };
    const { data, error } = await editor.auth.from("taazivo_cms_media").insert({
      ...values, id, object_path, file_name: file.name.slice(0, 160), bytes: optimized.data.length,
      width: optimized.info.width, height: optimized.info.height,
    }).select(cmsMediaColumns).single<CmsMedia>();
    if (error) {
      await storage.remove([object_path]);
      return { error: "Media details could not be saved." };
    }
    refreshMedia();
    return { media: data };
  } catch {
    return { error: "Use a valid PNG, JPG, WebP, or a simple SVG without scripts, styles or external resources." };
  }
}

export async function saveWebsiteMedia(id: string, form: FormData): Promise<ChangeResult> {
  const editor = await cmsActionAccess();
  if (!editor) return { error: "Website Manager access is required." };
  const fields = mediaFields(form);
  if (!isCmsId(id) || !fields) return { error: "Invalid media details." };
  const { data, error } = await editor.auth.from("taazivo_cms_media").update(fields).eq("id", id)
    .eq("archived", false).select("id").maybeSingle();
  if (error || !data) return { error: "Could not save media details." };
  refreshMedia();
  return { message: "Media details saved." };
}

export async function archiveWebsiteMedia(id: string): Promise<ChangeResult> {
  const editor = await cmsActionAccess();
  if (!editor) return { error: "Website Manager access is required." };
  if (!isCmsId(id)) return { error: "Invalid media item." };
  const { error } = await editor.auth.rpc("taazivo_cms_archive_media", { p_id: id });
  if (error) return { error: error.code === "22023" ? "Replace this image on all published pages before archiving it." : "Could not archive this image." };
  refreshMedia();
  return { message: "Image archived." };
}

function refreshMedia() {
  revalidatePath("/admin/website/media");
  revalidateTag(cmsCacheTag);
}

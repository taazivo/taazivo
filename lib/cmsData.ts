import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { readAdminAccess, findAdminAccess } from "./adminData";
import { canEditWebsite } from "./adminPermissions";
import { storefrontAuth } from "./storefrontAuth";
import { cmsPage, emptyLiveCms, normalizeCms, type CmsMedia, type LiveCms } from "./cmsModel";

type AuthClient = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;

export const cmsBucket = "taazivo-website-media";
export const cmsCacheTag = "taazivo-live-website";
export const cmsMediaColumns = "id,object_path,file_name,alt_text,collection,bytes,width,height,archived";

export function publicCmsClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) : null;
}

const fetchLive = unstable_cache(async (): Promise<LiveCms> => {
  const client = publicCmsClient();
  if (!client) return emptyLiveCms;
  const signal = AbortSignal.timeout(8000);
  const [pages, assets] = await Promise.all([
    client.from("taazivo_cms_live").select("key,content").abortSignal(signal),
    client.from("taazivo_cms_media").select("id,alt_text").abortSignal(signal),
  ]);
  if (pages.error || assets.error) throw pages.error ?? assets.error;
  return {
    documents: Object.fromEntries(pages.data.filter((page) => cmsPage(page.key)).map((page) => [page.key, normalizeCms(page.content)])),
    media: Object.fromEntries(assets.data.map((asset) => [asset.id, asset.alt_text])),
  };
}, ["taazivo-live-website"], { tags: [cmsCacheTag], revalidate: 60 });

export const readLiveCms = cache(async () => {
  try { return await fetchLive(); }
  catch (error) {
    // The existing storefront is the fallback while the CMS storage is unavailable.
    if ((error as { code?: string })?.code !== "PGRST205") console.warn("CMS live content unavailable");
    return emptyLiveCms;
  }
});

export async function requireCmsEditor() {
  const viewer = await readAdminAccess();
  if (viewer.state !== "staff" || !canEditWebsite(viewer.role)) redirect("/admin");
  return viewer;
}

export async function cmsActionAccess() {
  const viewer = await findAdminAccess(await storefrontAuth());
  return viewer.state === "staff" && canEditWebsite(viewer.role) ? viewer : null;
}

export async function readCmsMedia(auth: AuthClient, limit = 250) {
  return auth.from("taazivo_cms_media").select(cmsMediaColumns).eq("archived", false)
    .order("created_at", { ascending: false }).limit(limit).returns<CmsMedia[]>();
}

export async function readCmsDraft(auth: AuthClient, key: string) {
  return auth.from("taazivo_cms_drafts").select("content,version,updated_at").eq("key", key).maybeSingle();
}

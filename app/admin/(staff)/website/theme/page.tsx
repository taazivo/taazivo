import { readCmsDraft, readCmsMedia, readLiveCms, requireCmsEditor } from "@/lib/cmsData";
import { cmsMediaPath, normalizeCms } from "@/lib/cmsModel";
import { storefrontMedia } from "@/lib/storefrontMedia";
import { SiteThemeEditor } from "../../../SiteThemeEditor";

export const metadata = { title: "Theme & SEO" };

export default async function SiteThemePage() {
  const { auth } = await requireCmsEditor();
  const [draft, live, media] = await Promise.all([readCmsDraft(auth, "theme"), readLiveCms(), readCmsMedia(auth)]);
  if (draft.error) return <p role="alert">The theme draft couldn’t be loaded.</p>;
  const current = live.documents.theme;
  return <SiteThemeEditor initial={normalizeCms(draft.data?.content ?? current)}
    initialVersion={draft.data?.version ?? 0} published={Boolean(current)}
    images={[...(media.data ?? []).map((entry) => ({
      value: entry.id, src: cmsMediaPath(entry.id), title: entry.alt_text || entry.file_name, collection: entry.collection,
    })), ...storefrontMedia.map(({ path, title, collection }) => ({ value: path, src: path, title, collection }))]} />;
}

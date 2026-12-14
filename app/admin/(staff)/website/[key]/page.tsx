import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { readCmsDraft, readCmsMedia, requireCmsEditor } from "@/lib/cmsData";
import { storefrontEditorDocument } from "@/lib/storefrontCms";
import { cmsEditorPage, cmsEditorPath } from "@/lib/cmsModel";
import { WebsiteEditor, type CmsRevision } from "../../../WebsiteEditor";

export default async function WebsiteEditorPage({ params }: { params: Promise<{ key: string }> }) {
  const { key: segment } = await params;
  const page = cmsEditorPage(segment);
  if (!page) notFound();
  const { auth } = await requireCmsEditor();
  const { key } = page;
  const canonical = cmsEditorPath(key);
  if (!canonical.endsWith(`/${segment}`)) redirect(canonical);
  const [draft, live, media, revisions] = await Promise.all([
    readCmsDraft(auth, key),
    auth.from("taazivo_cms_live").select("version,content").eq("key", key).maybeSingle(),
    readCmsMedia(auth),
    auth.from("taazivo_cms_revisions").select("id,version,event,created_at").eq("key", key)
      .order("version", { ascending: false }).order("created_at", { ascending: false }).limit(30).returns<CmsRevision[]>(),
  ]);

  return <>
    <Link className="cms-back" href="/admin/website">← Website CMS</Link>
    <div className="admin-page-heading"><div><h1>{page.title}</h1><p>Current storefront content is filled in automatically. Save your edits as a draft before publishing.</p></div></div>
    {draft.error || live.error || media.error || revisions.error ? <section className="admin-card" role="alert">The CMS editor could not load. Check that the website CMS migration is installed.</section>
      : <WebsiteEditor key={draft.data?.version ?? 0} page={page} initial={storefrontEditorDocument(key, draft.data?.content ?? live.data?.content)}
        version={draft.data?.version ?? 0} liveVersion={live.data?.version ?? 0} media={media.data} revisions={revisions.data} />}
  </>;
}

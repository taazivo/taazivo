import Link from "next/link";
import { readCmsMedia, requireCmsEditor } from "@/lib/cmsData";
import { WebsiteMedia } from "../../../WebsiteMedia";

export const metadata = { title: "Media library" };

export default async function WebsiteMediaPage() {
  const { auth } = await requireCmsEditor();
  const media = await readCmsMedia(auth);
  return <>
    <Link className="cms-back" href="/admin/website">← Website CMS</Link>
    <div className="admin-page-heading"><div><h1>Media library</h1><p>Upload and organise images for use in storefront drafts.</p></div></div>
    <WebsiteMedia media={media.data ?? []} unavailable={Boolean(media.error)} />
  </>;
}

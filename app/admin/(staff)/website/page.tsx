import Link from "next/link";
import { storefrontDefaults } from "@/lib/storefrontCms";
import { cmsDocuments, cmsImageUrl } from "@/lib/cmsModel";
import { requireCmsEditor } from "@/lib/cmsData";

export const metadata = { title: "Website CMS" };

export default async function WebsitePage() {
  const { auth } = await requireCmsEditor();
  const [drafts, live] = await Promise.all([
    auth.from("taazivo_cms_drafts").select("key,version"),
    auth.from("taazivo_cms_live").select("key,version"),
  ]);

  return <>
    <div className="admin-page-heading"><div><h1>Website CMS</h1><p>Edit storefront pages, navigation and footer.</p></div>
      <Link className="admin-secondary" href="/admin/website/media">Media library</Link></div>
    {drafts.error || live.error ? <section className="admin-card" role="alert">Website CMS storage is unavailable. Check that the website CMS migration is installed.</section>
      : <div className="cms-document-grid">{cmsDocuments.map(({ key, title, path }) => {
        const draft = drafts.data.find((row) => row.key === key);
        const published = live.data.find((row) => row.key === key);
        const defaults = storefrontDefaults(key);
        const image = defaults.hero.desktop ?? defaults.logo;
        const status = draft && draft.version !== published?.version ? "Unpublished draft" : published ? "Published" : "Storefront default";
        return <Link className="admin-card cms-document-tile" key={key} href={`/admin/website/${encodeURIComponent(key)}`}>
          <h2>{title}</h2>{image && <img className="cms-document-thumb" src={cmsImageUrl(image)} alt="" loading="lazy" />}<p>{key === "navigation" || key === "footer" ? "Sitewide" : path}</p><span>{status}</span>
        </Link>;
      })}</div>}
  </>;
}

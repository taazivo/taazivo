import Link from "next/link";
import { storefrontDefaults } from "@/lib/storefrontCms";
import { cmsDocuments, cmsImageUrl } from "@/lib/cmsModel";
import { requireCmsEditor } from "@/lib/cmsData";
import { storefrontMedia } from "@/lib/storefrontMedia";
import { AdminMetrics } from "../../OperationSummary";

export const metadata = { title: "Website CMS" };

export default async function WebsitePage() {
  const { auth } = await requireCmsEditor();
  const [drafts, live, media] = await Promise.all([
    auth.from("taazivo_cms_drafts").select("key,version"),
    auth.from("taazivo_cms_live").select("key,version"),
    auth.from("taazivo_cms_media").select("id", { count: "exact", head: true }).eq("archived", false),
  ]);
  const liveVersions = new Map(live.data?.map(({ key, version }) => [key, version]));
  const pending = drafts.data?.filter(({ key, version }) => liveVersions.get(key) !== version);

  return <>
    <div className="admin-page-heading"><div><h1>Website CMS</h1><p>Edit storefront pages, navigation and footer.</p></div>
      <Link className="admin-primary" href="/admin/website/home">Open Website Studio</Link></div>
    <AdminMetrics metrics={[
      { label: "Pages and templates", value: cmsDocuments.length },
      { label: "Media assets", value: media.count === null ? null : storefrontMedia.length + media.count },
      { label: "Unpublished drafts", value: live.error ? null : pending?.length },
      { label: "Published CMS pages", value: live.data?.length },
    ]} />
    <div className="admin-dashboard-delivery">
      <section className="admin-card">
        <h2>Your storefront</h2>
        <iframe className="admin-store-preview" src="/" loading="lazy" title="Live Taazivo storefront" />
        <Link className="admin-text-link" href="/" target="_blank" rel="noopener">Open live storefront</Link>
      </section>
      <section className="admin-card">
        <h2>Website management</h2>
        <ul className="admin-priorities">{[
          ["Website Studio", "/admin/website/home"],
          ["Pages & sections", "#cms-pages"],
          ["Media library", "/admin/website/media"],
          ["Navigation", "/admin/website/navigation"],
          ["Footer", "/admin/website/footer"],
          ["Blog", "/admin/blog"],
        ].map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
      </section>
    </div>
    <div className="admin-page-heading admin-data-status" id="cms-pages"><div><h2>Pages & sections</h2></div></div>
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

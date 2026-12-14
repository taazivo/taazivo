import Link from "next/link";
import { storefrontDefaults } from "@/lib/storefrontCms";
import { cmsDocuments, cmsEditorPath, cmsImageUrl } from "@/lib/cmsModel";
import { requireCmsEditor } from "@/lib/cmsData";
import { storefrontMedia } from "@/lib/storefrontMedia";
import { AdminMetrics } from "../../OperationSummary";
import { StorefrontPreview } from "../../StorefrontPreview";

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
        <StorefrontPreview src="/" title="Live Taazivo storefront" device="Desktop" />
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
          ["Publishing history", "/admin/website/publishing"],
        ].map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
      </section>
    </div>
    <div className="admin-page-heading admin-data-status" id="cms-pages"><div><h2>Pages & sections</h2></div></div>
    {drafts.error || live.error ? <section className="admin-card" role="alert">Website CMS storage is unavailable. Check that the website CMS migration is installed.</section>
      : <section className="admin-card admin-table-panel"><div className="catalog-admin-scroll"><table className="catalog-admin-table">
        <thead><tr><th>Page or template</th><th>Storefront route</th><th>Status</th><th>Action</th></tr></thead><tbody>{cmsDocuments.map(({ key, title, path }) => {
        const draft = drafts.data.find((row) => row.key === key);
        const published = live.data.find((row) => row.key === key);
        const defaults = storefrontDefaults(key);
        const image = defaults.hero.desktop ?? defaults.logo;
        const status = draft && draft.version !== published?.version ? "Unpublished draft" : published ? "Published" : "Storefront default";
        return <tr key={key}>
          <td><div className="admin-table-product">{image && <img src={cmsImageUrl(image)} alt="" width={42} height={42} loading="lazy" />}<b>{title}</b></div></td>
          <td>{key === "navigation" || key === "footer" ? "Sitewide" : path}</td>
          <td><span className="admin-status-pill" data-active={status === "Published"}>{status}</span></td>
          <td><Link className="admin-text-link" href={cmsEditorPath(key)}>Edit</Link></td>
        </tr>;
      })}</tbody></table></div></section>}
  </>;
}

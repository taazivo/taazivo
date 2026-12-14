import Link from "next/link";
import { cmsEditorPath, cmsPage } from "@/lib/cmsModel";
import { requireCmsEditor } from "@/lib/cmsData";
import { indiaDateTime } from "@/lib/adminTime";

export const metadata = { title: "Publishing history" };

export default async function PublishingHistory() {
  const { auth } = await requireCmsEditor();
  const { data, error } = await auth.from("taazivo_cms_revisions").select("id,key,version,event,created_at")
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100);

  return <>
    <div className="admin-page-heading"><div><h1>Publishing history</h1><p>View the 100 most recent draft, restore and publish events.</p></div>
      <Link className="admin-secondary" href="/admin/website#cms-pages">View pages</Link></div>
    {error ? <p role="alert" className="admin-error">Publishing history could not be loaded.</p> :
      <section className="admin-card admin-table-panel">
        <div className="catalog-admin-scroll"><table className="catalog-admin-table">
          <thead><tr><th>Page</th><th>Version</th><th>Event</th><th>Date</th><th>Action</th></tr></thead>
          <tbody>{data.map((revision) => {
            const page = cmsPage(revision.key);
            return <tr key={revision.id}>
              <td>{page?.title ?? revision.key}</td><td>{revision.version}</td>
              <td>{revision.event}</td><td>{indiaDateTime(revision.created_at)} IST</td>
              <td>{page && <Link className="admin-text-link" href={cmsEditorPath(revision.key)}>Open editor</Link>}</td>
            </tr>;
          })}</tbody>
        </table></div>
        {!data.length && <p className="admin-table-empty">No revisions yet.</p>}
      </section>}
  </>;
}

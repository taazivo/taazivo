import type { Metadata } from "next";
import { Boxes } from "lucide-react";
import { notFound } from "next/navigation";
import { readCatalogOverview, requireAdmin } from "@/lib/adminData";
import { canReadCatalog } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";

export const metadata: Metadata = { title: "Catalog status" };

export default async function AdminCatalog() {
  const { auth, role } = await requireAdmin();
  if (!canReadCatalog(role)) notFound();
  const data = await readCatalogOverview(auth, role);

  return <>
    <div className="admin-page-heading"><div><h1>Catalog status</h1><p>Track active inventory listings and price coverage.</p></div></div>
    <section className="admin-card admin-catalog">
      <h2><Boxes aria-hidden="true" /> Active catalog</h2>
      {data ? <dl className="admin-stat-list">
        <div><dt>Active categories</dt><dd>{data.active_categories}</dd></div>
        <div><dt>Active products</dt><dd>{data.active_products}</dd></div>
        <div><dt>Active variants</dt><dd>{data.active_variants}</dd></div>
        <div><dt>Variants with an effective price</dt><dd>{data.priced_variants}</dd></div>
        <div><dt>Variants due for a daily price update</dt><dd>{data.variants_due}</dd></div>
        <div><dt>Last price update</dt><dd>{data.last_price_update ? `${indiaDateTime(data.last_price_update)} IST` : "No effective prices recorded"}</dd></div>
      </dl> : <p role="alert">Catalog data could not be loaded.</p>}
    </section>
  </>;
}

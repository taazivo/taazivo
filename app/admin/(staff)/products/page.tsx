import Link from "next/link";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { readCatalogOverview } from "@/lib/adminData";
import { ProductsTable } from "../../CatalogForms";
import { AdminMetrics } from "../../OperationSummary";

export const metadata = { title: "Products" };
export default async function ProductsPage() {
  const { auth, role } = await requireCatalog();
  const [catalog, overview] = await Promise.all([readAdminCatalog(auth), readCatalogOverview(auth, role)]);
  return <>
    <div className="admin-page-heading"><div><h1>Products</h1><p>Manage produce, selling packs and storefront availability.</p></div>
      <Link className="admin-primary" href="/admin/products/new">Add product</Link></div>
    {catalog ? <>
      <AdminMetrics metrics={[
        { label: "Active products", value: overview?.active_products },
        { label: "Active categories", value: overview?.active_categories },
        { label: "Active variants", value: overview?.active_variants },
        { label: "Prices due", value: overview?.variants_due },
      ]} />
      <div className="admin-data-status"><ProductsTable products={catalog.products} categories={catalog.categories} /></div>
    </> :
      <p role="alert" className="admin-error">The catalog could not be loaded.</p>}
  </>;
}

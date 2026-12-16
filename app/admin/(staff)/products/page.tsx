import Link from "next/link";
import { Plus } from "lucide-react";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { readCatalogOverview } from "@/lib/adminData";
import { ProductsTable } from "../../CatalogForms";
import { AdminMetrics } from "../../OperationSummary";

export const metadata = { title: "Products" };
export default async function ProductsPage() {
  const { auth, role, modules } = await requireCatalog();
  const [catalog, overview, archive, effectivePrices] = await Promise.all([
    readAdminCatalog(auth), readCatalogOverview(auth, role,modules),
    auth.rpc("taazivo_product_archive"),
    auth.from("taazivo_effective_prices").select("product_variant_id,price_paise"),
  ]);
  const prices = Object.fromEntries((effectivePrices.data ?? []).map(({ product_variant_id, price_paise }) => [product_variant_id, price_paise]));
  return <>
    <div className="admin-page-heading"><div><h1>Products</h1><p>Manage produce, selling packs and storefront availability.</p></div>
      <Link className="admin-primary" href="/admin/products/new"><Plus aria-hidden="true" /> Add product</Link></div>
    {catalog ? <>
      <AdminMetrics metrics={[
        { label: "Active products", value: overview?.active_products, description:"Visible when priced" },
        { label: "Active categories", value: overview?.active_categories,description:"Configured" },
        { label: "Selling packs", value: overview?.active_variants,description:"Active variants" },
        { label: "Prices due", value: overview?.variants_due,description:"Daily update needed",href:"/admin/pricing" },
      ]} />
      <div className="admin-data-status"><ProductsTable products={catalog.products} categories={catalog.categories} prices={prices}
        archive={archive.data} canDeletePermanently={role === "super_admin"} /></div>
    </> :
      <p role="alert" className="admin-error">The catalog could not be loaded.</p>}
  </>;
}

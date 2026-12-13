import Link from "next/link";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { ProductsTable } from "../../CatalogForms";

export const metadata = { title: "Products" };
export default async function ProductsPage() {
  const { auth } = await requireCatalog();
  const catalog = await readAdminCatalog(auth);
  return <>
    <div className="admin-page-heading"><div><h1>Products</h1><p>Manage produce, selling packs and storefront availability.</p></div>
      <Link className="admin-primary" href="/admin/products/new">Add product</Link></div>
    {catalog ? <ProductsTable products={catalog.products} categories={catalog.categories} /> :
      <p role="alert" className="admin-error">The catalog could not be loaded.</p>}
  </>;
}

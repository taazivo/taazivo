import Link from "next/link";
import { CategoriesTable } from "../../CatalogForms";
import { Plus } from "lucide-react";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";

export const metadata = { title: "Categories" };
export default async function CategoriesPage() {
  const { auth } = await requireCatalog();
  const catalog = await readAdminCatalog(auth);
  return <>
    <div className="admin-page-heading"><div><h1>Categories</h1><p>Manage category hierarchy, images, banners and display order.</p></div>
      <Link className="admin-primary" href="/admin/categories/new"><Plus aria-hidden="true" /> Add category</Link></div>
    {catalog ? <CategoriesTable categories={catalog.categories} products={catalog.products} />
      : <p role="alert">Categories could not be loaded.</p>}
  </>;
}

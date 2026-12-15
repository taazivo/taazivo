import Link from "next/link";
import { CategoriesTable } from "../../CatalogForms";
import { Plus } from "lucide-react";
import { type AdminCategory, requireCatalog } from "@/lib/catalogAdmin";

export const metadata = { title: "Categories" };
export default async function CategoriesPage() {
  const { auth } = await requireCatalog();
  const [categories, links] = await Promise.all([
    auth.from("categories").select("id,name,slug,parent_id,image_url,is_active").eq("is_demo", false)
      .order("sort_order").order("name").returns<Pick<AdminCategory,"id"|"name"|"slug"|"parent_id"|"image_url"|"is_active">[]>(),
    auth.from("products").select("category_id,taazivo_product_categories(category_id)").eq("is_demo",false),
  ]);
  const counts: Record<string, number> = {};
  for (const product of links.data ?? []) {
    const ids = new Set([product.category_id, ...product.taazivo_product_categories.map(c=>c.category_id)]);
    for (const id of ids) counts[id] = (counts[id] ?? 0) + 1;
  }
  return <>
    <div className="admin-page-heading"><div><h1>Categories</h1><p>Manage category hierarchy, images, banners and display order.</p></div>
      <Link className="admin-primary" href="/admin/categories/new"><Plus aria-hidden="true" /> Add category</Link></div>
    {!categories.error && !links.error ? <CategoriesTable categories={categories.data} counts={counts} />
      : <p role="alert">Categories could not be loaded.</p>}
  </>;
}

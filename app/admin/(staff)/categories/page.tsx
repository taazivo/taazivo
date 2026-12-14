import Link from "next/link";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";

export const metadata = { title: "Categories" };
export default async function CategoriesPage() {
  const { auth } = await requireCatalog();
  const catalog = await readAdminCatalog(auth);
  return <>
    <div className="admin-page-heading"><div><h1>Categories</h1><p>Manage category hierarchy, images, banners and display order.</p></div>
      <Link className="admin-primary" href="/admin/categories/new">Add category</Link></div>
    {catalog ? <div className="cms-document-grid">
      {catalog.categories.map((category) => {
        const parent = catalog.categories.find((entry) => entry.id === category.parent_id);
        const activeCount = catalog.products.filter((product) => product.is_active && (product.category_id === category.id ||
          product.taazivo_product_categories.some((entry) => entry.category_id === category.id))).length;
        return <article key={category.id} className="admin-card cms-document-tile">
          {category.image_url && <img className="cms-document-thumb" src={category.image_url} alt="" loading="lazy" />}
          <h2>{category.name}</h2>
          <p>{activeCount} active {activeCount === 1 ? "product" : "products"}{parent ? ` · ${parent.name}` : ""}</p>
          <span>{category.is_active ? "Active" : "Inactive"}</span>
          <Link className="admin-secondary admin-data-status" href={`/admin/categories/${category.id}`}>Edit {category.name}</Link>
        </article>;
      })}
      {!catalog.categories.length && <p>No categories yet.</p>}
    </div> : <p role="alert">Categories could not be loaded.</p>}
  </>;
}

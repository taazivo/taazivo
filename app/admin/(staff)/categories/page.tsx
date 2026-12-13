import Link from "next/link";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";

export const metadata = { title: "Categories" };
export default async function CategoriesPage() {
  const { auth } = await requireCatalog();
  const catalog = await readAdminCatalog(auth);
  return <>
    <div className="admin-page-heading"><div><h1>Categories</h1><p>Manage category hierarchy, images, banners and display order.</p></div>
      <Link className="admin-primary" href="/admin/categories/new">Add category</Link></div>
    {catalog ? <section className="admin-card catalog-admin-scroll">
      <table className="catalog-admin-table"><thead><tr><th>Category</th><th>Parent</th><th>Display order</th><th>Active products</th><th>Status</th></tr></thead>
        <tbody>{catalog.categories.map((category) => <tr key={category.id}>
          <td><Link className="admin-text-link" href={`/admin/categories/${category.id}`}>{category.name}</Link><small>{category.slug}</small></td>
          <td>{catalog.categories.find((entry) => entry.id === category.parent_id)?.name ?? "—"}</td>
          <td>{category.sort_order}</td>
          <td>{catalog.products.filter((product) => product.is_active && (product.category_id === category.id ||
            product.taazivo_product_categories.some((entry) => entry.category_id === category.id))).length}</td>
          <td>{category.is_active ? "Active" : "Inactive"}</td>
        </tr>)}</tbody>
      </table>
    </section> : <p role="alert">Categories could not be loaded.</p>}
  </>;
}

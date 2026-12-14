import Link from "next/link";
import { notFound } from "next/navigation";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { CategoryForm } from "../../../CatalogForms";

export default async function CategoryEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { auth } = await requireCatalog();
  const catalog = await readAdminCatalog(auth);
  if (!catalog) return <p role="alert">Categories could not be loaded.</p>;
  const category = catalog.categories.find((entry) => entry.id === id);
  if (id !== "new" && !category) notFound();
  return <>
    <Link className="cms-back" href="/admin/categories">← Categories</Link>
    <div className="admin-page-heading"><div><h1>{category?.name ?? "Add category"}</h1></div></div>
    <CategoryForm key={id} category={category} categories={catalog.categories} products={catalog.products} />
  </>;
}

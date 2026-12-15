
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
    <CategoryForm key={id} category={category} categories={catalog.categories} products={catalog.products} />
  </>;
}

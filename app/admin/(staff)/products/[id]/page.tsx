import Link from "next/link";
import { notFound } from "next/navigation";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { ProductForm } from "../../../CatalogForms";

export default async function ProductEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { auth } = await requireCatalog();
  const catalog = await readAdminCatalog(auth);
  if (!catalog) return <p role="alert">The catalog could not be loaded.</p>;
  const product = catalog.products.find((entry) => entry.id === id);
  if (id !== "new" && !product) notFound();
  return <>
    <Link className="cms-back" href="/admin/products">← Products</Link>
    <div className="admin-page-heading"><div><h1>{product?.name ?? "Add product"}</h1><p>Set pack, category and listing details.</p></div>
      <Link className="admin-secondary" href="/admin/pricing">Daily Pricing</Link></div>
    <ProductForm key={id} product={product} categories={catalog.categories} costs={catalog.costs} />
  </>;
}

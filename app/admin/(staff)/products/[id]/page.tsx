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
  const catalogImages = [...new Map(catalog.products.flatMap((entry) => entry.product_images.map(({ image_url }) =>
    [image_url, { value: image_url, src: image_url, title: entry.name, collection: "Catalog" }] as const))).values()];
  return <>
    <ProductForm key={id} product={product} categories={catalog.categories} costs={catalog.costs} catalogImages={catalogImages} />
  </>;
}

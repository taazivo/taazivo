import { notFound } from "next/navigation";
import { readAdminCatalog, requireCatalog } from "@/lib/catalogAdmin";
import { ProductForm } from "../../../CatalogForms";

export default async function ProductEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { auth } = await requireCatalog();
  const [catalog, prices, market] = await Promise.all([
    readAdminCatalog(auth),
    auth.from("taazivo_effective_prices").select("product_variant_id,price_paise"),
    auth.from("product_variants").select("id,market_price_paise").eq("is_demo", false),
  ]);
  if (!catalog || prices.error) return <p role="alert">The catalog could not be loaded.</p>;
  const product = catalog.products.find((entry) => entry.id === id);
  if (id !== "new" && !product) notFound();
  const catalogImages = [...new Map(catalog.products.flatMap((entry) => entry.product_images.map(({ image_url }) =>
    [image_url, { value: image_url, src: image_url, title: entry.name, collection: "Catalog" }] as const))).values()];
  return <>
    <ProductForm key={id} marketRates={market.error ? undefined : Object.fromEntries(market.data.map(p => [p.id, p.market_price_paise]))}
      prices={Object.fromEntries(prices.data.map(p=>[p.product_variant_id,p.price_paise]))} product={product} categories={catalog.categories} costs={catalog.costs} catalogImages={catalogImages} />
  </>;
}

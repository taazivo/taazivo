import { readCatalogMetadata } from "@/lib/publicCatalogData";
import ProductDetail from "./ProductDetail";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return readCatalogMetadata("products", (await params).slug).catch(() => ({}));
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProductDetail key={slug} slug={slug} />;
}

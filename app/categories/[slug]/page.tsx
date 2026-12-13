import { CatalogBrowser } from "@/components/CatalogBrowser";
import { readCatalogMetadata } from "@/lib/publicCatalogData";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return readCatalogMetadata("categories", (await params).slug).catch(() => ({}));
}

export default async function CategoryDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return <CatalogBrowser mode="category-detail" initialCategorySlug={(await params).slug} />;
}

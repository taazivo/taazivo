import { Suspense } from "react";
import { CatalogBrowser } from "@/components/CatalogBrowser";

export default function ShopPage() {
  return (
    <Suspense fallback={<main className="taazivo-home site-shell" />}>
      <CatalogBrowser mode="shop" initialCategorySlug="all" />
    </Suspense>
  );
}

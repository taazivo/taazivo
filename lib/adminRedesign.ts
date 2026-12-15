import type { AdminProduct } from "./catalogAdmin";

export function adminWorkspace(pathname: string) {
  return ["/admin/website", "/admin/blog"].some((path) => pathname === path || pathname.startsWith(path + "/"))
    ? "website" : "business";
}

export function catalogSlug(name: string) {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "");
}

export function filterCatalogRows(products: AdminProduct[], filters: { search: string; category: string; status: string }) {
  const term = filters.search.trim().toLowerCase();
  return products.filter((product) => {
    const matchesSearch = [product.name, product.display_name, product.slug, product.hindi_name, product.aliases,
      ...product.product_variants.map(({ sku }) => sku)].some((field) => field?.toLowerCase().includes(term));
    const matchesCategory = !filters.category || product.category_id === filters.category
      || product.taazivo_product_categories.some(({ category_id }) => category_id === filters.category);
    const state = product.archived_at ? "archived" : product.is_active ? "active" : "draft";
    const matchesStatus = !filters.status || (filters.status === "inactive" ? !product.is_active : filters.status === state);
    return matchesSearch && matchesCategory && matchesStatus;
  });
}

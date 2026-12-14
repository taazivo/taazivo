import type { MetadataRoute } from "next";
import { storefrontOrigin } from "@/lib/storefrontAuth";
import { readPublicCatalog, readPublicCategories } from "@/lib/publicCatalogData";
import { publicCmsClient } from "@/lib/cmsData";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = storefrontOrigin();
  const staticRoutes = ["", "/shop", "/categories", "/price-tracker", "/farmers", "/about", "/contact", "/blog", "/privacy-policy", "/terms-of-use", "/refund-policy"];
  const entries: MetadataRoute.Sitemap = staticRoutes.map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: path === "" || path === "/shop" || path === "/price-tracker" ? "daily" : "weekly",
    priority: path === "" ? 1 : path === "/shop" ? 0.9 : 0.7,
  }));

  try {
    const [catalog, categories] = await Promise.all([readPublicCatalog(false), readPublicCategories()]);
    for (const product of catalog.products) {
      entries.push({ url: `${origin}/products/${product.slug}`, changeFrequency: "daily", priority: 0.8 });
    }
    for (const category of categories) {
      entries.push({ url: `${origin}/categories/${category.slug}`, changeFrequency: "weekly", priority: 0.75 });
    }
    const client = publicCmsClient();
    if (client) {
      const { data } = await client.from("taazivo_blog_posts").select("slug,updated_at").eq("status", "published").limit(200);
      for (const post of data ?? []) {
        entries.push({
          url: `${origin}/blog/${post.slug}`,
          lastModified: post.updated_at ? new Date(post.updated_at) : undefined,
          changeFrequency: "monthly",
          priority: 0.6,
        });
      }
    }
  } catch { /* Return static routes if Supabase is unreachable during build. */ }

  return entries;
}

import type { MetadataRoute } from "next";
import { storefrontOrigin } from "@/lib/storefrontAuth";

export default function robots(): MetadataRoute.Robots {
  const origin = storefrontOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/account", "/checkout", "/delivery", "/api", "/auth"],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}

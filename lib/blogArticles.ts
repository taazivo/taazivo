export const blogCategories = ["Fruits", "Healthy Eating", "Nutrition", "Sustainable Living"] as const;

export type BlogBlock = { type: "h2" | "p" | "ul" | "quote"; text: string };
export type BlogPost = {
  slug: string; title: string; category: (typeof blogCategories)[number]; image: string; alt: string;
  description: string; author: string; tags: string[]; related: string[]; seo_title: string; seo_description: string;
  status: "draft" | "scheduled" | "published"; publish_at: string; featured: boolean; blocks: BlogBlock[];
};

export const blogDate = (date: string) => new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata",
}).format(new Date(date));
export const blogPhoto = (image: string) => `/images/taazivo/blog/${image}.webp`;

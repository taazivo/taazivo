import type { Metadata } from "next";
import { BlogListing } from "./BlogListing";
import "./blog.css";
import { getBlogPosts } from "@/lib/blogData";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Blog | Taazivo",
  description: "Practical tips, guides, and stories about fresh produce, healthy eating, and sustainable living.",
};

export default async function BlogPage() {
  const posts = await getBlogPosts().catch(() => null);
  return <BlogListing posts={posts ?? []} unavailable={posts === null} />;
}

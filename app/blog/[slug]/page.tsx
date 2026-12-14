import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogArticle } from "../BlogArticle";
import { getBlogPosts } from "@/lib/blogData";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = (await getBlogPosts()).find((entry) => entry.slug === slug);
  if (!article) return {};
  return { title: article.seo_title || `${article.title} | Taazivo Blog`, description: article.seo_description || article.description };
}

export default async function BlogArticlePage({ params }: Props) {
  const { slug } = await params;
  const posts = await getBlogPosts();
  const article = posts.find((entry) => entry.slug === slug);
  if (!article) notFound();
  return <BlogArticle article={article} posts={posts} />;
}

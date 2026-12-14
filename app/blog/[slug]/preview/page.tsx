import { notFound } from "next/navigation";
import { cmsActionAccess } from "@/lib/cmsData";
import { getBlogPosts } from "@/lib/blogData";
import type { BlogPost } from "@/lib/blogArticles";
import { BlogArticle } from "../../BlogArticle";

export const dynamic = "force-dynamic";
export const metadata = { title: "Article preview", robots: { index: false, follow: false } };

export default async function ArticlePreview({ params }: { params: Promise<{ slug: string }> }) {
  const editor = await cmsActionAccess();
  if (!editor) notFound();
  const { slug } = await params;
  const result = await editor.auth.from("taazivo_blog_posts").select("*").eq("slug", slug).maybeSingle<BlogPost>();
  if (!result.data || result.error) notFound();
  const posts = await getBlogPosts().catch(() => []);
  return <>
    <p className="cms-preview-status" role="status">Saved article preview</p>
    <BlogArticle article={result.data} posts={posts} />
  </>;
}

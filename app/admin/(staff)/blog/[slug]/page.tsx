import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canEditWebsite } from "@/lib/adminPermissions";
import { cmsMediaPath } from "@/lib/cmsModel";
import { readCmsMedia } from "@/lib/cmsData";
import { storefrontMedia } from "@/lib/storefrontMedia";
import type { BlogPost } from "@/lib/blogArticles";
import { BlogPreview } from "../../../BlogPreview";
import { BlogEditor } from "../../../BlogEditor";

export const metadata = { title: "Edit blog article" };
export default async function EditBlog({ params }: { params: Promise<{ slug: string }> }) {
  const { auth, role } = await requireAdmin();
  if (!canEditWebsite(role)) notFound();
  const { slug } = await params;
  const [article, allArticles, uploads] = await Promise.all([
    slug === "new" ? null : auth.from("taazivo_blog_posts").select("*").eq("slug", slug).maybeSingle<BlogPost & { updated_at?: string }>(),
    auth.from("taazivo_blog_posts").select("slug,title").order("title").limit(250).returns<Pick<BlogPost, "slug" | "title">[]>(),
    readCmsMedia(auth),
  ]);
  if (article?.error) throw new Error("Could not load this post.");
  if (slug !== "new" && !article?.data) notFound();
  const images = [
    ...(uploads.data ?? []).map((item) => ({ path: cmsMediaPath(item.id), label: item.file_name })),
    ...storefrontMedia.filter((item) => /\.(webp|jpg|jpeg|png|avif)$/.test(item.path)).map((item) => ({ path: item.path, label: item.title })),
  ];
  return <>
    <Link className="cms-back" href="/admin/blog">← Blog</Link>
    <div className="admin-page-heading"><div><h1>{article?.data?.title ?? "New article"}</h1></div>
      <Link className="admin-link-button" href="/admin/website/media">Media library</Link>
    </div>
    <div className="admin-theme-grid">
      <section className="admin-card"><BlogEditor post={article?.data ?? null} articles={allArticles.data ?? []} images={images} /></section>
      <BlogPreview slug={article?.data?.slug} updatedAt={article?.data?.updated_at} />
    </div>
  </>;
}

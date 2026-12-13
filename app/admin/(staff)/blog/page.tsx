import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canEditWebsite } from "@/lib/adminPermissions";
import { indiaDateTime } from "@/lib/adminTime";
import type { BlogPost } from "@/lib/blogArticles";

export const metadata = { title: "Blog CMS" };
export default async function BlogAdmin() {
  const { auth, role } = await requireAdmin();
  if (!canEditWebsite(role)) notFound();
  const posts = await auth.from("taazivo_blog_posts").select("slug,title,category,status,publish_at,featured,image,alt")
    .order("updated_at", { ascending: false }).limit(250).returns<BlogPost[]>();
  return <>
    <div className="admin-page-heading"><div><h1>Blog</h1><p>Write, schedule and publish Taazivo’s articles.</p></div><Link className="admin-link-button" href="/admin/blog/new">New article</Link></div>
    {posts.error ? <p role="alert">Could not load the blog workspace.</p> : <div className="phase-records">
      {!posts.data.length && <p>No articles yet.</p>}
      {posts.data.map((post) => <article className="admin-card phase-blog-row" key={post.slug}>
        <img src={post.image} alt={post.alt} /><div><h2><Link href={`/admin/blog/${post.slug}`}>{post.title}</Link></h2>
        <p>{post.category} · {post.status === "scheduled" && Date.parse(post.publish_at) <= Date.now() ? "Published" : post.status}{post.featured ? " · Featured" : ""}</p>
        {post.status !== "draft" && <time dateTime={post.publish_at}>{indiaDateTime(post.publish_at)} IST</time>}</div>
      </article>)}
    </div>}
  </>;
}

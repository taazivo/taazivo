import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { notFound } from "next/navigation";
import { blogDate } from "@/lib/blogArticles";
import "../blog.css";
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
  return <main className="taazivo-home blog-page">
    <article className="site-shell blog-article-page">
      <Link className="blog-back" href="/blog"><ArrowLeft />Back to Blog</Link>
      <span className="blog-badge">{article.category}</span>
      <h1>{article.title}</h1>
      <time dateTime={article.publish_at}><CalendarDays aria-hidden="true" />{blogDate(article.publish_at)} · {article.author}</time>
      <img className="blog-article-hero" src={article.image} alt={article.alt} fetchPriority="high" />
      <p>{article.description}</p>
      {article.blocks.map(({ type, text }, index) => {
        if (type === "h2") return <h2 key={index}>{text}</h2>;
        if (type === "quote") return <blockquote key={index}>{text}</blockquote>;
        if (type === "ul") return <ul key={index}>{text.split("\n").filter(Boolean).map((line, i) => <li key={i}>{line}</li>)}</ul>;
        return <p key={index}>{text}</p>;
      })}
      {article.tags.length > 0 && <p>{article.tags.join(" · ")}</p>}
      {posts.some((post) => article.related.includes(post.slug) && post.slug !== slug) && <section>
        <h2>Related articles</h2><ul>{posts.filter((post) => article.related.includes(post.slug) && post.slug !== slug)
          .map((post) => <li key={post.slug}><Link href={`/blog/${post.slug}`}>{post.title}</Link></li>)}</ul>
      </section>}
    </article>
  </main>;
}

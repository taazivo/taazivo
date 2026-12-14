import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { blogDate, type BlogPost } from "@/lib/blogArticles";
import "./blog.css";

export function BlogArticle({ article, posts }: { article: BlogPost; posts: BlogPost[] }) {
  return <main className="taazivo-home blog-page">
    <article className="site-shell blog-article-page">
      <Link className="blog-back" href="/blog"><ArrowLeft />Back to Blog</Link>
      <span className="blog-badge">{article.category}</span>
      <h1>{article.title}</h1>
      <time dateTime={article.publish_at || undefined}><CalendarDays aria-hidden="true" />{article.publish_at ? `${blogDate(article.publish_at)} · ` : ""}{article.author}</time>
      <img className="blog-article-hero" src={article.image} alt={article.alt} fetchPriority="high" />
      <p>{article.description}</p>
      {article.blocks.map(({ type, text }, index) => {
        if (type === "h2") return <h2 key={index}>{text}</h2>;
        if (type === "quote") return <blockquote key={index}>{text}</blockquote>;
        if (type === "ul") return <ul key={index}>{text.split("\n").filter(Boolean).map((line, i) => <li key={i}>{line}</li>)}</ul>;
        return <p key={index}>{text}</p>;
      })}
      {article.tags.length > 0 && <p>{article.tags.join(" · ")}</p>}
      {posts.some((post) => article.related.includes(post.slug) && post.slug !== article.slug) && <section>
        <h2>Related articles</h2><ul>{posts.filter((post) => article.related.includes(post.slug) && post.slug !== article.slug)
          .map((post) => <li key={post.slug}><Link href={`/blog/${post.slug}`}>{post.title}</Link></li>)}</ul>
      </section>}
    </article>
  </main>;
}

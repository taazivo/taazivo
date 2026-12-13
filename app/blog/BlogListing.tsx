"use client";

import { CmsOptionalActions, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import { useState } from "react";
import Link from "next/link";
import { Apple, ArrowRight, BookOpen, CalendarDays, FileText, Leaf, Sprout } from "lucide-react";
import { HeroUnderline } from "@/components/TaazivoIllustrations";
import { blogCategories, blogDate, blogPhoto, type BlogPost } from "@/lib/blogArticles";

const icons = [Apple, Leaf, Sprout, Leaf, FileText] as const;
const choices = [...blogCategories, "All Articles"] as const;

export function BlogListing({ posts, unavailable }: { posts: BlogPost[]; unavailable: boolean }) {
  const [category, setCategory] = useState<(typeof choices)[number]>("All Articles");
  const featured = posts.find((post) => post.featured);
  const latest = posts.filter((post) => post.slug !== featured?.slug);
  const showFeatured = featured && (category === "All Articles" || category === featured.category);
  const visible = category === "All Articles" ? latest : latest.filter((article) => article.category === category);

  return <main className="taazivo-home blog-page">
    <section className="blog-hero" aria-labelledby="blog-title">
      <div className="blog-hero-inner">
        <span className="home-eyebrow"><BookOpen aria-hidden="true" /><CmsText page="blog" field="label">Our Blog</CmsText></span>
        <h1 id="blog-title" className="feature-hero-title"><CmsText page="blog" field="heading">Fresh Ideas for a<br /><em>Healthier You<HeroUnderline /></em></CmsText></h1>
        <p><CmsText page="blog" field="description">Tips, guides, and stories about fresh produce, healthy eating, and sustainable living.</CmsText></p>
          <CmsOptionalActions page="blog" />
      </div>
      <div className="blog-hero-art" aria-hidden="true"><CmsHeroPhoto page="blog" src={blogPhoto("hero-cutout")} /></div>
    </section>
    <div className="site-shell blog-content">
      <section className="blog-categories" aria-labelledby="blog-categories-title">
        <h2 className="blog-section-title" id="blog-categories-title">Explore by Category</h2>
        <div>{choices.map((choice, index) => {
          const Icon = icons[index];
          return <button key={choice} type="button" aria-pressed={category === choice} onClick={() => setCategory(choice)}>
            <Icon aria-hidden="true" />{choice}
          </button>;
        })}</div>
      </section>
      {showFeatured && <section className="blog-featured" aria-labelledby="blog-featured-title">
        <h2 className="blog-section-title blog-mobile" id="blog-featured-title">Featured Post</h2>
        <ArticleCard article={featured} feature />
      </section>}
      <section id="latest-articles" aria-labelledby="blog-latest-title">
        <h2 className="blog-section-title" id="blog-latest-title">{category === "All Articles" ? "Latest Articles" : category}</h2>
        <div className="blog-article-grid">{visible.map((article) => <ArticleCard article={article} key={article.slug} />)}</div>
        {unavailable && <p role="alert">Articles are temporarily unavailable.</p>}
        {!unavailable && !visible.length && !showFeatured && <p>No articles in this category yet.</p>}
        <Link className="home-pill blog-mobile blog-view-all" href="/blog#latest-articles" onClick={() => setCategory("All Articles")}>View All Blogs<ArrowRight /></Link>
      </section>
    </div>
  </main>;
}

function ArticleCard({ article, feature = false }: { article: BlogPost; feature?: boolean }) {
  const href = `/blog/${article.slug}`;
  return <article className={feature ? "blog-card blog-card-feature" : "blog-card"}>
    <Link className="blog-card-photo" href={href} aria-label={article.title}>
      <img src={article.image} alt={article.alt} loading="lazy" />
    </Link>
    <div className="blog-card-copy">
      <span className="blog-badge">{feature ? <><span className="blog-desktop">Featured Post</span><span className="blog-mobile">{article.category}</span></> : article.category}</span>
      <h3><Link href={href}>{article.title}</Link></h3>
      <p>{article.description}</p>
      <div className="blog-card-meta"><time dateTime={article.publish_at}><CalendarDays aria-hidden="true" />{blogDate(article.publish_at)}</time>
        <Link href={href} className="blog-read-more" aria-label={`Read more: ${article.title}`}>Read More<ArrowRight /></Link>
      </div>
    </div>
  </article>;
}

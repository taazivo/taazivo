"use client";

import { StoreLoader } from "@/components/StoreLoader";

import { NavigationLink as Link } from "@/components/NavigationLink";

import { CmsOptionalActions, CmsAction, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import { useState } from "react";
import { Apple, ArrowRight, Carrot, LayoutGrid, Leaf, Package, Search, ShoppingCart, Sprout, Sun, TrendingUp, Users } from "lucide-react";
import { categoryImage } from "@/components/CategoryPresentation";
import { ResponsiveCarousel } from "@/components/ResponsiveCarousel";
import { StorefrontBrand, StorefrontService } from "@/components/StorefrontParts";
import { matchesCategory } from "@/lib/storefrontCatalog";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import "../home.css";
import "./categories.css";

const photos = "/images/taazivo/";
const catalogPath = photos + "categories/";
const homePath = photos + "home/";

const popularCategories = [
  { name: "All", slug: "all", Icon: LayoutGrid },
  { name: "Vegetables", slug: "vegetables", Icon: Carrot },
  { name: "Fruits", slug: "fruits", Icon: Apple },
  { name: "Leafy Greens", slug: "leafy-greens", Icon: Leaf },
  { name: "Seasonal Picks", slug: "seasonal-picks", Icon: Sun },
  { name: "Farm Boxes", slug: "farm-boxes", Icon: Package },
];

type DirectoryTile = { name: string; slug: string; image: string; subcategory?: string; managedSlug?: string; group?: string; href?: string; note?: string };
const tiles: DirectoryTile[] = [
  { name: "Vegetables", slug: "vegetables", image: catalogPath + "vegetables.webp" },
  { name: "Fruits", slug: "fruits", image: catalogPath + "fruits.webp" },
  { name: "Leafy Greens", slug: "leafy-greens", image: homePath + "category-leafy-greens.webp" },
  { name: "Seasonal Picks", slug: "seasonal-picks", image: catalogPath + "seasonal.webp" },
  { name: "Root Vegetables", slug: "vegetables", managedSlug: "root-vegetables", subcategory: "Root Vegetables", image: catalogPath + "roots.webp" },
  { name: "Herbs & Essentials", slug: "herbs-essentials", image: catalogPath + "essentials.webp" },
  { name: "Exotic Fruits", slug: "exotic-fruits", group: "fruits", image: homePath + "category-exotic-fruits.webp" },
  { name: "Salad Vegetables", slug: "leafy-greens", managedSlug: "salad-vegetables", subcategory: "Salad Greens", image: homePath + "salad-vegetables.webp" },
  { name: "Farm Boxes", slug: "farm-boxes", image: catalogPath + "farm-box.webp", note: "Curated fresh boxes" },
  { name: "Daily Essentials", slug: "vegetables", managedSlug: "daily-essentials", subcategory: "Daily Staples", image: catalogPath + "essentials.webp" },
  { name: "Fresh Herbs", slug: "herbs-essentials", subcategory: "Fresh Herbs", image: homePath + "herbs.webp" },
  { name: "Weekly Specials", slug: "seasonal-picks", managedSlug: "weekly-specials", href: "/shop?deals=1", image: homePath + "category-vegetables.webp", note: "Handpicked produce deals" },
];

const needs = [
  { title: "Today’s Price Drops", text: "Grab fresh produce at lower prices today.", label: "Shop Price Drops", href: "/shop?deals=1", image: homePath + "tomato.webp", Icon: TrendingUp },
  { title: "Daily Basket", text: "Your everyday fruits & vegetables in one go.", label: "Build Your Basket", href: "/shop", image: homePath + "daily-basket.webp", Icon: ShoppingCart },
  { title: "Seasonal Freshness", text: "Pick what’s in season for the best taste and value.", label: "Shop Seasonal", href: "/categories/seasonal-picks", image: homePath + "category-seasonal.webp", Icon: Sprout },
  { title: "Family Essentials", text: "Healthy, fresh picks for the whole family.", label: "Shop Essentials", href: "/categories/farm-boxes", image: catalogPath + "fruits.webp", Icon: Users },
];

export default function CategoriesPage() {
  const [active, setActive] = useState("all");
  const { items, categories, loading, error } = useStorefrontCatalog();

  const bySlug = new Map(categories.map((category) => [category.slug, category]));
  const curated = tiles.flatMap((tile): DirectoryTile[] => {
    const category = bySlug.get(tile.managedSlug ?? tile.slug);
    if (!category) return [];
    if (tile.managedSlug) return [{ ...tile, name: category.name, slug: category.slug, group: tile.slug, subcategory: undefined, image: category.image_url || tile.image }];
    return [{ ...tile, name: tile.subcategory ? tile.name : category.name, image: tile.subcategory ? tile.image : categoryImage(category, tile.image) }];
  });
  const extra = categories.filter((category) => !tiles.some((tile) => (tile.managedSlug ?? tile.slug) === category.slug)).map((category) => ({
    name: category.name, slug: category.slug, image: category.image_url || catalogPath + "vegetables.webp",
    group: categories.find((parent) => parent.id === category.parent_id)?.slug,
  }));
  const available: DirectoryTile[] = [...curated, ...extra];
  const visibleTiles = active === "all" ? available : available.filter((tile) => tile.slug === active || tile.group === active);

  return (
    <div className="taazivo-home category-directory">
      <StorefrontService />
      <main>
        {loading && <StoreLoader label="Loading categories" />}
        <section className="directory-hero" aria-labelledby="directory-title">
          <div className="directory-hero-copy">
            <span className="home-eyebrow"><LayoutGrid aria-hidden="true" /><CmsText page="categories" field="label">Browse Categories</CmsText></span>
            <h1 id="directory-title"><CmsText page="categories" field="heading">Explore All <br /><em>Categories<span className="directory-hero-accent" aria-hidden="true" /></em></CmsText></h1>
            <p><CmsText page="categories" field="description">Shop farm-fresh fruits and vegetables by category. Discover a wide variety of fresh, high-quality produce for your everyday needs.</CmsText></p>
            <CmsAction page="categories" className="home-button home-primary directory-hero-action" href="#browse-categories">Explore Categories<ArrowRight aria-hidden="true" /></CmsAction>
            <CmsOptionalActions page="categories" primary={false} />
          </div>
          <CmsHeroPhoto page="categories" pictureClassName="directory-hero-image" mobileSrc={catalogPath + "banner-mobile.webp"} src={catalogPath + "banner-desktop.webp"} />
        </section>

        <form action="/shop" className="directory-search home-shell" role="search">
          <label htmlFor="directory-search-input" aria-label="Search produce"><Search /></label>
          <input id="directory-search-input" type="search" name="search" required placeholder="Search for fruits, vegetables… (e.g. Tomato, Aloo, Palak)" />
        </form>

        <div className="directory-tabs home-shell" id="browse-categories" tabIndex={-1} role="group" aria-label="Popular categories">
          <strong className="directory-desktop">Popular Categories</strong>
          {popularCategories.filter(({ slug }) => slug === "all" || bySlug.has(slug)).map(({ Icon, name, slug }) => <button key={slug} type="button" aria-pressed={active === slug} onClick={() => setActive(slug)}>
            <Icon /><span>{bySlug.get(slug)?.name || name}</span>
          </button>)}
        </div>

        <section className="directory-grid home-shell" aria-label="Produce categories">
          {loading ? <p role="status">Loading categories…</p> : error && <p role="alert">Categories are temporarily unavailable.</p>}
          {visibleTiles.map((tile) => {
            const count = items.filter((item) => matchesCategory(item, tile.slug, categories) && (!tile.subcategory || item.subcategory === tile.subcategory)).length;
            const query = tile.subcategory ? `?subcategory=${encodeURIComponent(tile.subcategory)}` : "";
            return <Link className="directory-card" key={tile.name} href={tile.href ?? `/categories/${tile.slug}${query}`}>
              <div className="directory-card-art">
                <img src={tile.image} alt="" loading="lazy" />
                {tile.slug === "farm-boxes" && <span className="directory-box-logo" aria-hidden="true"><StorefrontBrand /></span>}
              </div>
              <div className="directory-card-copy">
                <h2>{tile.name}</h2>
                <p>{tile.note ?? (loading ? "Loading varieties…" : error ? "Varieties unavailable" : `${count} ${count === 1 ? "variety" : "varieties"}`)}</p>
                <span className="directory-explore">Explore <ArrowRight /></span>
              </div>
            </Link>;
          })}
        </section>

        <section className="home-shell directory-needs">
          <div className="home-section-head">
            <div><h2>Shop by <em>Need</em></h2><p>Find the right produce for your plan, budget, and family needs.</p></div>
          </div>
          <ResponsiveCarousel label="Shop by Need" trackClassName="directory-need-grid">
            {needs.map(({ Icon, title, text, label, href, image }) => <Link href={href} className="directory-need" key={title}>
              <div><h3><Icon />{title}</h3><p>{text}</p><span>{label}<ArrowRight /></span></div>
              <img src={image} alt="" loading="lazy" />
            </Link>)}
          </ResponsiveCarousel>
        </section>

        <section className="home-shop-banner home-wide directory-banner">
          <h2>Fresh Produce. Better Savings.<span className="directory-desktop"><br />Start Shopping on Taazivo Today!</span></h2>
          <div className="directory-banner-actions">
            <Link className="home-pill home-white" href="/shop"><ShoppingCart />Shop Now<ArrowRight /></Link>
            <Link className="home-pill home-on-green directory-desktop" href="/shop#shop-results">Explore All Products<ArrowRight /></Link>
          </div>
        </section>
      </main>
    </div>
  );
}

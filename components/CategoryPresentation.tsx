"use client";

import { CmsOptionalActions, CmsOptionalLabel, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import { useEffect, useRef } from "react";
import { NavigationLink as Link } from "@/components/NavigationLink";
import {
  ArrowDown, ArrowRight, ArrowUp, ChevronDown, Heart, House, Leaf, MapPin, Search,
  ShieldCheck, ShoppingCart, SlidersHorizontal, Sprout, Truck,
} from "lucide-react";
import { StorefrontBrand } from "@/components/StorefrontParts";
import { HeroUnderline, SparkLines } from "@/components/TaazivoIllustrations";
import { money, priceChange, productPhoto, productUrl, unitName, type PublicCategory, type SellingPack, type StorefrontProduct } from "@/lib/storefrontCatalog";

import { CATALOG_CATEGORIES } from "@/lib/catalogData";
import { categoryHeroFiles } from "@/lib/storefrontCms";

const pictureRoot = "/images/taazivo/";
const categoryArt: Record<string, string> = {
  vegetables: "categories/vegetables.webp",
  fruits: "categories/fruits.webp",
  "leafy-greens": "home/category-leafy-greens.webp",
  "seasonal-picks": "categories/seasonal.webp",
  "farm-boxes": "categories/farm-box.webp",
  "herbs-essentials": "categories/essentials.webp",
  "exotic-fruits": "home/category-exotic-fruits.webp",
};

const seedCategoryImages = new Map(CATALOG_CATEGORIES.map(({ slug, image }) => [slug, image]));
seedCategoryImages.set("seasonal-picks", "/images/taazivo/category-fruits.jpg");

export function categoryImage(category: PublicCategory, existingArt: string) {
  return category.image_url && category.image_url !== seedCategoryImages.get(category.slug) ? category.image_url : existingArt;
}

const promises = [
  { Icon: Sprout, text: "Fresh & Seasonal" },
  { Icon: ShieldCheck, text: "Quality Checked" },
  { Icon: Truck, text: "Next-Day Delivery" },
];

export function CategoryHero({ title, description, slug, desktop, mobile }: { title: string; description: string; slug: string; desktop?: string | null; mobile?: string | null }) {
  const basket = slug === "vegetables" || slug === "all";
  const photo = categoryHeroFiles[slug] ?? categoryHeroFiles.vegetables;
  return <section className="catalog-hero-wrap" aria-labelledby="category-title">
    <div className={basket ? "catalog-hero-media is-basket" : "catalog-hero-media"}>
      <CmsHeroPhoto page={`category:${slug}`} src={desktop || pictureRoot + photo} mobileSrc={mobile || undefined} />
    </div>
    <div className="catalog-hero container">
      <div className="catalog-hero-copy">
        <nav className="catalog-crumb" aria-label="Breadcrumb">
          <Link href="/"><House />Home</Link><span aria-hidden="true">›</span>
          <Link href="/categories">Categories</Link><span aria-hidden="true">›</span>
          <b aria-current="page">{title}</b>
        </nav>
        <CmsOptionalLabel page={`category:${slug}`} />
        <h1 id="category-title"><CmsText page={`category:${slug}`} field="heading"><span>{title}<HeroUnderline /></span><SparkLines /></CmsText></h1>
        <p><CmsText page={`category:${slug}`} field="description">{description}</CmsText></p>
          <CmsOptionalActions page={`category:${slug}`} />
      </div>
      <div className="catalog-promises">
        {promises.map(({ Icon, text }) => <span key={text}><Icon />{text}</span>)}
      </div>
    </div>
  </section>;
}

export function CategorySwitcher({ active, categories }: { active: string; categories: PublicCategory[] }) {
  const track = useRef<HTMLElement>(null);
  const selected = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const container = track.current;
    const link = selected.current;
    if (!container || !link) return;
    const start = link.offsetLeft;
    const end = start + link.offsetWidth;
    if (start < container.scrollLeft || end > container.scrollLeft + container.clientWidth) {
      container.scrollLeft = start;
    }
  }, [active, categories]);

  return <div className="category-switcher-wrap container">
    <nav className="category-switcher" aria-label="Produce categories" ref={track}>
      {categories.filter((category) => !category.parent_id || category.slug === active).map((category) => {
        const current = category.slug === active;
        return <Link key={category.slug} href={`/categories/${category.slug}`}
          ref={current ? selected : undefined} aria-current={current ? "page" : undefined}
          className={current ? "switcher-pill active" : "switcher-pill"}>
          <img src={categoryImage(category, categoryArt[category.slug] ? pictureRoot + categoryArt[category.slug] : pictureRoot + "category-vegetables.jpg")} alt="" /><span>{category.name}</span>
        </Link>;
      })}
    </nav>
  </div>;
}

const sortOptions = [
  ["popularity", "Popularity"],
  ["price-low", "Price: Low to High"],
  ["price-high", "Price: High to Low"],
  ["biggest-drop", "Biggest Price Drop"],
  ["name", "Name"],
];

export function CategoryToolbar({ title, total, first, last, favorites, search, sort, onSearch, onSort, onFilter }: {
  title: string; total: number; first: number; last: number; favorites: boolean;
  search: string; sort: string; onSearch: (search: string) => void;
  onSort: (sort: string) => void; onFilter: () => void;
}) {
  return <div className="catalog-toolbar">
    <div className="category-results-title">
      <h2>{title}<SparkLines /></h2>
      <p role="status">Showing {first} – {last} of {total} products{favorites ? " · Favorites" : ""}</p>
    </div>
    <div className="catalog-toolbar-right">
      <button className="category-filter-trigger" type="button" onClick={onFilter}><SlidersHorizontal />Filter</button>
      <label className="catalog-search-box">
        <Search /><input id="category-search" type="search" aria-label="Search produce" placeholder="Search produce…" value={search} onChange={(event) => onSearch(event.target.value)} />
      </label>
      <div className="category-sort-wrap">
        <label htmlFor="category-sort">Sort by</label>
        <select id="category-sort" className="sort-select" value={sort} onChange={(event) => onSort(event.target.value)} aria-label="Sort products">
          {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </div>
    </div>
  </div>;
}

export function CategoryProductCard({ product, pack, liked, added, onPack, onFavorite, onAdd }: {
  product: StorefrontProduct; pack: SellingPack; liked: boolean; added: boolean;
  onPack: (id: string) => void; onFavorite: () => void; onAdd: () => void;
}) {
  const unit = unitName(product);
  const current = product.price;
  const previous = product.previousPrice;
  const availablePacks = product.packs.filter((entry) => entry.available);
  const change = priceChange(product);
  const rising = current > previous;
  const changeClass = rising ? " up" : "";
  const Move = rising ? ArrowUp : ArrowDown;

  return <article className="cat-product-card">
    {change !== 0 && <span className={`change${changeClass}`}><Move />{change > 0 ? "+" : "−"}{Math.abs(change)}%</span>}
    <button type="button" className={`heart${liked ? " liked" : ""}`} aria-pressed={liked}
      aria-label={`Favorite ${product.name}`} onClick={onFavorite}><Heart fill={liked ? "currentColor" : "none"} /></button>
    <Link href={productUrl(product)} aria-label={`View ${product.name}`} className="category-product-photo">
      <img src={productPhoto(product)} alt="" onError={(event) => {
        if (event.currentTarget.getAttribute("src") !== product.fallbackImage) event.currentTarget.src = product.fallbackImage;
      }} />
    </Link>
    <h3><Link href={productUrl(product)}>{product.name}</Link></h3>
    <small>Per {unit}</small>
    <div className="cat-price-row">
      <b>₹{money(current)}/{unit}</b>
      {current !== previous && <del>₹{money(previous)}/{unit}</del>}
    </div>
    {current !== previous && <span className={`cat-today${changeClass}`}><Move />₹{money(Math.abs(current - previous))} today</span>}
    <div className="cat-card-actions">
      {availablePacks.length > 1 ? <div className="category-weight">
        <select className="cat-weight-select" aria-label={`Selling pack for ${product.name}`} value={pack.id}
          onChange={(event) => onPack(event.target.value)}>
          {availablePacks.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select><ChevronDown aria-hidden="true" />
      </div> : <span className="cat-weight-select category-fixed-unit">{product.unit}</span>}
      <button type="button" className="cat-add-btn" onClick={onAdd} disabled={!product.inStock}>
        <ShoppingCart />{product.inStock ? added ? "Added!" : "Add to Cart" : "Out of stock"}
      </button>
    </div>
  </article>;
}

export function CategoryDelivery({ onLocation }: { onLocation: () => void }) {
  return <>
    <section className="category-delivery container">
      <div className="category-delivery-art" aria-hidden="true">
        <img src={pictureRoot + "categories/delivery-banner.webp"} alt="" loading="lazy" />
        <span><StorefrontBrand /></span>
      </div>
      <div className="category-delivery-copy">
        <h2>Order Tonight.<br className="category-mobile-break" />{" "}Get Fresh
          <br className="category-desktop-break" />{" "}Delivery<br className="category-mobile-break" />{" "}Tomorrow.<SparkLines />
        </h2>
        <p>Place your order by 10 PM and receive farm-fresh produce at your doorstep the next day.</p>
        <div>
          <Link className="home-button home-primary" href="/shop"><ShoppingCart />Start Shopping<ArrowRight /></Link>
          <button className="home-button home-secondary" type="button" onClick={onLocation}><MapPin />Check Delivery Area</button>
        </div>
      </div>
    </section>
    <section className="category-service-strip container" aria-label="Taazivo promises">
      <div><Sprout /><span>Farm-Fresh<br />Produce</span></div>
      <div><ShieldCheck /><span>Quality<br />Assured</span></div>
      <div><Truck /><span>Next-Day<br />Delivery</span></div>
      <div><Leaf /><span>Sustainably<br />Sourced</span></div>
    </section>
  </>;
}

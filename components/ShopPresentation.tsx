"use client";

import { NavigationLink as Link } from "@/components/NavigationLink";

import { CmsOptionalActions, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import {
  Apple, ArrowDown, ArrowUp, ArrowUpDown, Carrot, ChevronDown, Filter,
  Heart, LayoutGrid, Leaf, Minus, Plus,
  Search, ShieldCheck, ShoppingCart, Sun, Truck,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useStore } from "./StoreProvider";
import { HeroUnderline } from "@/components/TaazivoIllustrations";
import "./produce-card.css";
import { productForPack, selectedPack, marketComparison, money as formatPrice, productName, productPhoto, productUrl, unitName, type PublicCategory, type SellingPack, type StorefrontProduct } from "@/lib/storefrontCatalog";

export const shopFeaturedIds = ["potato", "tomato", "onion", "carrot", "banana", "apple", "spinach", "coriander"];

export { matchesProduce as matchesShopProduce } from "@/lib/storefrontCatalog";

export const shopSortOptions = [
  ["popularity", "Popularity", "Popular"],
  ["price-low", "Price: Low to High", "Price: Low to High"],
  ["price-high", "Price: High to Low", "Price: High to Low"],
  ["biggest-drop", "Biggest Price Drop", "Biggest Price Drop"],
  ["name", "Name", "Name"],
];

const shopCategories = [
  { id: "all", name: "All Products", mobileName: "All", Icon: LayoutGrid },
  { id: "vegetables", name: "Vegetables", Icon: Carrot },
  { id: "fruits", name: "Fruits", Icon: Apple },
  { id: "leafy-greens", name: "Leafy Greens", Icon: Leaf },
  { id: "seasonal-picks", name: "Seasonal Picks", Icon: Sun },
];

const shopBenefits = [
  { Icon: Leaf, label: "Farm Fresh" },
  { Icon: ShieldCheck, label: "Quality Assured" },
  { Icon: Truck, label: "Fast Delivery" },
];

export function ShopHero({ search, onSearch }: { search: string; onSearch: (search: string) => void }) {
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    document.getElementById("shop-results")?.scrollIntoView({ block: "start" });
  }
  return <section className="shop-lead" aria-labelledby="shop-heading">
    <div className="shop-lead-copy">
      <span className="shop-eyebrow"><ShoppingCart /><CmsText page="shop" field="label">Shop Fresh Produce</CmsText></span>
      <h1 id="shop-heading" className="feature-hero-title"><CmsText page="shop" field="heading">Fresh Fruits &amp; <em>Vegetables<HeroUnderline /></em></CmsText></h1>
      <p><CmsText page="shop" field="description">Explore a wide range of farm-fresh, high-quality fruits and vegetables at fair prices, delivered to your doorstep.</CmsText></p>
          <CmsOptionalActions page="shop" />
    </div>
    <ul className="shop-lead-benefits" aria-label="Shopping benefits">
      {shopBenefits.map(({ Icon, label }) => <li key={label}><span><Icon aria-hidden="true" /></span>{label}</li>)}
    </ul>
    <div className="shop-lead-illustration" aria-hidden="true">
      <CmsHeroPhoto page="shop" src="/images/taazivo/shop/basket-hero.webp" />
    </div>
    <div className="shop-lead-search">
      <form className="shop-find" role="search" onSubmit={submitSearch}>
        <label htmlFor="shop-search"><Search /><span className="shop-visually-hidden">Search produce</span></label>
        <input id="shop-search" type="search" value={search} onChange={(event) => onSearch(event.target.value)}
          placeholder="Search for fruits and vegetables (e.g. Tomato, Aloo, Palak…)" />
        <button type="submit">Search</button>
      </form>
    </div>
  </section>;
}

export function ShopTabs({ category, categories, onCategory }: { category: string; categories: PublicCategory[]; onCategory: (category: string) => void }) {
  const names = new Map(categories.map(({ slug, name }) => [slug, name]));
  return <div className="shop-tabs" aria-label="Product categories">
    {shopCategories.filter(({ id }) => id === "all" || names.has(id)).map(({ Icon, id, name, mobileName }) => (
      <button type="button" aria-pressed={category === id} key={id} onClick={() => onCategory(id)}>
        <Icon />{mobileName ? <><span className="shop-lead-desktop">{name}</span><span className="shop-lead-mobile">{mobileName}</span></> : <span>{names.get(id) ?? name}</span>}
      </button>
    ))}
  </div>;
}

export function ShopSort({ sort, onSort, onFilters, count, range, favorites }: {
  sort: string; onSort: (sort: string) => void; onFilters: () => void;
  count: number; range: string; favorites: boolean;
}) {
  return <div className="shop-results-toolbar">
    <p className="shop-lead-desktop">Showing {range} of {count} products{favorites ? " · Favorites" : ""}</p>
    <p className="shop-lead-mobile"><b>{count}</b> {favorites ? "Favorites" : "Products"}</p>
    <div className="shop-results-actions">
      <button className="shop-mobile-filter" type="button" onClick={onFilters}><Filter />Filter<ChevronDown /></button>
      <label><span className="shop-lead-desktop">Sort by</span>
        <span className="shop-sort-select">
          <ArrowUpDown className="shop-lead-mobile" />
          <span className="shop-lead-mobile" aria-hidden="true">Sort: {shopSortOptions.find(([id]) => id === sort)?.[2]}</span>
          <select value={sort} aria-label="Sort products" onChange={(event) => onSort(event.target.value)}>
            {shopSortOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <ChevronDown className="shop-sort-chevron" />
        </span>
      </label>
      <button type="button" aria-pressed={sort === "price-low"} onClick={() => onSort("price-low")}>Price: Low to High</button>
      <button type="button" aria-pressed={sort === "biggest-drop"} onClick={() => onSort("biggest-drop")}><ArrowDown />Biggest Price Drop</button>
    </div>
  </div>;
}

export function ShopCard({ product, pack, quantity, onPack, onQuantity, liked, onWishlist, added, onAdd }: {
  product: StorefrontProduct; pack: SellingPack; quantity: number;
  onPack: (id: string) => void; onQuantity: (quantity: number) => void;
  liked: boolean; onWishlist: () => void; added: boolean; onAdd: () => void;
}) {
  const name = productName(product);
  const addLabel = !product.inStock ? "Out of stock" : added ? "Added!" : "Add to Cart";
  const unit = unitName(product);
  const comparison = marketComparison(pack);
  const availablePacks = product.packs.filter((entry) => entry.available);
  return <article className="shop-product">
    {comparison && comparison.percent > 0 && <span className={comparison.higher ? "shop-discount is-up" : "shop-discount"}
      aria-label={comparison.percent + (comparison.higher ? "% above market" : "% below market")}>
      {comparison.higher ? <ArrowUp /> : <ArrowDown />}{comparison.percent}%
    </span>}
    <button type="button" className="shop-favorite" aria-label={`Favorite ${name}`} aria-pressed={liked} onClick={onWishlist}>
      <Heart fill={liked ? "currentColor" : "none"} />
    </button>
    <Link className="shop-product-image" href={productUrl(product)} aria-label={`View ${name}`}>
      <img loading="lazy" decoding="async" src={productPhoto(product)} alt="" onError={(event) => {
        const image = event.currentTarget;
        if (image.getAttribute("src") !== product.fallbackImage) image.src = product.fallbackImage;
      }} />
    </Link>
    <h3><Link href={productUrl(product)}>{name}</Link></h3>
    <div className="shop-product-price" data-long-unit={unit.length >= 5 || undefined}>
      <strong>₹{formatPrice(pack.price)}<small>/{unit}</small></strong>
      {comparison && <span>Market price: ₹{formatPrice(comparison.price)}/{unit}</span>}
    </div>
    <div className="shop-buy">
      <div className="shop-quantity" aria-label={`Quantity for ${name}`}>
        <button type="button" aria-label={`Decrease quantity for ${name}`} disabled={!pack.available || quantity <= pack.minimum}
          onClick={() => onQuantity(quantity - 1)}><Minus /></button>
        {availablePacks.length > 1 ? <label>
          <select aria-label={`Selling pack for ${name}`} value={pack.id} onChange={(event) => onPack(event.target.value)}>
            {availablePacks.map((entry) => <option key={entry.id} value={entry.id}>{quantity > 1 ? `${quantity} × ` : ""}{entry.label}</option>)}
          </select><ChevronDown />
        </label> : <span>{quantity > 1 ? `${quantity} × ` : ""}{pack.label}</span>}
        <button type="button" aria-label={`Increase quantity for ${name}`} disabled={!pack.available || quantity >= pack.maximum}
          onClick={() => onQuantity(quantity + 1)}><Plus /></button>
      </div>
      <button type="button" className="shop-add" disabled={!product.inStock} aria-label={`${addLabel} – ${name}`} onClick={onAdd}>
        {product.inStock && <ShoppingCart />}{product.inStock && !added ? "Add" : addLabel}
      </button>
    </div>
  </article>;
}

export function ProductCard({ product }: { product: StorefrontProduct }) {
  const { addToCart, wishlist, toggleWishlist } = useStore();
  const [packId, setPackId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pack = selectedPack(product, packId);
  const count = Math.max(pack.minimum, Math.min(pack.maximum, quantity));
  function add() {
    if (!pack.available) return;
    addToCart(`${product.id}:${pack.id}`, count, pack.maximum);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1200);
  }

  return <ShopCard product={productForPack(product, pack)} pack={pack} quantity={count}
    onPack={(id) => { setPackId(id); setQuantity(1); setAdded(false); }}
    onQuantity={(value) => { setQuantity(value); setAdded(false); }}
    liked={wishlist.includes(product.id)} onWishlist={() => toggleWishlist(product.id)}
    added={added} onAdd={add} />;
}

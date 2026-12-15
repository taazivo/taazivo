"use client";

import { StoreLoader } from "@/components/StoreLoader";

import { NavigationLink as Link } from "@/components/NavigationLink";

import { PublicReviews } from "@/components/PublicReviews";
import { CmsOptionalActions, CmsOptionalHeroAsset, CmsOptionalLabel, useWebsiteCms } from "@/components/WebsiteCms";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowDown, ArrowRight, BarChart3, CalendarDays, CheckCircle2, Clock3, Heart, House,
  Maximize2, Minus, Package, Plus, ShieldCheck, ShoppingCart, Sprout, Truck, Zap,
} from "lucide-react";
import { PriceTrendChart } from "@/components/PriceTrendChart";
import { ShopCard } from "@/components/ShopPresentation";
import { useStore } from "@/components/StoreProvider";
import { StorefrontDialog, StorefrontService } from "@/components/StorefrontParts";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import {
  dateLabel, money, recordedPrices, productForPack, productName, productPhoto, selectedPack, unitName,
  type PriceHistoryRow, type StorefrontProduct,
} from "@/lib/storefrontCatalog";
import "../../home.css";
import "../../shop/shop.css";
import "./product.css";

const tabs = ["Description", "Nutrition & Benefits", "Storage Tips", "Sourcing"] as const;
const guarantees = [
  { Icon: Truck, title: "Delivery by Next Day", text: "Fresh to your doorstep" },
  { Icon: Clock3, title: "Order before 10 PM", text: "Get it delivered tomorrow" },
  { Icon: ShieldCheck, title: "Freshness Guarantee", text: "Handpicked, high-quality produce" },
  { Icon: Package, title: "Easy Replacement", text: "Contact us if there’s a quality issue." },
];

function galleryFor(product: StorefrontProduct) {
  const images = (product.photos ?? []).map((photo) => photo.image_url);
  const views = images[0] === "/images/taazivo/home/tomato.webp"
    ? [...images.filter((image) => image.startsWith("/images/taazivo/product/tomato-")), ...images] : images;
  return [...new Set(views.length ? views : [productPhoto(product)])];
}

function loadFallback(event: React.SyntheticEvent<HTMLImageElement>, fallback: string) {
  const image = event.currentTarget;
  if (image.getAttribute("src") !== fallback) image.src = fallback;
}

function relatedProducts(product: StorefrontProduct, items: StorefrontProduct[]) {
  const picks = product.id === "tomato" ? ["onion", "potato", "coriander", "banana"] : [];
  return [...items].filter((item) => item.id !== product.id && item.inStock).sort((a, b) => {
    const rank = (item: StorefrontProduct) => {
      const featured = picks.indexOf(item.id);
      return featured >= 0 ? featured : picks.length + (item.categorySlug === product.categorySlug ? 0 : 10000) + item.popularRank;
    };
    return rank(a) - rank(b);
  }).slice(0, 4);
}

export default function ProductDetail({ slug }: { slug: string }) {
  const { items, rows, loading, error } = useStorefrontCatalog({ historyProduct: slug });
  const product = items.find((item) => item.id === slug);

  return <div className="taazivo-home taazivo-product">
    <StorefrontService />
    <main className="home-shell product-shell">
        {loading && !product && <StoreLoader label="Loading product" />}
      {product ? <ProductContent product={product} rows={rows} related={relatedProducts(product, items)} /> :
        <section className="product-missing">
          <h1>{loading ? "Loading produce…" : error ? "The catalog is temporarily unavailable." : "Product unavailable"}</h1>
          {!loading && <Link className="home-pill" href="/shop">Browse fresh produce<ArrowRight /></Link>}
        </section>}
    </main>
  </div>;
}

function ProductContent({ product, rows, related }: { product: StorefrontProduct; rows: PriceHistoryRow[]; related: StorefrontProduct[] }) {
  const router = useRouter();
  const { addToCart, wishlist, toggleWishlist } = useStore();
  const [selectedPhoto, setSelectedPhoto] = useState("");
  const [zoom, setZoom] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Description");
  const [packId, setPackId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const name = productName(product);
  const pack = selectedPack(product, packId);
  const count = Math.max(pack.minimum, Math.min(pack.maximum, quantity));
  const displayUnit = pack.label.replace(/^1\s+/, "");
  const price = pack.price;
  const previous = pack.previousPrice;
  const liked = wishlist.includes(product.id);
  const gallery = galleryFor(product);
  const photo = gallery.includes(selectedPhoto) ? selectedPhoto : gallery[0];
  const points = recordedPrices(productForPack(product, pack), rows);
  const cheapest = [...points].reverse().reduce<(typeof points)[number] | undefined>(
    (best, point) => !best || point.price < best.price ? point : best, undefined,
  );
  const template = useWebsiteCms("product")?.hero;
  const templateHeading = template?.heading;
  const description = product.description || (product.id === "tomato"
    ? "Fresh, juicy tomatoes with a rich flavour for your everyday meals."
    : `${name} from our ${product.categoryName.toLowerCase()} selection, quality-checked before packing.`);

  function add(buyNow = false) {
    if (!pack.available) return;
    addToCart(`${product.id}:${pack.id}`, count, pack.maximum);
    if (buyNow) router.push("/cart");
    else setAdded(true);
  }

  return <>
    <nav className="product-crumb" aria-label="Breadcrumb">
      <Link href="/"><House />Home</Link><span>/</span><Link href="/shop">Shop</Link><span>/</span>
      <Link href={`/categories/${encodeURIComponent(product.categorySlug)}`}>{product.categoryName}</Link><span>/</span>
      <span aria-current="page">{name.split(" / ")[0]}</span>
    </nav>
    <section className="product-top">
      <div className="product-gallery">
        {gallery.length > 1 && <div className="product-thumbnails" aria-label="Product photos">
          {gallery.map((entry, index) => <button key={entry} type="button" aria-pressed={photo === entry} aria-label={`Show photo ${index + 1}`} onClick={() => setSelectedPhoto(entry)}>
            <img src={entry} alt="" onError={(event) => loadFallback(event, product.fallbackImage)} />
          </button>)}
        </div>}
        <div className="product-main-photo">
          <img src={photo} alt={name} fetchPriority="high" onError={(event) => loadFallback(event, product.fallbackImage)} />
          <button className="product-heart" type="button" aria-label={`Favorite ${name}`} aria-pressed={liked} onClick={() => toggleWishlist(product.id)}>
            <Heart fill={liked ? "currentColor" : "none"} />
          </button>
          <button className="product-zoom" type="button" aria-label="Enlarge product photo" onClick={() => setZoom(true)}><Maximize2 /></button>
        </div>
      </div>
      <div className="product-summary">
        <CmsOptionalLabel page="product" />
        <h1>{templateHeading?.includes("{product}") ? templateHeading.replaceAll("{product}", name)
          : templateHeading ? `${templateHeading} · ${name}`
          : name.includes(" / ") ? <>{name.split(" / ")[0]} <em>/</em> {name.split(" / ")[1]}</> : name}</h1>
        <p>{template?.description ? template.description.replaceAll("{description}", () => description).replaceAll("{product}", () => name) : description}</p>
        <CmsOptionalHeroAsset page="product" />
        <CmsOptionalActions page="product" />
        <div className="product-price"><strong>₹{money(price)}<small>/{displayUnit}</small></strong>
          {price !== previous && <del>₹{money(previous)}/{displayUnit}</del>}
          {previous > price && <span>Save ₹{money(previous - price)}/{displayUnit}</span>}
        </div>
        <p className={pack.available ? "product-stock" : "product-stock unavailable"}>{pack.available && <CheckCircle2 />}{pack.available ? "In stock" : "Out of stock"}</p>
        <div className="product-options">
          <div><b>Quantity</b><div className="product-stepper" aria-label="Quantity">
            <button type="button" aria-label="Decrease quantity" disabled={!pack.available || count <= pack.minimum} onClick={() => { setQuantity(count - 1); setAdded(false); }}><Minus /></button>
            <output aria-live="polite">{count}</output>
            <button type="button" aria-label="Increase quantity" disabled={!pack.available || count >= pack.maximum} onClick={() => { setQuantity(count + 1); setAdded(false); }}><Plus /></button>
          </div></div>
          <label><b>Unit</b><select value={pack.id} onChange={(event) => { setPackId(event.target.value); setQuantity(1); setAdded(false); }}>
            {(product.inStock ? product.packs.filter((entry) => entry.available) : [pack]).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select></label>
        </div>
        <div className="product-ctas">
          <button className="home-button home-primary" type="button" disabled={!pack.available} onClick={() => add()}><ShoppingCart />{added ? "Added to Cart" : "Add to Cart"}</button>
          <button className="home-button home-secondary" type="button" disabled={!pack.available} onClick={() => add(true)}><Zap />Buy Now</button>
        </div>
      </div>
    </section>

    <div className="product-benefits">
      {guarantees.map(({ Icon, title, text }) => <div key={title}><Icon /><span><b>{title}</b><small>{text}</small></span></div>)}
    </div>

    <div className="product-insight-grid">
      <section className="product-panel product-history" aria-labelledby="product-history-title">
        <div className="product-panel-heading"><BarChart3 /><div><h2 id="product-history-title">Track Price History</h2><p>See how the price of {name} has changed over the last 7 recorded days.</p></div></div>
        <div className="product-history-grid">
          <PriceTrendChart compact series={[{ name, points }]} unit={unitName(product)} title={`${name} price history`} />
          {cheapest && <div className="product-history-facts">
            <div><ArrowDown /><span><b>Lowest recorded price</b><strong>₹{money(cheapest.price)}/{unitName(product)}</strong></span></div>
            <div><CalendarDays /><span><b>Lowest-price date</b><strong>{dateLabel.format(new Date(cheapest.date))}</strong></span></div>
          </div>}
        </div>
        <div className="product-history-foot">

          <Link href={`/price-tracker?product=${encodeURIComponent(product.id)}#price-trend`}>Open Price Tracker <ArrowRight /></Link>
        </div>
      </section>
      <section className="product-panel product-farm">
        <img src="/images/taazivo/home/farmers.webp" alt="" loading="lazy" />
        <div>
          <h2><Sprout />Meet the Farmers</h2>
          <span>Our sourcing</span><h3>Trusted Markets &amp; Suppliers</h3>
          <p>Meet the network of mandis, local markets, verified suppliers, and growing farm partnerships behind our produce.</p>
          <Link className="home-pill" href="/farmers">Know More About Our Farmers<ArrowRight /></Link>
        </div>
      </section>
    </div>

    <section className="product-information" aria-label="Product information">
      <div className="product-tabs" aria-label="Product information topics">
        {tabs.map((topic) => <button type="button" key={topic} aria-pressed={tab === topic} onClick={() => setTab(topic)}>{topic}</button>)}
      </div>
      <ProductTab product={product} tab={tab} photo={photo} description={description} />
    </section>

    <section className="product-related">
      <div className="product-section-heading"><div><h2>Related <em>Products</em></h2><p>You may also like these fresh picks.</p></div><Link className="home-pill" href="/shop">View All<ArrowRight /></Link></div>
      <div className="product-related-grid">{related.map((item) => <RelatedCard key={item.id} product={item} />)}</div>
    </section>

    <section className="product-reviews" aria-labelledby="product-review-title">
      <div className="product-section-heading"><div><h2 id="product-review-title">Customer <em>Reviews</em></h2><p>What shoppers are saying about {name}.</p></div></div>
      <PublicReviews variant="product" product={product.id} key={product.id} />
    </section>

    {zoom && <StorefrontDialog title={name} onClose={() => setZoom(false)}>
      <img className="product-zoom-image" src={photo} alt={name} onError={(event) => loadFallback(event, product.fallbackImage)} />
    </StorefrontDialog>}
  </>;
}

function ProductTab({ product, tab, photo, description }: {
  product: StorefrontProduct; tab: (typeof tabs)[number]; photo: string; description: string;
}) {
  const name = productName(product);
  const isTomato = product.id === "tomato";
  const root = product.subcategory === "Root Vegetables";
  const greens = product.categorySlug === "leafy-greens" || product.subcategory === "Fresh Herbs";
  const text: Record<typeof tab, string> = {
    Description: isTomato ? "Our tomatoes are juicy and full of flavour. Their bright acidity makes them a versatile pick for curries, salads, sandwiches, sauces, and chutneys." : description,
    "Nutrition & Benefits": isTomato ? "Tomatoes provide vitamin C and the natural pigment lycopene. Enjoy them raw in salads or cooked into sauces and curries."
      : `Use ${name} as part of varied meals alongside other fruits, vegetables, and ingredients. Serving sizes and nutrient content vary with the produce.`,
    "Storage Tips": isTomato ? "Let firm tomatoes ripen at room temperature. Refrigerate ripe tomatoes if you need to keep them longer, and refrigerate cut tomatoes in a covered container."
      : greens ? "Refrigerate leafy produce and herbs. Keep them dry in a breathable bag or container, and rinse before use."
      : root ? "Keep uncut roots such as potatoes and onions in a cool, dry, ventilated place. Refrigerate cut portions in a covered container."
      : "Store according to ripeness and the instructions on the pack. Refrigerate cut produce in a clean, covered container.",
    Sourcing: "We source from trusted wholesale mandis, local markets, and verified suppliers while building longer-term relationships with growers.",
  };

  return <div className="product-tab-grid">
    <div className="product-panel product-tab-copy">
      <div><h3>{tab === "Description" ? `About ${name}` : tab}</h3><p>{text[tab]}</p>
        {tab === "Sourcing" && <Link className="home-text-link" href="/farmers">About our sourcing<ArrowRight /></Link>}</div>
      <img src={photo} alt="" loading="lazy" onError={(event) => loadFallback(event, product.fallbackImage)} />
    </div>
    <ul className="product-detail-points">
      {(isTomato ? ["Naturally ripened produce", "Rich, juicy and full of flavour", "Handpicked and quality checked", "Ideal for salads, curries and sauces"]
        : ["Quality checked before packing", `From our ${product.categoryName.toLowerCase()} selection`, "Packed with care for delivery"]).map((point) => <li key={point}><CheckCircle2 />{point}</li>)}
    </ul>
  </div>;
}

function RelatedCard({ product }: { product: StorefrontProduct }) {
  const router = useRouter();
  const { addToCart, wishlist, toggleWishlist } = useStore();
  const [packId, setPackId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const pack = selectedPack(product, packId);
  const count = Math.max(pack.minimum, Math.min(pack.maximum, quantity));
  return <ShopCard product={productForPack(product, pack)} pack={pack}
    onPack={(id) => { setPackId(id); setQuantity(1); setAdded(false); }} quantity={count}
    onQuantity={(value) => { setQuantity(value); setAdded(false); }} liked={wishlist.includes(product.id)} onWishlist={() => toggleWishlist(product.id)}
    added={added} onAdd={() => { if (pack.available) { addToCart(`${product.id}:${pack.id}`, count, pack.maximum); setAdded(true); } }} />;
}

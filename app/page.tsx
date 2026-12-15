"use client";

import { StoreLoader } from "@/components/StoreLoader";

import { NavigationLink as Link } from "@/components/NavigationLink";

import { PublicReviews } from "@/components/PublicReviews";
import { CmsHeroPhoto, CmsSlotText, CmsText, useWebsiteCms } from "@/components/WebsiteCms";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowDown, ArrowDownRight, ArrowRight, BarChart3, Coins, MapPin, Package, RefreshCw,
  ShoppingCart, Sprout, Tag, TrendingUp, Truck, Warehouse,
} from "lucide-react";
import { HeroUnderline } from "@/components/TaazivoIllustrations";
import {
  StorefrontBrand, StorefrontService,
} from "@/components/StorefrontParts";
import { useSiteActions } from "@/components/SiteFrame";
import { useStore } from "@/components/StoreProvider";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import { cmsImageUrl, type CmsImageRef } from "@/lib/cmsModel";
import { hasPriceDropToday, selectedPack, money, priceChange as percentChange, productName, productPhoto, productUrl, unitName } from "@/lib/storefrontCatalog";
import "./home.css";

const images = "/images/taazivo/";
const artwork = images + "home/";

const categories = [
  { name: "Vegetables", href: "/categories/vegetables", photo: "category-vegetables" },
  { name: "Fruits", href: "/categories/fruits", photo: "category-fruits" },
  { name: "Leafy Greens", href: "/categories/leafy-greens", photo: "category-leafy-greens" },
  { name: "Seasonal Picks", href: "/categories/seasonal-picks", photo: "category-seasonal" },
  { name: "Root Vegetables", href: "/categories/vegetables?subcategory=Root%20Vegetables", photo: "root-vegetables" },
  { name: "Herbs & Essentials", href: "/categories/herbs-essentials", photo: "herbs" },
  { name: "Exotic Fruits", href: "/categories/exotic-fruits", photo: "category-exotic-fruits" },
  { name: "Salad Vegetables", href: "/categories/leafy-greens?subcategory=Salad%20Greens", photo: "salad-vegetables" },
];

const benefits = [
  { Icon: Sprout, title: ["Taazivo", "Produce"], description: "Direct from trusted farms" },
  { Icon: Coins, title: ["Market-Linked", "Pricing"], description: "Fair prices that move with the market" },
  { Icon: Truck, title: ["Next-Day", "Delivery"], description: "Order by 10 PM, get it tomorrow" },
  { Icon: Warehouse, title: ["No Unnecessary", "Storage"], description: "Fresher produce, naturally" },
];

const promises = [
  { Icon: Sprout, title: "Fresh Every Morning", description: "Sourced from farms and packed the same day." },
  { Icon: RefreshCw, title: "Easy Replacement", description: "Not satisfied? Get a quick and hassle-free replacement." },
  { Icon: Tag, title: "Fair Market-Linked Pricing", description: "Transparent, competitive prices you can trust." },
];

const steps = [
  { Icon: ShoppingCart, title: "Shop", description: "Choose fresh fruits & vegetables at great prices." },
  { Icon: Package, title: "We Pack", description: "Carefully sourced, quality-checked and packed with care." },
  { Icon: Truck, title: "Get it Delivered", description: "Receive fresh produce at your doorstep the next day." },
];

const bannerUrl = (ref?: CmsImageRef) => ref ? `url("${cmsImageUrl(ref)}")` : undefined;

const featuredIds = ["tomato", "potato", "onion", "banana"];
function FarmNote({ local = false }: { local?: boolean }) {
  return <span className="home-farm-note" aria-hidden="true">From<br />{local ? "Local Farms" : "Our Farms"}<br />to Your Home<ArrowDownRight /></span>;
}

function OutlineLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="home-pill" href={href}>{children}<ArrowRight /></Link>;
}

export default function Home() {
  const { addToCart } = useStore();
  const cms = useWebsiteCms("home");
  const { items: products, categories: liveCategories, loading: catalogLoading } = useStorefrontCatalog();
  const openSitePanel = useSiteActions();
  const [added, setAdded] = useState("");
  const addTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(addTimer.current), []);

  const ordered = [...products].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    const aIndex = featuredIds.indexOf(a.id);
    const bIndex = featuredIds.indexOf(b.id);
    return (aIndex < 0 ? featuredIds.length : aIndex) - (bIndex < 0 ? featuredIds.length : bIndex);
  });
  const featured = [...new Set([...(cms?.featuredProducts ?? []), ...ordered.filter((item) => item.featured).map((item) => item.id)])].flatMap((id) => {
    const product = products.find((entry) => entry.id === id);
    return product ? [product] : [];
  });
  const activeCategories = new Set(liveCategories.map(({ slug }) => slug));
  const visibleCategories = categories.filter((entry) => catalogLoading || activeCategories.has(entry.href.split("/").at(-1)?.split("?")[0] ?? ""));
  const curatedCategories = (cms?.featuredCategories ?? []).flatMap((slug) =>
    visibleCategories.filter((category) => category.href === `/categories/${slug}`));
  const deals = ordered.filter((product) => product.inStock && hasPriceDropToday(product)).slice(0, 4);
  const preview = ordered.find((product) => product.id === "tomato") ?? ordered[0];

  return (
    <div className="taazivo-home" id="home">
      <main>
        {catalogLoading && <StoreLoader label="Loading produce" />}
        <StorefrontService />

        <section className="home-hero home-stage" aria-labelledby="home-hero-title">
          <div className="home-farmer-photo"><CmsHeroPhoto page="home" src={artwork + "farmer.webp"} alt="Farmer holding a basket of freshly harvested vegetables" /></div>
          <FarmNote local />
          <div className="home-shell">
            <div className="home-hero-copy">
              <span className="home-eyebrow"><Sprout /> <CmsText page="home" field="label">Fresh Fruits &amp; Vegetables</CmsText></span>
              <h1 id="home-hero-title"><CmsText page="home" field="heading">Farm Fresh Produce<br />Delivered to Your<br /><em>Doorstep<HeroUnderline /></em></CmsText></h1>
              <p><CmsText page="home" field="description">Fresh, high-quality fruits and vegetables sourced with care, priced fairly, and delivered to your home next day.</CmsText></p>
              <div className="home-hero-buttons">
                <Link className="home-button home-primary" href={cms?.hero.primary?.href || "/shop"}>{cms?.hero.primary?.label || <><ShoppingCart />Shop Fresh Now<ArrowRight /></>}</Link>
                <Link className="home-button home-secondary" href={cms?.hero.secondary?.href || "/price-tracker"}>{cms?.hero.secondary?.label || <><TrendingUp />Check Today’s Prices</>}</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="home-benefits home-wide" aria-label="The Taazivo promise">
          {benefits.map(({ Icon, title: [firstLine, secondLine], description }) => (
            <div key={firstLine}>
              <Icon aria-hidden="true" />
              <b>{firstLine}<br />{secondLine}</b>
              <small>{description}</small>
            </div>
          ))}
        </section>

        <section id="products" className="home-section home-shell home-deals-section">
          <div className="home-section-head">
            <div><h2>Today’s <em>Price Drops</em></h2><p>Grab your favourites at lower prices today!</p></div>
            <OutlineLink href="/shop?deals=1">View All Deals</OutlineLink>
          </div>
          <div className="home-deals">
            {deals.map((product) => (
              <article key={product.id} className="home-deal">
                <span className="home-discount"><ArrowDown />{Math.abs(percentChange(product))}%</span>
                <Link className="home-deal-photo" href={productUrl(product)} aria-label={`View ${productName(product)}`}><img src={productPhoto(product)} alt="" loading="lazy" decoding="async" /></Link>
                <h3><Link href={productUrl(product)}>{productName(product)}</Link></h3>
                <div className="home-deal-prices"><strong>₹{money(product.price)}<small>/{unitName(product)}</small></strong><del>₹{money(product.previousPrice)}/{unitName(product)}</del></div>
                <div className="home-deal-bottom">
                  <span>Save ₹{money(product.previousPrice - product.price)}/{unitName(product)}</span>
                  <button className="home-pill" type="button" aria-label={`Add ${product.name} to cart`} onClick={() => {
                    const pack = selectedPack(product);
                    addToCart(`${product.id}:${pack.id}`, pack.minimum, pack.maximum);
                    setAdded(product.id);
                    clearTimeout(addTimer.current);
                    addTimer.current = setTimeout(() => setAdded(""), 1200);
                  }}><ShoppingCart />{added === product.id ? "Added" : "Add"}</button>
                </div>
              </article>
            ))}
          </div>
          {deals.length === 0 && <p>No price drops today. <Link href="/shop">Browse fresh produce</Link></p>}
        </section>

        {featured.length > 0 && <section className="home-section home-shell">
          <div className="home-section-head"><h2>Featured <em>Produce</em></h2></div>
          <div className="home-categories">
            {featured.map((product) => <Link key={product.id} href={productUrl(product)}><img src={productPhoto(product)} alt="" loading="lazy" /><b>{productName(product)}</b></Link>)}
          </div>
        </section>}

        <section className="home-section home-shell home-category-section" id="categories">
          <div className="home-section-head">
            <div><h2>Shop by <em>Category</em></h2><p>Explore fresh produce from our wide range of categories.</p></div>
            <OutlineLink href="/categories">View All Categories</OutlineLink>
          </div>
          <div className="home-categories">
            {(curatedCategories.length ? curatedCategories : visibleCategories).map((category) => <Link href={category.href} key={category.name}><img src={artwork + category.photo + ".webp"} alt="" loading="lazy" /><b>{category.name}</b></Link>)}
          </div>
        </section>

        <section className="home-tools home-shell" id="tracker" aria-label="Shopping tools">
          <article>
            <BarChart3 />
            <div><h2>Track Daily Prices</h2><p>Check price trends, compare rates and buy at the right time.</p>
              <Link className="home-text-link" href="/price-tracker">Open Price Tracker <ArrowRight /></Link>
            </div>
            <div className="home-phone" aria-hidden="true"><div className="home-phone-notch" /><b>{preview ? preview.name.split(" / ")[0] : "Price Tracker"}</b>
              {preview && <strong>₹{money(preview.price)}<small>/{unitName(preview)}</small> <span>{percentChange(preview) > 0 ? "↑" : "↓"} {Math.abs(percentChange(preview))}%</span></strong>}
              <svg viewBox="0 0 120 42"><path d="M3 38L21 23L40 31L62 17L84 29L100 27L117 10V42H3Z" fill="#e0f5c5" /><polyline points="3,38 21,23 40,31 62,17 84,29 100,27 117,10" fill="none" stroke="#31ae19" strokeWidth="2" />{[[3,38],[21,23],[40,31],[62,17],[84,29],[100,27],[117,10]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="2.7" fill="#39c921" stroke="#178915" />)}</svg>
            </div>
          </article>
          <article>
            <ShoppingCart />
            <div><h2>My Daily Basket</h2><p>Save your regular items and order them quickly anytime.</p>
              <Link className="home-text-link" href="/shop?wishlist=1">Create Your Basket <ArrowRight /></Link>
            </div>
            <img src={artwork + "daily-basket.webp"} alt="" loading="lazy" />
          </article>
        </section>

        <section className="home-section home-shell home-how">
          <div className="home-section-head"><div><h2>How It Works</h2><p>Fresh produce at your doorstep in 3 simple steps.</p></div></div>
          <ol>{steps.map(({ Icon, title, description }, index) => <li key={title}>
            <span className="home-step-icon"><Icon /></span><div><h3>{index + 1}. {title}</h3><p>{description}</p></div>{index < steps.length - 1 && <ArrowRight className="home-step-arrow" />}
          </li>)}</ol>
        </section>

        <section className="home-shop-banner home-wide" style={{
          "--shop-banner-image": bannerUrl(cms?.assets["shop-desktop"]),
          "--shop-banner-mobile": bannerUrl(cms?.assets["shop-mobile"]),
        } as CSSProperties}>
          <h2><CmsSlotText page="home" slot="shop-heading">Fresh Produce. Better Savings.<br />Start Shopping on Taazivo Today!</CmsSlotText></h2>
          <Link className="home-pill home-white" href="/shop"><ShoppingCart />Shop Now<ArrowRight /></Link>
        </section>

        <section className="home-section home-shell home-review-section">
          <div className="home-section-head">
            <div><h2>Customer <em>Reviews</em></h2><p>Feedback from verified Taazivo orders.</p></div>
          </div>
          <PublicReviews />
        </section>

        <section className="home-section home-shell home-guarantee">
          <div className="home-section-head"><div><h2><CmsSlotText page="home" slot="freshness-heading">Freshness <em>Guarantee</em></CmsSlotText></h2><p><CmsSlotText page="home" slot="freshness-body">Our simple promises to bring you the freshest and highest-quality produce, always.</CmsSlotText></p></div></div>
          <div className="home-promises">{promises.map(({ Icon, title, description }) => <article key={title}><Icon /><div><h3>{title}</h3><p>{description}</p></div></article>)}</div>
        </section>

        <section className="home-farmers home-stage" id="farmers">
          <div className="home-farmer-photo"><img src={artwork + "farmers.webp"} alt="Taazivo farm partner beside a basket of produce in his field" loading="lazy" /></div>
          <FarmNote />
          <div className="home-shell">
            <div className="home-farmers-copy">
              <h2>Meet <em>Our Farmers</em></h2>
              <p>We work directly with a network of trusted farmers across regions to bring you fresh, seasonal, and high-quality produce. This means better prices for you and a fairer, more sustainable income for our farmers.</p>
              <OutlineLink href="/farmers">Know Our Farmers</OutlineLink>
            </div>
          </div>
        </section>

        <section className="home-order-banner home-wide" style={{
          "--order-banner-image": bannerUrl(cms?.assets["delivery-banner"]),
        } as CSSProperties}>
          <h2><CmsSlotText page="home" slot="delivery-heading">Order Tonight. Get Fresh<br /><em>Delivery Tomorrow.</em></CmsSlotText></h2>
          <div><Link className="home-pill home-white" href="/shop"><ShoppingCart />Start Shopping<ArrowRight /></Link>
            <button type="button" className="home-pill home-on-green" onClick={() => openSitePanel("location")}><MapPin />Check Delivery Area<ArrowRight /></button></div>
          <span className="home-bag-brand" aria-hidden="true"><StorefrontBrand /></span>
        </section>
      </main>

    </div>
  );
}


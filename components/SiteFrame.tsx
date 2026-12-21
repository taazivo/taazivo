"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { NavigationLink as Link } from "@/components/NavigationLink";
import { usePathname } from "next/navigation";
import {
  AlarmClock, ChevronDown, Clock3, Facebook, Headphones, Heart, Instagram, Leaf, Linkedin,
  Mail, MapPin, Menu, Package, RefreshCw, Search, ShieldCheck, ShoppingBasket, ShoppingCart,
  Truck, UserRound, X, Youtube,
  type LucideIcon,
} from "lucide-react";
import type { PublicCategory } from "@/lib/storefrontCatalog";
import { useStore } from "@/components/StoreProvider";
import { StorefrontSearch } from "@/components/StorefrontParts";
import { StorefrontLocation } from "@/components/StorefrontLocation";
import { StorefrontAccount, type AccountNotice } from "@/components/StorefrontAccount";
import { CmsLogo, CmsSections, useWebsiteCms } from "@/components/WebsiteCms";
import { readEmailLink } from "@/lib/emailLink";
import { SiteLogo } from "@/components/SiteLogo";

type Panel = "location" | "search" | "account";
type OpenPanel = (panel: Panel) => void;
const SiteActions = createContext<OpenPanel | null>(null);

export function useSiteActions() {
  const open = useContext(SiteActions);
  if (!open) throw new Error("Site actions require SiteFrame");
  return open;
}

export function SiteFrame({ children }: { children: ReactNode }) {
  const checkout = /^\/checkout(?:\/|$)/.test(usePathname() ?? "");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [accountNotice, setAccountNotice] = useState<AccountNotice | null>(null);
  const close = () => { setPanel(null); setAccountNotice(null); };

  useEffect(() => {
    const url = new URL(window.location.href);
    const notice = readEmailLink(url);
    if (!notice) return;
    window.history.replaceState(window.history.state, "", url);
    setAccountNotice(notice);
    setPanel("account");
  }, []);

  return <SiteActions.Provider value={setPanel}>
    <div className="site-frame">
      <a className="site-skip" href="#site-content">Skip to content</a>
      <SiteHeader />
      <div className="site-frame-content" id="site-content" tabIndex={-1}>{children}{!checkout && <CmsSections />}</div>
      {!checkout && <><SiteFooter /><MobileDock /></>}
      {panel && <div className="taazivo-home site-dialog-layer">
        {panel === "location" && <StorefrontLocation onClose={close} />}
        {panel === "search" && <StorefrontSearch onClose={close} />}
        {panel === "account" && <StorefrontAccount notice={accountNotice} onClose={close} />}
      </div>}
    </div>
  </SiteActions.Provider>;
}

const navLinks = [
  { name: "Home", href: "/", active: (path: string) => path === "/" },
  { name: "Shop", href: "/shop", active: (path: string) => path === "/shop" || path.startsWith("/products/") },
  { name: "Categories", href: "/categories", active: (path: string) => path === "/categories" || path.startsWith("/categories/") },
  { name: "Price Tracker", href: "/price-tracker", active: (path: string) => path === "/price-tracker" },
  { name: "Our Farmers", href: "/farmers", active: (path: string) => path === "/farmers" },
  { name: "Blog", href: "/blog", active: (path: string) => path === "/blog" || path.startsWith("/blog/") },
];

function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [catalogCategories, setCatalogCategories] = useState<PublicCategory[] | null>(null);
  const [categoriesUnavailable, setCategoriesUnavailable] = useState(false);
  const slots = useWebsiteCms("navigation")?.slots ?? {};
  const { cartCount } = useStore();
  const openPanel = useSiteActions();
  const [openMenu, setOpenMenu] = useState<{ path: string; kind: "navigation" | "categories" | "both" } | null>(null);
  const navId = useId();
  const categoryId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const categoryButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const activeMenu = openMenu?.path === pathname ? openMenu.kind : null;
  const navigationOpen = activeMenu === "navigation" || activeMenu === "both";
  const categoriesOpen = activeMenu === "categories" || activeMenu === "both";
  useEffect(() => {
    if (!categoriesOpen) return;
    const controller = new AbortController();
    fetch("/api/catalog?categories=1", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Categories unavailable");
      const { categories } = await response.json() as { categories: PublicCategory[] };
      if (!controller.signal.aborted) {
        setCatalogCategories(categories);
        setCategoriesUnavailable(false);
      }
    }).catch(() => { if (!controller.signal.aborted) setCategoriesUnavailable(true); });
    return () => controller.abort();
  }, [categoriesOpen]);

  useEffect(() => {
    if (navigationOpen) navigation.current?.querySelector<HTMLAnchorElement>("a")?.focus();
  }, [navigationOpen]);

  useEffect(() => {
    if (!activeMenu) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpenMenu(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpenMenu(null);
      (navigationOpen ? menuButton : categoryButton).current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [activeMenu, navigationOpen]);

  return <header className="site-header" ref={header}>
    <div className="site-shell site-header-inner">
      <Link className="site-brand-link" href="/" aria-label="Taazivo home" onClick={() => setOpenMenu(null)}><CmsLogo><SiteLogo /></CmsLogo></Link>
      <nav ref={navigation} className={navigationOpen ? "site-main-nav is-open" : "site-main-nav"} id={navId} aria-label="Main navigation">
        {navLinks.map(({ name, href, active }) => {
          const key = ({ "Price Tracker": "tracker", "Our Farmers": "farmers" } as Record<string, string>)[name] ?? name.toLowerCase();
          const label = slots[key]?.label || name;
          const target = slots[key]?.href || href;
          return name === "Categories" ? (
          <div className="site-category-menu" key={name}>
            <div className={active(pathname) ? "site-nav-item is-active" : "site-nav-item"}>
              <Link href={target} aria-current={pathname === target ? "page" : undefined} onClick={() => setOpenMenu(null)}>{label}</Link>
              <button type="button" ref={categoryButton} aria-label="Browse produce categories" aria-expanded={categoriesOpen}
                aria-controls={categoryId} onClick={() => {
                  const kind = navigationOpen ? categoriesOpen ? "navigation" : "both" : categoriesOpen ? null : "categories";
                  setOpenMenu(kind ? { path: pathname, kind } : null);
                }}><ChevronDown /></button>
            </div>
            {categoriesOpen && <div className="site-category-links" id={categoryId}>
              {!catalogCategories && <Link href="/categories">{categoriesUnavailable ? "Browse categories" : "Loading categories…"}</Link>}
              {catalogCategories?.map((category) => <Link key={category.slug} href={slots[`category-${category.slug}`]?.href || `/categories/${category.slug}`}
                aria-current={pathname === `/categories/${category.slug}` ? "page" : undefined} onClick={() => setOpenMenu(null)}>{slots[`category-${category.slug}`]?.label || category.name}</Link>)}
            </div>}
          </div>
        ) : (
          <Link className={active(pathname) ? "site-nav-item is-active" : "site-nav-item"} key={name} href={target}
            aria-current={pathname === target ? "page" : undefined} onClick={() => setOpenMenu(null)}>{label}</Link>
        ); })}
        <Link className="site-mobile-link site-nav-item" href={slots.about?.href || "/about"} aria-current={pathname === "/about" ? "page" : undefined} onClick={() => setOpenMenu(null)}>{slots.about?.label || "About Us"}</Link>
        <Link className="site-mobile-link site-nav-item" href={slots.contact?.href || "/contact"} aria-current={pathname === "/contact" ? "page" : undefined} onClick={() => setOpenMenu(null)}>{slots.contact?.label || "Contact Us"}</Link>
      </nav>
      <div className="site-header-actions">
        <button type="button" aria-label="Search" onClick={() => { setOpenMenu(null); openPanel("search"); }}><Search /></button>
        <button type="button" aria-label="Account" onClick={() => { setOpenMenu(null); openPanel("account"); }}><UserRound /></button>
        <Link href="/shop?wishlist=1" aria-label="Favorites"><Heart /></Link>
        <Link href="/cart" aria-label={`Cart, ${cartCount} items`} aria-current={pathname === "/cart" ? "page" : undefined}><CartGlyph count={cartCount} /></Link>
      </div>
      <button type="button" className="site-menu-toggle" ref={menuButton} aria-label={navigationOpen ? "Close menu" : "Open menu"}
        aria-controls={navId} aria-expanded={navigationOpen} onClick={() => setOpenMenu(navigationOpen ? null : { path: pathname, kind: "navigation" })}>
        {navigationOpen ? <X /> : <Menu />}
      </button>
    </div>
  </header>;
}

function CartGlyph({ count }: { count: number }) {
  return <span className="site-cart-icon"><ShoppingCart />{count > 0 && <span aria-hidden="true">{count}</span>}</span>;
}

function MobileDock() {
  const { cartCount } = useStore();
  const pathname = usePathname();
  const slots = useWebsiteCms("navigation")?.slots ?? {};
  const openPanel = useSiteActions();
  return <nav className="site-mobile-dock" aria-label="Shopping shortcuts">
    <button type="button" onClick={() => openPanel("location")}><MapPin /><span>{slots["dock-location"]?.label || "Location"}</span></button>
    <button type="button" onClick={() => openPanel("search")}><Search /><span>{slots["dock-search"]?.label || "Search"}</span></button>
    <button type="button" onClick={() => openPanel("account")}><UserRound /><span>{slots["dock-account"]?.label || "Account"}</span></button>
    <Link href={slots["dock-favorites"]?.href || "/shop?wishlist=1"}><Heart /><span>{slots["dock-favorites"]?.label || "Favorites"}</span></Link>
    <Link href={slots["dock-cart"]?.href || "/cart"} aria-label={`Cart, ${cartCount} items`} aria-current={pathname === "/cart" ? "page" : undefined}>
      <CartGlyph count={cartCount} /><span>{slots["dock-cart"]?.label || "Cart"}</span>
    </Link>
  </nav>;
}

const profiles = [
  { Icon: Instagram, name: "Instagram", href: process.env.NEXT_PUBLIC_TAAZIVO_INSTAGRAM_URL },
  { Icon: Facebook, name: "Facebook", href: process.env.NEXT_PUBLIC_TAAZIVO_FACEBOOK_URL },
  { Icon: Youtube, name: "YouTube", href: process.env.NEXT_PUBLIC_TAAZIVO_YOUTUBE_URL },
  { Icon: Linkedin, name: "LinkedIn", href: process.env.NEXT_PUBLIC_TAAZIVO_LINKEDIN_URL },
];

function SiteFooter() {
  const openPanel = useSiteActions();
  const footer = useWebsiteCms("footer");
  const slots = footer?.slots ?? {};
  const label = (key: string, fallback: string) => slots[key]?.label || fallback;
  const target = (key: string, fallback: string) => slots[key]?.href || fallback;
  return <footer className="site-footer" id="footer">
    <div className="site-shell site-footer-grid">
      <div className="site-footer-brand">
        <Link href="/" className="site-footer-logo" aria-label="Taazivo home"><CmsLogo page="footer"><SiteLogo /></CmsLogo></Link>
        <p className="site-footer-description"><Leaf aria-hidden="true" />{footer?.description || "Fresh fruits and vegetables from trusted sources, delivered to your doorstep with care."}</p>
        <div className="site-social" aria-label="Social profiles">
          {profiles.map(({ Icon, name, href }) => {
            const url = target(name.toLowerCase(), href || "");
            const title = label(name.toLowerCase(), name);
            return url.startsWith("https://") ? <a key={name} href={url} aria-label={title}><Icon /></a>
              : <span key={name} role="img" aria-label={title}><Icon /></span>;
          })}
        </div>
      </div>
      <FooterColumn Icon={ShoppingBasket} title="Products">
        <Link href={target("all", "/shop")}>{label("all", "All Products")}</Link>
        <Link href={target("vegetables", "/categories/vegetables")}>{label("vegetables", "Vegetables")}</Link>
        <Link href={target("fruits", "/categories/fruits")}>{label("fruits", "Fruits")}</Link>
        <Link href={target("leafy", "/categories/leafy-greens")}>{label("leafy", "Leafy Greens")}</Link>
        <Link href={target("seasonal", "/categories/seasonal-picks")}>{label("seasonal", "Seasonal Picks")}</Link>
      </FooterColumn>
      <FooterColumn Icon={Leaf} title="Company">
        <Link href={target("about", "/about")}>{label("about", "About Us")}</Link>
        <Link href={target("farmers", "/farmers")}>{label("farmers", "Our Farmers")}</Link>
        <Link href={target("sustainability", "/farmers#featured-farmers")}>{label("sustainability", "Sustainability")}</Link>
        <Link href={target("careers", "/contact?topic=careers#contact-form")}>{label("careers", "Careers")}</Link>
        <Link href={target("blog", "/blog")}>{label("blog", "Blog")}</Link>
      </FooterColumn>
      <FooterColumn Icon={Headphones} title="Customer Support">
        <Link href={target("faq", "/farmers#sourcing-faq")}><ShieldCheck />{label("faq", "FAQs")}</Link>
        <Link href={target("replacement", "/contact?topic=replacement#contact-form")}><RefreshCw />{label("replacement", "Replace an Item")}</Link>
        <Link href={target("returns", "/contact?topic=returns#contact-form")}><ShieldCheck />{label("returns", "Refund & Returns")}</Link>
        <a href={target("email", "mailto:support@taazivo.in")}><Mail />{label("email", "support@taazivo.in")}</a>
        <Link href={target("contact", "/contact")}><Headphones />{label("contact", "Contact Us")}</Link>
      </FooterColumn>
      <FooterColumn Icon={Truck} title="Delivery Information">
        <span><Clock3 />{label("next-day", "Next-day Delivery")}</span>
        <span><AlarmClock />{label("cutoff", "Order before 10 PM")}</span>
        <button type="button" onClick={() => openPanel("location")}><MapPin />{label("delivery-area", "Check Delivery Area")}</button>
        <Link href={target("delivery", "/contact#delivery-info")}><Package />{label("delivery", "Delivery Policy")}</Link>
      </FooterColumn>
    </div>
    <div className="site-footer-bottom">
      <svg viewBox="0 0 1440 105" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 21C160 6 231 70 418 38S679 5 893 39 1124 8 1252 17s139 11 188 17V105H0Z" fill="#eff8e2" />
        <path d="M0 66C123 66 201 27 368 57s263-2 441 4c184 6 209 27 365 13s180-22 266-33v64H0Z" fill="#e0f3cb" />
      </svg>
      <p>{footer?.copyright || "© 2025 Taazivo. All rights reserved."}</p>
    </div>
  </footer>;
}

function FooterColumn({ Icon, title, children }: { Icon: LucideIcon; title: string; children: ReactNode }) {
  return <div className="site-footer-column">
    <h2><span><Icon aria-hidden="true" /></span>{title}</h2>
    <div className="site-footer-links">{children}</div>
  </div>;
}

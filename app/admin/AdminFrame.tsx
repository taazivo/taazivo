"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BookOpen, ChartNoAxesCombined, CircleDollarSign, Headset, Star, Boxes, CalendarDays, ChevronDown, FilePenLine, Images, LayoutDashboard, LayoutGrid, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings2, Tags, History, MapPin, Truck, ShoppingBasket, Map, PackageCheck, ClipboardList, UsersRound, Warehouse, X } from "lucide-react";
import { SiteLogo } from "@/components/SiteLogo";
import { adminRoles, canEditWebsite, canManageSettings, canManageOrders, canManageProcurement, canPackOrders, canReadCatalog, canManageFinance, canManageSupport, canModerateReviews, type AdminRole } from "@/lib/adminPermissions";
import type { Notice } from "@/lib/phase6";
import { AdminSignOut } from "./AdminForms";

export function AdminFrame({ children, email, role, notices }: {
  children: ReactNode; email: string; role: AdminRole; notices: Notice[];
}) {
  const path = usePathname();
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLDialogElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    sidebar.current?.querySelector<HTMLAnchorElement>("nav a")?.focus();
    const layout = window.matchMedia("(max-width: 850px)");
    const closeOnResize = () => { if (!layout.matches) setMobileOpen(false); };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobileOpen(false);
      mobileToggle.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    layout.addEventListener("change", closeOnResize);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      layout.removeEventListener("change", closeOnResize);
    };
  }, [mobileOpen]);
  const routes = [
    ...(canEditWebsite(role) ? [
      { href: "/admin/website", title: "Website CMS", group: "Online store", Icon: FilePenLine },
      { href: "/admin/blog", title: "Blog", group: "Online store", Icon: BookOpen },
      { href: "/admin/website/media", title: "Media library", group: "Online store", Icon: Images },
    ] : []),
    { href: "/admin", title: "Overview", group: "Business & operations", Icon: LayoutDashboard },
    ...(canManageSettings(role) ? [{ href: "/admin/settings", title: "Business settings", group: "Business & operations", Icon: Settings2 }] : []),
    ...(canManageOrders(role) ? [
      { href: "/admin/orders", title: "Orders", group: "Business & operations", Icon: ShoppingBasket },
      { href: "/admin/customers", title: "Customers", group: "Business & operations", Icon: UsersRound },
      { href: "/admin/fulfillment", title: "Daily operations", group: "Fulfillment", Icon: ClipboardList },
      { href: "/admin/area-orders", title: "Area-wise orders", group: "Fulfillment", Icon: Map },
      { href: "/admin/delivery-zones", title: "Delivery zones", group: "Fulfillment", Icon: MapPin },
      { href: "/admin/delivery-batches", title: "Delivery batches", group: "Fulfillment", Icon: Truck },
    ] : []),
    ...(canManageSettings(role) ? [{ href: "/admin/area-demand", title: "Area demand", group: "Fulfillment", Icon: MapPin }] : []),
    ...(canManageFinance(role) ? [{ href: "/admin/payments", title: "Payments", group: "Business & operations", Icon: CircleDollarSign }] : []),
    ...(canManageOrders(role) ? [{ href: "/admin/reports", title: "Reports", group: "Business & operations", Icon: ChartNoAxesCombined }] : []),
    ...(canManageSupport(role) ? [{ href: "/admin/support", title: "Customer support", group: "Customer service", Icon: Headset }] : []),
    ...(canModerateReviews(role) ? [{ href: "/admin/reviews", title: "Reviews", group: "Customer service", Icon: Star }] : []),
    { href: "/admin/notifications", title: "Notifications", group: "Business & operations", Icon: Bell },
    ...(canReadCatalog(role) ? [
      { href: "/admin/catalog", title: "Catalog status", group: "Product & pricing", Icon: Boxes },
      { href: "/admin/products", title: "Products", group: "Product & pricing", Icon: Tags },
      { href: "/admin/categories", title: "Categories", group: "Product & pricing", Icon: LayoutGrid },
      { href: "/admin/pricing", title: "Daily Pricing", group: "Product & pricing", Icon: CalendarDays },
      { href: "/admin/pricing/history", title: "Price history", group: "Product & pricing", Icon: History },
    ] : []),
    ...(canManageProcurement(role) ? [
      { href: "/admin/procurement", title: "Procurement", group: "Fulfillment", Icon: ClipboardList },
      { href: "/admin/inventory", title: "Inventory", group: "Fulfillment", Icon: Warehouse },
    ] : []),
    ...(canPackOrders(role) ? [{ href: "/admin/packing", title: "Packing", group: "Fulfillment", Icon: PackageCheck }] : []),
    ...(canManageOrders(role) ? [{ href: "/admin/dispatch", title: "Dispatch", group: "Fulfillment", Icon: Truck }] : []),
  ];
  const groups = ["Business & operations", "Product & pricing", "Fulfillment", "Customer service", "Online store"];
  const unread = notices.filter((notice) => notice.unread);
  const visibleResults = routes.filter((route) => `${route.title} ${route.group}`.toLowerCase().includes(query.trim().toLowerCase()));
  const active = routes.find((route) => route.href === path) ?? routes.find((route) => route.href !== "/admin" && path.startsWith(route.href + "/"));

  return <div className={compact ? "admin-frame is-compact" : "admin-frame"}>
    <a className="admin-skip" href="#admin-main" inert={mobileOpen}>Skip to content</a>
    {mobileOpen && <button type="button" className="admin-scrim" aria-label="Close sidebar" tabIndex={-1} onClick={() => { setMobileOpen(false); mobileToggle.current?.focus(); }} />}
    <aside ref={sidebar} className={mobileOpen ? "admin-sidebar is-open" : "admin-sidebar"} id="admin-sidebar">
      <Link className="admin-brand" href="/admin" aria-label="Taazivo admin overview" onClick={() => setMobileOpen(false)}><SiteLogo /></Link>
      <nav aria-label="Admin workspaces">
        {groups.map((group) => {
          const links = routes.filter((route) => route.group === group);
          if (!links.length) return null;
          return <div className="admin-nav-group" key={group}>
            <h2>{group}</h2>
            {links.map(({ href, title, Icon }) => <Link key={href} href={href} aria-label={title} title={title}
              aria-current={active?.href === href ? "page" : undefined} onClick={() => setMobileOpen(false)}>
              <Icon aria-hidden="true" /><span>{title}</span>
            </Link>)}
          </div>;
        })}
      </nav>
      <Link href="/" className="admin-store-link" aria-label="Open the storefront"><span>Open storefront</span><span aria-hidden="true">↗</span></Link>
    </aside>

    <div className="admin-workspace">
      <header className="admin-toolbar">
        <button ref={mobileToggle} type="button" className="admin-icon-button admin-mobile-toggle" aria-label={mobileOpen ? "Close sidebar" : "Open sidebar"}
          aria-expanded={mobileOpen} aria-controls="admin-sidebar" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <button type="button" className="admin-icon-button admin-desktop-toggle" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCompact(!compact)}>
          {compact ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
        </button>
        <nav aria-label="Breadcrumb" className="admin-breadcrumb" inert={mobileOpen}>
          <Link href="/admin">Admin</Link><span aria-hidden="true">/</span><span aria-current="page">{active?.title ?? "Workspace"}</span>
        </nav>
        <div className="admin-toolbar-actions" inert={mobileOpen}>
          <button type="button" className="admin-search-trigger" aria-label="Search workspaces" onClick={() => { setQuery(""); search.current?.showModal(); }}>
            <Search aria-hidden="true" /><span>Search workspaces…</span>
          </button>
          <Link className="admin-toolbar-store admin-secondary" href="/">View store <span aria-hidden="true">↗</span></Link>
          <details className="admin-dropdown" name="admin-toolbar-panel">
            <summary className="admin-icon-button phase-bell" aria-label={`Notifications, ${unread.length} unread`}>
              <Bell aria-hidden="true" />{unread.length > 0 && <span aria-hidden="true">{unread.length}</span>}
            </summary>
            <div className="admin-dropdown-panel">
              <strong>Notifications</strong>
              {unread.length ? <ul className="phase-bell-list">{unread.slice(0, 5).map((notice) => <li key={notice.key}><Link href={notice.href}>{notice.title}</Link></li>)}</ul> : <p>No unread notifications.</p>}
              <Link href="/admin/notifications">Open notifications</Link>
            </div>
          </details>
          <details className="admin-dropdown" name="admin-toolbar-panel">
            <summary className="admin-profile" aria-label="Account menu">
              <span className="admin-avatar" aria-hidden="true">{email.slice(0, 1).toUpperCase() || "T"}</span>
              <span className="admin-profile-role">{adminRoles[role]}</span><ChevronDown aria-hidden="true" />
            </summary>
            <div className="admin-dropdown-panel">
              <strong>{adminRoles[role]}</strong><p className="admin-profile-email">{email}</p><AdminSignOut />
            </div>
          </details>
        </div>
      </header>
      <main id="admin-main" className="admin-main" tabIndex={-1} inert={mobileOpen}>{children}</main>
    </div>

    <dialog className="admin-search-dialog" ref={search} aria-labelledby="admin-search-title">
      <div className="admin-search-head">
        <h2 id="admin-search-title">Search workspaces</h2>
        <button type="button" className="admin-icon-button" aria-label="Close search" onClick={() => search.current?.close()}><X aria-hidden="true" /></button>
      </div>
      <label>Workspace name<input autoFocus name="workspace" type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {visibleResults.length ? <ul>{visibleResults.map(({ href, title, group, Icon }) => <li key={href}>
        <Link onClick={() => search.current?.close()} href={href}><Icon aria-hidden="true" /><span>{title}<small>{group}</small></span></Link>
      </li>)}</ul> : <p role="status">No workspaces match your search.</p>}
    </dialog>
  </div>;
}

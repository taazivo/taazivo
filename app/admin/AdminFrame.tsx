"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavigationLink as Link } from "@/components/NavigationLink";
import { usePathname } from "next/navigation";
import { Bell, UserRound, Wallet, BookOpen, ChartNoAxesCombined, CircleDollarSign, Headset, Star, Boxes, CalendarDays, ChevronDown, FilePenLine, Images, LayoutDashboard, LayoutGrid, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings2, Tags, History, MapPin, Truck, ShoppingBasket, Map, PackageCheck, ClipboardList, UsersRound, Warehouse, X } from "lucide-react";
import { SiteLogo } from "@/components/SiteLogo";
import { adminRoles, canEditWebsite, canManageSettings, canManageOrders, canManageProcurement, canPackOrders, canReadCatalog, canManageFinance, canManageSupport, canModerateReviews, type AdminRole } from "@/lib/adminPermissions";
import type { Notice } from "@/lib/phase6";
import { AdminSignOut } from "./AdminForms";
import { adminWorkspace } from "@/lib/adminRedesign";

export function AdminFrame({ children, email, role, notices, modules }: {
  children: ReactNode; modules:string[]; email: string; role: AdminRole; notices: Notice[];
}) {
  const path = usePathname();
  const workspace = adminWorkspace(path);
  const website = workspace === "website";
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
      { href: "/admin/website", title: "CMS overview", group: "Online store", Icon: LayoutDashboard },
      { href: "/admin/website#cms-pages", title: "Pages", group: "Online store", Icon: LayoutGrid },
      { href: "/admin/website/home", title: "Visual editor", group: "Online store", Icon: FilePenLine },
      { href: "/admin/website/navigation", title: "Navigation", group: "Online store", Icon: Map },
      { href: "/admin/website/footer", title: "Footer", group: "Online store", Icon: Settings2 },
      { href: "/admin/website/theme", title: "Theme & SEO", group: "Online store", Icon: Settings2 },
      { href: "/admin/website/publishing", title: "Publishing", group: "Online store", Icon: History },
      { href: "/admin/blog", title: "Blog", group: "Online store", Icon: BookOpen },
      { href: "/admin/website/media", title: "Media library", group: "Online store", Icon: Images },
    ] : []),
    { href: "/admin", title: "Overview", group: "Workspace", Icon: LayoutGrid },
    ...(canManageOrders(role,modules) ? [
      { href: "/admin/fulfillment", title: "Daily operations", group: "Workspace", Icon: CalendarDays },
      { href: "/admin/orders", title: "Orders", group: "Workspace", Icon: ShoppingBasket },
      { href: "/admin/customers", title: "Customers", group: "Workspace", Icon: UserRound },
      { href: "/admin/abandoned-checkouts", title: "Abandoned checkouts", group: "More", Icon: ShoppingBasket },
      { href: "/admin/area-orders", title: "Area-wise orders", group: "More", Icon: Map },
      { href: "/admin/delivery-zones", title: "Delivery areas", group: "Fulfillment", Icon: MapPin },
      { href: "/admin/delivery-batches", title: "Delivery batches", group: "Fulfillment", Icon: Truck },
    ] : []),
    ...(canReadCatalog(role,modules) ? [
      { href: "/admin/products", title: "Products", group: "Catalog", Icon: ShoppingBasket },
      { href: "/admin/categories", title: "Categories", group: "Catalog", Icon: LayoutGrid },
      { href: "/admin/pricing", title: "Daily pricing", group: "Catalog", Icon: ChartNoAxesCombined },
      { href: "/admin/catalog", title: "Catalog status", group: "More", Icon: Boxes },
      { href: "/admin/pricing/history", title: "Price history", group: "More", Icon: History },
    ] : []),
    ...(canManageProcurement(role,modules) ? [
      { href: "/admin/procurement", title: "Procurement", group: "Fulfillment", Icon: ClipboardList },
      { href: "/admin/inventory", title: "Inventory", group: "Fulfillment", Icon: Warehouse },
    ] : []),
    ...(canPackOrders(role,modules) ? [{ href: "/admin/packing", title: "Packing", group: "Fulfillment", Icon: PackageCheck }] : []),
    ...(canManageOrders(role,modules) ? [{ href: "/admin/dispatch", title: "Dispatch", group: "Fulfillment", Icon: Truck }] : []),
    ...(canManageFinance(role) ? [{ href: "/admin/payments", title: "Payments", group: "Business", Icon: Wallet }] : []),
    ...(canManageOrders(role,modules) ? [{ href: "/admin/reports", title: "Reports", group: "Business", Icon: ChartNoAxesCombined }] : []),
    ...(canManageSupport(role,modules) ? [{ href: "/admin/support", title: "Customer support", group: "Business", Icon: Headset }] : []),
    ...(canModerateReviews(role,modules) ? [{ href: "/admin/reviews", title: "Reviews", group: "Business", Icon: Star }] : []),
    ...(canManageSettings(role) ? [
      { href: "/admin/area-demand", title: "Area demand", group: "More", Icon: MapPin },
      { href: "/admin/team", title: "Team", group: "Business", Icon: UserRound },
      { href: "/admin/settings", title: "Settings", group: "Business", Icon: Settings2 },
    ] : []),
    ...(role==="delivery_agent"?[{href:"/delivery",title:"Assigned stops",group:"Fulfillment",Icon:Truck}]:[]),
    { href: "/admin/team/tasks", title: "Team tasks", group: canManageSettings(role) ? "More" : "Business", Icon: ClipboardList },
    { href: "/admin/notifications", title: "Notifications", group: "More", Icon: Bell },
  ];
  const groups = website ? ["Online store"] : ["Workspace", "Catalog", "Fulfillment", "Business"];
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !mobileOpen) {
        event.preventDefault();
        setQuery("");
        if (!search.current?.open) search.current?.showModal();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [mobileOpen]);
  const unread = notices.filter((notice) => notice.unread);
  const visibleResults = routes.filter((route) => `${route.title} ${route.group}`.toLowerCase().includes(query.trim().toLowerCase()));
  const active = routes.find((route) => route.href === path) ?? (
    path.startsWith("/admin/website/") ? routes.find((route) => route.href === "/admin/website/home")
      : routes.find((route) => route.href !== "/admin" && path.startsWith(route.href + "/")));

  const section = ({"/admin/area-demand":"/admin/delivery-zones","/admin/area-orders":"/admin/delivery-batches",
    "/admin/pricing/history":"/admin/pricing","/admin/abandoned-checkouts":"/admin/orders",
    "/admin/team/tasks":canManageSettings(role) ? "/admin/team" : path} as Record<string,string>)[path] ?? active?.href;
  return <div data-operations={website ? undefined : "v2"} className={compact ? "admin-frame is-compact" : "admin-frame"}>
    <a className="admin-skip" href="#admin-main" inert={mobileOpen}>Skip to content</a>
    {mobileOpen && <button type="button" className="admin-scrim" aria-label="Close sidebar" tabIndex={-1} onClick={() => { setMobileOpen(false); mobileToggle.current?.focus(); }} />}
    <aside ref={sidebar} className={mobileOpen ? "admin-sidebar is-open" : "admin-sidebar"} id="admin-sidebar">
      <Link className="admin-brand" href={website ? "/admin/website" : "/admin"} aria-label="Taazivo admin overview" onClick={() => setMobileOpen(false)}><SiteLogo /></Link>
      {website && <p className="admin-workspace-label">Website CMS</p>}
      <nav aria-label={website ? "Website CMS navigation" : "Business management navigation"}>
        {groups.map((group) => {
          const links = routes.filter((route) => route.group === group);
          if (!links.length) return null;
          return <div className="admin-nav-group" key={group}>
            <h2>{group}</h2>
            {links.map(({ href, title, Icon }) => <Link key={href} href={href} aria-label={title} title={title}
              aria-current={section === href ? "page" : undefined} onClick={() => setMobileOpen(false)}>
              <Icon aria-hidden="true" /><span>{title}</span>
            </Link>)}
          </div>;
        })}
      </nav>
      {!website && <details className="ops-launch"><summary>Launch workspace</summary>
        {routes.filter(r => r.group === "More").map(r => <Link key={r.href} href={r.href} onClick={() => setMobileOpen(false)}>{r.title}</Link>)}
        {canEditWebsite(role) && <Link href="/admin/website" onClick={() => setMobileOpen(false)}>Website CMS</Link>}
      </details>}
      {website && canEditWebsite(role) && <Link href={website ? "/admin" : "/admin/website"} onClick={() => setMobileOpen(false)}
        className="admin-store-link admin-workspace-switch" aria-label={website ? "Back to business" : "Switch to Website CMS"}>
        <FilePenLine aria-hidden="true" /><span>{website ? "Back to business" : "Website CMS"}</span><span aria-hidden="true">↗</span>
      </Link>}
    </aside>

    <div className="admin-workspace">
      <header className="admin-toolbar">
        <button ref={mobileToggle} type="button" className="admin-icon-button admin-mobile-toggle" aria-label={mobileOpen ? "Close sidebar" : "Open sidebar"}
          aria-expanded={mobileOpen} aria-controls="admin-sidebar" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <button type="button" className="admin-icon-button admin-desktop-toggle" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCompact(!compact)}>
          {compact ? <PanelLeftOpen aria-hidden="true" /> : website ? <PanelLeftClose aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}
        </button>
        <nav aria-label="Breadcrumb" className="admin-breadcrumb" inert={mobileOpen}>
          <Link href={website ? "/admin/website" : "/admin"}>{website ? "Website CMS" : "Business"}</Link><span aria-hidden="true">/</span><span aria-current="page">{active?.title ?? "Workspace"}</span>
        </nav>
        <div className="admin-toolbar-actions" inert={mobileOpen}>
          <button type="button" className="admin-search-trigger" aria-label="Search workspaces" onClick={() => { setQuery(""); search.current?.showModal(); }}>
            <Search aria-hidden="true" /><span>Search workspaces…</span><kbd aria-hidden="true">Ctrl K</kbd>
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
              <strong>{adminRoles[role]}</strong><p className="admin-profile-email">{email}</p>{!website && <Link href="/">View store</Link>}<AdminSignOut />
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
      <form action="/admin/search" className="catalog-admin-toolbar">
        <label>Search<input autoFocus name="q" type="search" minLength={2} maxLength={80} autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button className="admin-primary" disabled={query.trim().length < 2}>Search records</button>
      </form>
      {visibleResults.length ? <ul>{visibleResults.map(({ href, title, group, Icon }) => <li key={href}>
        <Link onClick={() => search.current?.close()} href={href}><Icon aria-hidden="true" /><span>{title}<small>{group}</small></span></Link>
      </li>)}</ul> : <p role="status">No workspaces match your search.</p>}
    </dialog>
  </div>;
}

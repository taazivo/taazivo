import Link from "next/link";
import { requireAdmin } from "@/lib/adminData";
import { canEditWebsite, canManageOrders, canManageSupport, canReadCatalog } from "@/lib/adminPermissions";

export const metadata = { title: "Search admin" };

export default async function AdminSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { auth, role, modules } = await requireAdmin();
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const searchable = term.length >= 2;
  const pattern = `%${term.replace(/[\\%_*]/g, "\\$&")}%`;
  const [products, orders, customers, articles, tickets] = searchable ? await Promise.all([
    canReadCatalog(role,modules) ? auth.from("products").select("id,name").eq("is_demo", false).ilike("name", pattern).order("name").limit(12) : null,
    canManageOrders(role,modules) ? auth.from("taazivo_orders").select("id,order_number").ilike("order_number", pattern).order("created_at", { ascending: false }).limit(12) : null,
    canManageOrders(role,modules) ? auth.from("taazivo_orders").select("customer_id,address_snapshot").ilike("address_snapshot->>full_name", pattern)
      .not("customer_id", "is", null).order("created_at", { ascending: false }).limit(30) : null,
    canEditWebsite(role) ? auth.from("taazivo_blog_posts").select("slug,title").ilike("title", pattern).order("title").limit(12) : null,
    canManageSupport(role,modules) ? auth.from("taazivo_support_tickets").select("id,name").ilike("name", pattern).order("updated_at", { ascending: false }).limit(12) : null,
  ]) : [null, null, null, null, null];
  const customerNames = new Map(customers?.data?.map(({ customer_id, address_snapshot }) =>
    [customer_id, address_snapshot?.full_name as string]));
  const groups = [
    ["Products", products?.data?.map(({ id, name }) => ({ name, href: `/admin/products/${id}` }))],
    ["Orders", orders?.data?.map(({ id, order_number }) => ({ name: order_number, href: `/admin/orders/${id}` }))],
    ["Customers", [...customerNames].slice(0, 12).map(([id, name]) => ({ name, href: `/admin/customers/${id}` }))],
    ["Blog articles", articles?.data?.map(({ slug, title }) => ({ name: title, href: `/admin/blog/${slug}` }))],
    ["Support tickets", tickets?.data?.map(({ id, name }) => ({ name, href: `/admin/support/${id}` }))],
  ] as const;
  const failed = [products, orders, customers, articles, tickets].some((result) => result?.error);
  return <>
    <div className="admin-page-heading"><div><h1>Search admin</h1><p>Find records in the workspaces you can access.</p></div></div>
    <form action="/admin/search" className="admin-card catalog-admin-toolbar">
      <label>Search records<input type="search" name="q" minLength={2} maxLength={80} required defaultValue={term} /></label>
      <button className="admin-primary">Search</button>
    </form>
    {failed && <p className="admin-error" role="alert">Some search results could not be loaded.</p>}
    {groups.map(([title, items]) => items?.length ? <section className="admin-card admin-data-status" key={title}>
      <h2>{title}</h2><ul className="admin-priorities">{items.map(({ name, href }) => <li key={href}><Link href={href}>{name}</Link></li>)}</ul>
    </section> : null)}
    {searchable && !failed && !groups.some(([, items]) => items?.length) && <p className="admin-data-status">No matching records.</p>}
  </>;
}

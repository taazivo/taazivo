import Link from "next/link";
import { customerAccess, readCustomerOrders } from "@/lib/orderData";
import { ticketCategories, ticketStatuses, type Ticket } from "@/lib/phase6";
import { Phase6Form } from "@/components/Phase6Form";
import { openTicket } from "@/app/phase6Actions";
import "./support.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer support", robots: { index: false } };
export default async function CustomerSupport({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const customer = await customerAccess();
  if (!customer) return <main className="site-shell profile-page"><h1>Customer support</h1><p>Sign in from your account to manage tickets.</p><Link href="/account">Open account</Link></main>;
  const [tickets, orders, filters] = await Promise.all([
    customer.auth.from("taazivo_support_tickets").select("id,category,status,updated_at")
      .eq("owner_id", customer.userId).order("updated_at", { ascending: false }).limit(100).returns<Ticket[]>(),
    readCustomerOrders(customer.auth, customer.userId), searchParams,
  ]);
  return <main className="taazivo-home site-shell profile-page">
    <Link href="/account" className="profile-back">My account</Link><h1>Customer support</h1>
    <div className="support-columns">
      <section className="profile-card"><h2>Open a ticket</h2>
        <Phase6Form action={openTicket} label="Create ticket" className="phase-fields" requestKey showId>
          <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>
          <label>Issue<select name="category" defaultValue={filters.order ? "complaint" : "general"}>
            {Object.entries(ticketCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Order<select name="order" defaultValue={filters.order ?? ""}><option value="">General enquiry</option>
            {(orders.data ?? []).map((order) => <option key={order.id} value={order.id}>{order.order_number}</option>)}</select></label>
          <label>Message<textarea name="message" rows={4} required minLength={5} maxLength={2000} /></label>
        </Phase6Form>
      </section>
      <section className="profile-card"><h2>My tickets</h2>
        {tickets.error ? <p role="alert">Could not load your tickets.</p> : tickets.data.length ? <ul className="support-links">
          {tickets.data.map((ticket) => <li key={ticket.id}><Link href={`/account/support/${ticket.id}`}>{ticketCategories[ticket.category]}</Link><span>{ticketStatuses[ticket.status]}</span></li>)}
        </ul> : <p>There are no support tickets yet.</p>}
      </section>
    </div>
  </main>;
}

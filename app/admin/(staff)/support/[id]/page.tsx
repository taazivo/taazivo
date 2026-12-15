import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageSupport } from "@/lib/adminPermissions";
import { isCmsId } from "@/lib/cmsModel";
import { ticketCategories, ticketStatuses, type Ticket, type TicketMessage } from "@/lib/phase6";
import { orderStatuses, type OrderStatus } from "@/lib/orderModel";
import { Phase6Form } from "@/components/Phase6Form";
import { SupportThread } from "@/components/SupportThread";
import { replyToTicket } from "@/app/phase6Actions";
import { updateTicket } from "../../../phase6Actions";
import "@/app/account/support/support.css";

export const metadata = { title: "Support ticket" };
export default async function StaffTicket({ params }: { params: Promise<{ id: string }> }) {
  const { auth, role, modules } = await requireAdmin();
  const { id } = await params;
  if (!canManageSupport(role,modules) || !isCmsId(id)) notFound();
  const [ticket, history, agents, order] = await Promise.all([
    auth.from("taazivo_support_tickets").select("*").eq("id", id).maybeSingle<Ticket>(),
    auth.from("taazivo_support_messages").select("id,kind,body,created_at").eq("ticket_id", id).order("created_at").returns<TicketMessage[]>(),
    auth.rpc("taazivo_support_staff"),
    auth.rpc("taazivo_support_order", { p_ticket: id }),
  ]);
  if (ticket.error) throw new Error("Could not load the ticket.");
  if (!ticket.data) notFound();
  const data = ticket.data;
  const staff = (agents.data ?? []) as { user_id: string; email: string }[];
  const relatedOrder = order.data as { order_number: string; status: OrderStatus; delivery_date: string; payment_status: string; items: { name: string; pack: string; qty: number }[] | null } | null;
  return <>
    <Link className="cms-back" href="/admin/support">← Customer support</Link>
    <div className="admin-page-heading"><div><h1>{ticketCategories[data.category]}</h1><p>Ticket {id}</p></div></div>
    <div className="support-columns">
      <section className="admin-card"><h2>Conversation</h2>
        {history.error ? <p role="alert">Could not load the conversation.</p> : <SupportThread messages={history.data} />}
        {!data.owner_id && <p>Guest enquiry. Contact the customer using the email or phone below.</p>}
        <Phase6Form action={replyToTicket.bind(null, id)} requestKey label="Save message" className="phase-fields">
          <label>Message<textarea name="message" required minLength={5} maxLength={2000} rows={4} /></label>
          <label className="phase-check"><input type="checkbox" name="internal" defaultChecked={!data.owner_id} />Save as an internal note</label>
        </Phase6Form>
      </section>
      <section className="admin-card"><h2>Ticket details</h2>
        <p>{data.name} · <a href={`mailto:${data.email}`}>{data.email}</a>{data.phone && <> · {data.phone}</>}</p>
        {relatedOrder && <div><h3>{relatedOrder.order_number}</h3><p>{orderStatuses[relatedOrder.status]} · {relatedOrder.delivery_date} · Payment {relatedOrder.payment_status}</p>
          <ul>{relatedOrder.items?.map(({ name, pack, qty }, index) => <li key={index}>{name} · {pack} × {qty}</li>)}</ul></div>}
        <Phase6Form action={updateTicket.bind(null, id)} className="phase-fields" label="Update ticket">
          <label>Status<select name="status" defaultValue={data.status}>{Object.entries(ticketStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Assigned staff<select name="assignee" defaultValue={data.assigned_to ?? ""}><option value="">Unassigned</option>
            {staff.map((agent) => <option key={agent.user_id} value={agent.user_id}>{agent.email}</option>)}
          </select></label>
          <label>Customer-visible resolution<textarea name="resolution" rows={3} maxLength={2000} defaultValue={data.resolution} /></label>
        </Phase6Form>
      </section>
    </div>
  </>;
}

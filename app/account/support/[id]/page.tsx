import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { customerAccess } from "@/lib/orderData";
import { isCmsId } from "@/lib/cmsModel";
import { ticketCategories, ticketStatuses, type Ticket, type TicketMessage } from "@/lib/phase6";
import { Phase6Form } from "@/components/Phase6Form";
import { SupportThread } from "@/components/SupportThread";
import { replyToTicket } from "@/app/phase6Actions";
import "../support.css";

export const metadata = { title: "Support ticket", robots: { index: false } };
export default async function CustomerTicket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isCmsId(id)) notFound();
  const customer = await customerAccess();
  if (!customer) redirect("/account/support");
  const [ticket, thread] = await Promise.all([
    customer.auth.from("taazivo_support_tickets").select("id,category,status,resolution").eq("id", id).eq("owner_id", customer.userId).maybeSingle<Ticket>(),
    customer.auth.from("taazivo_support_messages").select("id,body,kind,created_at").eq("ticket_id", id).neq("kind", "internal").order("created_at").returns<TicketMessage[]>(),
  ]);
  if (ticket.error) throw new Error("Unable to load ticket");
  if (!ticket.data) notFound();
  return <main className="taazivo-home site-shell profile-page">
    <Link href="/account/support" className="profile-back">My tickets</Link>
    <h1>{ticketCategories[ticket.data.category]}</h1>
    <section className="profile-card"><h2>{ticketStatuses[ticket.data.status]}</h2>
      {ticket.data.resolution && <p><strong>Resolution</strong><br />{ticket.data.resolution}</p>}
      {thread.error ? <p role="alert">Could not load this conversation.</p> : <SupportThread messages={thread.data} />}
      {["open", "in_progress"].includes(ticket.data.status) && <Phase6Form className="phase-fields" action={replyToTicket.bind(null, id)} requestKey label="Send reply">
        <label>Reply<textarea name="message" rows={3} required minLength={5} maxLength={2000} /></label>
      </Phase6Form>}
    </section>
  </main>;
}

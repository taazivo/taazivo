import { indiaDateTime } from "@/lib/adminTime";
import type { TicketMessage } from "@/lib/phase6";

export function SupportThread({ messages }: { messages: TicketMessage[] }) {
  return <ol className="support-thread">
    {messages.map((message) => <li key={message.id} className={message.kind === "internal" ? "is-internal" : undefined}>
      <strong>{message.kind === "customer" ? "Customer" : message.kind === "staff" ? "Taazivo support" : "Internal note"}</strong>
      <time dateTime={message.created_at}>{indiaDateTime(message.created_at)} IST</time>
      <p>{message.body}</p>
    </li>)}
  </ol>;
}

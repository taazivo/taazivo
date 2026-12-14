export type ActionState = { error?: string; message?: string; id?: string };

export const ticketCategories = {
  general: "General question", complaint: "Order complaint", missing: "Missing produce",
  damaged: "Damaged produce", quality: "Quality issue", replacement: "Replacement request", refund: "Refund request",
};
export const ticketStatuses = { open: "Open", in_progress: "In progress", resolved: "Resolved", closed: "Closed" };

export type Ticket = {
  id: string; owner_id: string | null; order_id: string | null; name: string; email: string; phone: string; category: keyof typeof ticketCategories;
  status: keyof typeof ticketStatuses; assigned_to: string | null; resolution: string; updated_at: string;
};
export type TicketMessage = { id: string; body: string; kind: "customer" | "staff" | "internal"; created_at: string };
export type Notice = { key: string; title: string; href: string; created_at: string; unread: boolean };
export type Review = {
  id: string; rating: number; body: string; response: string; created_at: string;
  author_name?: string; author_location?: string; author_photo?: string;
};
export type ReviewSummary = { count: number; average: number | null; items: Review[] };
export const asRupees = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
export const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

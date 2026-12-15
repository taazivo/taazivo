import type { DirectoryEntry, DirectoryFilters } from "./customerDirectory";
import type { AddressSnapshot } from "./orderModel";

export type BuyerOrder = {
  customer_id: string | null;
  address_snapshot: Pick<AddressSnapshot, "full_name" | "phone" | "locality" | "pin">;
  payment_status: string;
  status: string;
  total_paise: number;
  created_at: string;
};

// Older installations expose order snapshots to order managers through RLS.
// The first row for each customer is the newest one.
export function addBuyerOrders(buyers: Map<string, DirectoryEntry>, orders: BuyerOrder[]) {
  for (const order of orders) {
    const id = order.customer_id;
    if (!id) continue;
    const address = order.address_snapshot;
    const buyer = buyers.get(id) ?? {
      id, created_at: null, name: address.full_name || "Customer", phone: address.phone || "",
      locality: address.locality || "", pin: address.pin || "", orders: 0, paid: 0,
      delivered: 0, last_order: order.created_at,
    };
    buyer.orders++;
    if (order.payment_status === "collected" && !["new", "cancelled"].includes(order.status)) {
      buyer.paid++;
      if (["delivered", "replacement_requested"].includes(order.status)) {
        buyer.delivered += order.total_paise;
      }
    }
    buyers.set(id, buyer);
  }
}

export function buyerPage(buyers: Map<string, DirectoryEntry>, filters: DirectoryFilters, page: number) {
  const search = String(filters.q ?? "").trim().toLowerCase().slice(0, 100);
  const all = Array.from(buyers.values());
  const rows = all.filter(buyer => {
    if (filters.area && filters.area !== buyer.locality) return false;
    if (filters.group === "none" || (filters.group === "repeat" && buyer.paid < 2)) return false;
    return [buyer.name, buyer.phone, buyer.id, buyer.locality, buyer.pin]
      .some(field => field.toLowerCase().includes(search));
  });
  return {
    source: "orders" as const,
    rows: rows.slice((page - 1) * 25, page * 25),
    count: rows.length, total: null, buyers: all.length,
    repeat: all.filter(buyer => buyer.paid >= 2).length,
    areas: [...new Set(all.map(buyer => buyer.locality).filter(Boolean))].sort(),
    addresses: [], tickets: null,
  };
}

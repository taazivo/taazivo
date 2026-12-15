export const orderStatuses = {
  new: "New Orders", confirmed: "Confirmed", procurement_pending: "Procurement Pending",
  ready_for_packing: "Ready for Packing", packed: "Packed", ready_for_dispatch: "Ready for Dispatch",
  out_for_delivery: "Out for Delivery", delivered: "Delivered", cancelled: "Cancelled",
  replacement_requested: "Replacement Requests",
} as const;
export type OrderStatus = keyof typeof orderStatuses;
export const isOrderStatus = (status: string): status is OrderStatus => Object.hasOwn(orderStatuses, status);
export const orderTransitions: Record<OrderStatus, OrderStatus[]> = {
  new: ["confirmed","cancelled"], confirmed: ["procurement_pending","ready_for_packing","cancelled"],
  procurement_pending: ["ready_for_packing","cancelled"], ready_for_packing: ["packed","cancelled"],
  packed: ["ready_for_dispatch","cancelled"], ready_for_dispatch: ["out_for_delivery","cancelled"],
  out_for_delivery: ["delivered","ready_for_dispatch"], delivered: ["replacement_requested"],
  replacement_requested: ["delivered"], cancelled: [],
};
export type Address = {
  id: string; full_name: string; phone: string; house: string; building: string; street: string; landmark: string;
  locality_id: string | null; locality: string; city: string; state: string; pin: string; kind: "Home" | "Work" | "Other";
  instructions: string; latitude?: number | null; longitude?: number | null; is_default: boolean;
};
export type AddressSnapshot = Omit<Address,"id" | "is_default">;
export type CartRequest = { variant_id: string; quantity: number };
export type OrderItem = CartRequest & {
  product_slug: string; product_name: string; pack_label: string; price_paise: number; pack_size: number; unit: string;
};
export type CheckoutQuote = {
  zone_id: string; zone_name: string; delivery_date: string; slots: string[];
  subtotal_paise: number; delivery_fee_paise: number; total_paise: number; items: OrderItem[];
  address_snapshot: AddressSnapshot;
};
export type DeliveryZone = {
  id: string; name: string; city: string; state: string; is_active: boolean; rules?: DeliveryRule[];
  slots: string[]; holidays: string[]; agent_ids: string[]; capacity: number | null; fee_paise: number; minimum_paise: number; free_above_paise: number | null;
};
export type DeliveryRule = { pin: string; locality: string; id?: string; enabled: boolean; fee_paise?: number|null; minimum_paise?: number|null; free_above_paise?: number|null; capacity?: number|null; slot?: string|null; agent_id?: string|null; zone_id?: string };
export type DeliveryAgent = { id: string; name: string };
export type Operations = { agent_id: string | null; delivery_sequence: number | null; internal_notes: string };
export type Order = {
  id: string; order_number: string; customer_id: string | null; address_snapshot: AddressSnapshot;
  zone_id: string; batch_id: string; delivery_date: string; delivery_slot: string; status: OrderStatus;
  created_at: string; updated_at: string; payment_method: "cod" | "upi"; settled_method: "cod" | "upi" | null; payment_status: "pending" | "collected" | "cancelled";
  subtotal_paise: number; delivery_fee_paise: number; discount_paise: number; total_paise: number;
  items?: OrderItem[]; ops?: Operations | null;
};

export const validPin = (pin: string) => /^[1-9][0-9]{5}$/.test(pin);
export function addressText(address: AddressSnapshot) {
  return [address.house,address.building,address.street,address.landmark,address.locality,address.city,address.state,address.pin].filter(Boolean).join(", ");
}
export function deliveryDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", dateStyle: "full" }).format(new Date(date + "T00:00:00Z"));
}

export function orderCsvRows(orders: Order[],zones: DeliveryZone[],agents: DeliveryAgent[]) {
  const zoneNames=new Map(zones.map(({id,name})=>[id,name]));
  const agentNames=new Map(agents.map(({id,name})=>[id,name]));
  return [
    ["Order","Customer","Mobile","Address","PIN","Zone","Delivery date","Slot","Sequence","Agent","Status","Payment","Total INR","Delivery instructions"],
    ...orders.map((order)=>[order.order_number,order.address_snapshot.full_name,order.address_snapshot.phone,
      addressText(order.address_snapshot),order.address_snapshot.pin,zoneNames.get(order.zone_id),order.delivery_date,
      order.delivery_slot,order.ops?.delivery_sequence,agentNames.get(order.ops?.agent_id??""),
      orderStatuses[order.status],order.payment_status,order.total_paise/100,order.address_snapshot.instructions]),
  ];
}

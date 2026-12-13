import type { AddressSnapshot, OrderStatus } from "./orderModel";
export type InventoryPack = {
  id: string; sku: string; label: string; name: string; category: string;
  stock: number | null; active: boolean; low_stock_threshold: number; preorder_capacity: number | null;
  unit: string; quantity: number; reserved: number; awaiting_stock: number;
  purchased: number; packed: number; sold: number;
};
export type StockMovement = {
  id: number; variant_id: string; order_id: string | null; reason: string; packs: number;
  stock_before: number | null; stock_after: number | null; reference: string; recorded_at: string;
};
export type ProcurementLine = {
  product_id: string; name: string; category: string; wastage_bps: number; base_unit: string; required: number;
  reserved: number; available: number; purchased: number; actual_cost: number; purchase_required: number; shortage: number; estimated_cost: number | null;
};
export type Supplier = {id:string;name:string;phone:string|null;notes:string|null;active:boolean};
export type Receipt = {
  id:string;variant_id:string;supplier_id:string;delivery_date:string;receive_date:string;packs:number;unusable_packs:number;
  usable_base:number;base_unit:string;cost_paise:number;created_at:string;
};
export type PackingLine = {variant_id:string;product_name:string;pack_label:string;quantity:number;packed_quantity:number|null;quality:string;issue:string;approved:boolean};
export type PackingOrder = {
  id:string;order_number:string;delivery_date:string;delivery_slot:string;status:OrderStatus;
  zone_name:string;customer_name:string;locality:string;pin:string;lines:PackingLine[];
};
export type AgentProfile = {id:string;name:string;email:string;available:boolean;zone_ids:string[]};
export type DeliveryStop = {
  id:string;order_number:string;delivery_date:string;delivery_slot:string;status:OrderStatus;
  payment_status:"pending"|"collected"|"cancelled";total_paise:number;zone_name:string;agent_id:string|null;
  delivery_sequence:number|null;address_snapshot:AddressSnapshot;last_event:string|null;
};
export const deliveryEvents = {
  ready_for_dispatch:"Release for dispatch",out_for_delivery:"Start delivery",delivered:"Delivered",
  failed:"Delivery failed",customer_unavailable:"Customer unavailable",rescheduled:"Reschedule",
  cod_collected:"Record COD",
} as const;
export type DeliveryEvent = keyof typeof deliveryEvents;
export const stockReasons: Record<string,string> = {
  balance_change:"Stock balance changed",order_reserved:"Order reservation",packed:"Packed",sold:"Sold",
  count:"Stock count",addition:"Manual addition",damage:"Damaged",waste:"Wastage",purchase_received:"Purchase received",
  receipt_waste:"Unusable on receipt",packing_shortage:"Packing shortage",packed_from_stock:"Used for packing",
  allocate_to_orders:"Allocated to orders",cancelled_pack_reconciled:"Cancellation reconciliation",untracked:"Tracking disabled",
};
export const baseQuantity = (quantity:number,unit:string) =>
  unit==="g" && quantity>=1000 ? `${(quantity/1000).toLocaleString("en-IN",{maximumFractionDigits:3})} kg` : `${quantity.toLocaleString("en-IN")} ${unit}`;

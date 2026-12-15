import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { findAdminAccess, requireAdmin } from "./adminData";
import { canManageOrders } from "./adminPermissions";
import { storefrontAuth } from "./storefrontAuth";
import { isCmsId } from "./cmsModel";
import { isOrderStatus, type Address, type DeliveryAgent, type DeliveryZone, type Order } from "./orderModel";

type OrderAuth = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;

export const customerAccess = cache(async () => {
  const auth = await storefrontAuth({ writable: false });
  if (!auth) return null;
  const { data, error } = await auth.auth.getUser();
  return !error && data.user?.email_confirmed_at ? { auth, userId: data.user.id, user: data.user } : null;
});

export async function requireOrders() {
  const admin = await requireAdmin();
  if (!canManageOrders(admin.role,admin.modules)) notFound();
  return admin;
}

export async function orderActionAccess() {
  const admin = await findAdminAccess(await storefrontAuth());
  return admin.state === "staff" && canManageOrders(admin.role,admin.modules) ? admin.auth : null;
}

export function readAddresses(auth: OrderAuth, customerId: string) {
  return auth.from("taazivo_addresses").select("*").eq("customer_id",customerId)
    .order("is_default",{ ascending:false }).order("updated_at",{ ascending:false }).returns<Address[]>();
}

const orderColumns = "id,order_number,customer_id,address_snapshot,zone_id,batch_id,delivery_date,delivery_slot,created_at,updated_at,status,payment_method,settled_method,payment_status,subtotal_paise,delivery_fee_paise,discount_paise,total_paise";
export function readCustomerOrders(auth: OrderAuth, customerId: string, id?: string, limit = 100) {
  const query = auth.from("taazivo_orders").select(`${orderColumns},items:taazivo_order_items(variant_id,product_slug,product_name,pack_label,pack_size,unit,quantity,price_paise)`).eq("customer_id",customerId);
  return id ? query.eq("id",id).limit(1).returns<Order[]>() :
    query.order("created_at",{ascending:false}).limit(limit).returns<Order[]>();
}

export function readZones(auth: OrderAuth, details=false, id?: string) {
  let query=auth.from("taazivo_delivery_zones").select(details ? "*,rules:taazivo_delivery_rules(*)" : "*");
  if(details)query=query.is("archived_at",null);
  if(id)query=query.eq("id",id);
  return query.order("name").returns<DeliveryZone[]>();
}

export async function readAgents(auth: OrderAuth) {
  const result = await auth.rpc("taazivo_delivery_agents");
  return { error:result.error, data:(result.data ?? []) as unknown as DeliveryAgent[] };
}

export type OrderFilters = Record<string, string | undefined>;
const isoDay = (value?: string) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0,10)===value ? value : undefined;
export { isoDay };

export async function listStaffOrders(auth: OrderAuth, filters: OrderFilters, options: { size?: number; page?: number; confirmedOnly?: boolean } = {}) {
  const size = options.size ?? 35;
  const page = options.page ?? 1;
  let query = auth.from("taazivo_orders").select(`${orderColumns},ops:taazivo_order_ops${isCmsId(filters.agent) ? "!inner" : ""}(agent_id,delivery_sequence)`, { count:"exact" }).is("archived_at",null);
  if (isCmsId(filters.zone)) query = query.eq("zone_id",filters.zone);
  if (isCmsId(filters.batch)) query = query.eq("batch_id",filters.batch);
  if (isCmsId(filters.agent)) query = query.eq("ops.agent_id",filters.agent);
  if (filters.status && isOrderStatus(filters.status)) query = query.eq("status",filters.status);
  if (options.confirmedOnly) query = query.not("status","in","(new,cancelled)");
  if (filters.payment && ["pending","collected","cancelled"].includes(filters.payment)) query = query.eq("payment_status",filters.payment);
  if (filters.pin && /^\d{6}$/.test(filters.pin)) query = query.eq("address_snapshot->>pin",filters.pin);
  if (typeof filters.locality==="string" && filters.locality.trim()) query = query.ilike("address_snapshot->>locality", `%${searchValue(filters.locality)}%`);
  const orderDay=isoDay(filters.date);
  if (orderDay) {
    const start = Date.parse(orderDay+"T00:00:00+05:30");
    query = query.gte("created_at",new Date(start).toISOString()).lt("created_at",new Date(start+86_400_000).toISOString());
  }
  const deliveryDay=isoDay(filters.delivery);
  if (deliveryDay) query=query.eq("delivery_date",deliveryDay);
  if (typeof filters.q==="string" && filters.q.trim()) query=query.ilike("search_text",`%${searchValue(filters.q)}%`);
  return query.order("created_at",{ascending:false}).order("id").range((page-1)*size,page*size-1).returns<Order[]>();
}
const searchValue = (text: string) => text.trim().slice(0,100).replace(/[%_*\\]/g,"");

export function readStaffOrder(auth: OrderAuth, id: string) {
  return auth.from("taazivo_orders").select(`${orderColumns},ops:taazivo_order_ops(agent_id,delivery_sequence,internal_notes),items:taazivo_order_items(variant_id,product_slug,product_name,pack_label,pack_size,unit,quantity,price_paise)`)
    .eq("id",id).maybeSingle<Order>();
}

import "server-only";
import { notFound } from "next/navigation";
import { findAdminAccess, requireAdmin } from "./adminData";
import { canManageOrders, canManageProcurement, canPackOrders, canRunDeliveries, type AdminRole } from "./adminPermissions";
import { storefrontAuth } from "./storefrontAuth";
import type { AgentProfile, DeliveryStop, InventoryPack, PackingOrder, ProcurementLine, Receipt, StockMovement, Supplier } from "./fulfillmentModel";

type Auth = NonNullable<Awaited<ReturnType<typeof storefrontAuth>>>;
type Scope = "procurement" | "packing" | "dispatch" | "delivery";
const permissions: Record<Scope,(role:AdminRole,modules:string[])=>boolean> = {
  procurement:canManageProcurement, packing:canPackOrders, dispatch:canManageOrders, delivery:canRunDeliveries,
};

export async function requireFulfillment(scope:Scope) {
  const viewer=await requireAdmin();
  if(!permissions[scope](viewer.role,viewer.modules))notFound();
  return viewer;
}
export async function fulfillmentActionAccess(scope:Scope) {
  const viewer=await findAdminAccess(await storefrontAuth());
  return viewer.state==="staff"&&permissions[scope](viewer.role,viewer.modules)?viewer:null;
}

export async function readInventory(auth:Auth) {
  const result=await auth.rpc("taazivo_stock_snapshot");
  return {error:result.error,data:(result.data??[]) as InventoryPack[]};
}
export function readMovements(auth:Auth,variant:string|undefined,page:number) {
  let query=auth.from("taazivo_inventory_movements").select("*",{count:"exact"});
  if(variant)query=query.eq("variant_id",variant);
  return query.order("recorded_at",{ascending:false}).order("id",{ascending:false})
    .range((page-1)*50,page*50-1).returns<StockMovement[]>();
}
export async function readProcurement(auth:Auth,day:string,zone?:string) {
  const result=await auth.rpc("taazivo_procurement",{p_day:day,p_zone:zone??null});
  return {error:result.error,data:(result.data??[]) as ProcurementLine[]};
}
export function readSuppliers(auth:Auth) {
  return auth.from("taazivo_suppliers").select("*").order("name").returns<Supplier[]>();
}
export function readReceipts(auth:Auth,day:string) {
  return auth.from("taazivo_purchase_receipts").select("id,variant_id,supplier_id,delivery_date,receive_date,packs,unusable_packs,usable_base,base_unit,cost_paise,created_at")
    .eq("delivery_date",day).order("created_at",{ascending:false}).returns<Receipt[]>();
}
export async function readPacking(auth:Auth,day:string,order?:string) {
  const result=await auth.rpc("taazivo_packing_workspace",{p_day:day,p_order:order??null});
  return {error:result.error,data:(result.data??[]) as PackingOrder[]};
}
export async function readRoster(auth:Auth) {
  const result=await auth.rpc("taazivo_agent_roster");
  return {error:result.error,data:(result.data??[]) as AgentProfile[]};
}
export async function readDeliveryWorkspace(auth:Auth,day:string) {
  const result=await auth.rpc("taazivo_delivery_workspace",{p_day:day});
  return {error:result.error,data:(result.data??[]) as DeliveryStop[]};
}

export async function readProcurementZones(auth:Auth) {
  const result=await auth.rpc("taazivo_procurement_zones");
  return {error:result.error,data:(result.data??[]) as unknown as {id:string;name:string}[]};
}

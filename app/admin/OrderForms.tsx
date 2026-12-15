"use client";

import { ZoneAreas } from "./ZoneAreas";
import { useActionState } from "react";
import { dispatchSelection,assignArea,manageBatches,saveDeliveryZone,updateOrders } from "./orderActions";
import { orderCsvRows,orderStatuses,orderTransitions,type DeliveryAgent,type DeliveryZone,type Order } from "@/lib/orderModel";
import { downloadCatalogCsv } from "@/lib/catalogCsv";

type State={error?:string;success?:string};
function Notice({state}:{state:State}) {
  return <>{state.error&&<p className="admin-error" role="alert">{state.error}</p>}
    {state.success&&<p className="admin-success" role="status">{state.success}</p>}</>;
}

export function ZoneForm({zone,agents,initialPin}:{initialPin?:string;zone?:DeliveryZone;agents:DeliveryAgent[]}) {
  const [state,action,pending]=useActionState(saveDeliveryZone,{});
  return <form className="ops-split ops-zone" action={action} onReset={e=>e.preventDefault()}>
    <input name="id" type="hidden" value={zone?.id??""}/>
    <section className="admin-card catalog-admin-fields"><h2 className="catalog-admin-wide">1. Select available postal areas</h2><ZoneAreas zone={zone} agents={agents} initialPin={initialPin}/></section>
    <section className="admin-card catalog-admin-form"><h2>2. Delivery settings</h2>
      <label>Zone name<input required name="name" maxLength={100} defaultValue={zone?.name??""}/></label>

      <label>Delivery fee (₹)<input required name="fee" inputMode="decimal" defaultValue={(zone?.fee_paise??0)/100}/></label>
      <label>Minimum subtotal (₹)<input required name="minimum" inputMode="decimal" defaultValue={(zone?.minimum_paise??0)/100}/></label>
      <label>Free delivery above (₹)<input name="free_above" inputMode="decimal" defaultValue={zone?.free_above_paise==null?"":zone.free_above_paise/100}/></label>
      <label>Daily order capacity<input name="capacity" type="number" min={1} max={10000} defaultValue={zone?.capacity??""} placeholder="No limit"/></label>
      <label>Default delivery agent<select name="agents" defaultValue={zone?.agent_ids[0]??""}><option value="">Unassigned</option>
        {agents.map(({id,name})=><option key={id} value={id}>{name}</option>)}
      </select></label>
      {zone&&zone.agent_ids.length>1&&<details><summary>Additional assigned agents</summary>
        {zone.agent_ids.slice(1).map(id=><label key={id} className="phase-check"><input name="agents" type="checkbox" value={id} defaultChecked/>{agents.find(a=>a.id===id)?.name??id}</label>)}
      </details>}
      <label className="catalog-admin-check"><input type="checkbox" name="is_active" defaultChecked={zone?.is_active}/>Active zone</label>
      <label>Delivery slots, one per line<textarea name="slots" required rows={3} maxLength={1000} defaultValue={zone?.slots.join("\n")??"Standard delivery"}/></label>
      <label>Delivery holidays, one date per line<textarea name="holidays" rows={3} maxLength={3000} placeholder="YYYY-MM-DD" defaultValue={zone?.holidays.join("\n")??""}/></label>
    <Notice state={state}/><button className="admin-primary" disabled={pending}>{pending?"Saving…":"Save selected areas"}</button></section>
  </form>;
}

export function OrderUpdate({order,zones,agents}:{order:Order;zones:DeliveryZone[];agents:DeliveryAgent[]}) {
  const [state,action,pending]=useActionState(updateOrders,{});
  return <form className="admin-card catalog-admin-form" action={action}>
    <h2>Order operations</h2>
    <input type="hidden" name="orders" value={order.id}/>
    <div className="catalog-admin-fields">
      <label>Status<select name="status" defaultValue=""><option value="">Keep {orderStatuses[order.status]}</option>
        {orderTransitions[order.status].filter((status) => status !== "confirmed" || order.payment_method !== "upi" || order.payment_status === "collected").map((status)=><option value={status} key={status}>{orderStatuses[status]}</option>)}</select></label>
      {!order.address_snapshot.locality_id && <label>Zone correction<select name="zone_id" defaultValue=""><option value="">Keep assigned zone</option>
        {zones.filter((zone)=>zone.is_active && zone.id!==order.zone_id).map(({id,name})=><option value={id} key={id}>{name}</option>)}
      </select></label>}
      <label>Delivery agent<select name="agent_id" defaultValue={order.ops?.agent_id??"unassigned"}><option value="unassigned">Unassigned</option>
        {agents.map(({id,name})=><option value={id} key={id}>{name}</option>)}</select></label>
      <label>Delivery sequence<input type="number" name="sequence" defaultValue={order.ops?.delivery_sequence??""} min={1}/></label>
      <label className="catalog-admin-wide">Internal notes<textarea name="notes" defaultValue={order.ops?.internal_notes??""} maxLength={2000} rows={3}/></label>
    </div>
    <Notice state={state}/><button className="admin-primary" disabled={pending}>{pending?"Saving…":"Update order"}</button>
  </form>;
}

export function OrderBulkForm({
  children,
  agents,
  footerRight,
}: {
  children: React.ReactNode;
  agents: DeliveryAgent[];
  footerRight?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState(updateOrders, {});
  return (
    <form className="admin-card admin-table-panel" action={action}>
      {children}
      <div className="order-table-footer">
        <div className="order-bulk-controls">
          <label>
            Bulk action
            <select name="status">
              <option value="">Keep current status</option>
              {Object.entries(orderStatuses)
                .filter(([id]) => id !== "new")
                .map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Assign agent
            <select name="agent_id">
              <option value="">Keep assignment</option>
              <option value="unassigned">Unassign</option>
              {agents.map(({ id, name }) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button className="admin-primary" disabled={pending}>
            {pending ? "Applying…" : "Apply"}
          </button>
        </div>
        {footerRight}
      </div>
      <Notice state={state} />
    </form>
  );
}

export function AreaAssignment({zone,day,agents}:{zone:string;day:string;agents:DeliveryAgent[]}) {
  const [state,action,pending]=useActionState(assignArea,{});
  return <form className="catalog-admin-toolbar" action={action}>
    <input type="hidden" name="zone" value={zone}/><input type="hidden" name="day" value={day}/>
    <label>Assign zone for {day}<select name="agent" required defaultValue=""><option value="" disabled>Select an agent</option>
      {agents.map(({id,name})=><option value={id} key={id}>{name}</option>)}
    </select></label>
    <button className="admin-secondary" disabled={pending || !agents.length}>Assign area</button><Notice state={state}/>
  </form>;
}

export function BatchActions({zones,today}:{zones:DeliveryZone[];today:string}) {
  const [state,action,pending]=useActionState(manageBatches,{});
  const [closeState,close,closing]=useActionState(manageBatches,{});
  return <div className="admin-card catalog-admin-form">
    <form className="catalog-admin-toolbar" action={action}>
      <label>Active zone<select name="zone" required defaultValue=""><option value="" disabled>Select a zone</option>
        {zones.filter(({is_active})=>is_active).map(({id,name})=><option value={id} key={id}>{name}</option>)}
      </select></label>
      <label>Delivery date<input name="day" type="date" min={today} required/></label>
      <button className="admin-primary" disabled={pending}>Open delivery batch</button>
    </form><Notice state={state}/>
    <form action={close}><button className="admin-secondary" disabled={closing}>Process batches past cutoff</button></form><Notice state={closeState}/>
  </div>;
}

export function PrintSheet({label="Print"}:{label?:string}) {
  return <button className="admin-secondary order-no-print" type="button" onClick={()=>window.print()}>{label}</button>;
}

export function ExportOrders({orders,zones,agents,label="Export displayed orders"}:{orders:Order[];zones:DeliveryZone[];agents:DeliveryAgent[];label?:string}) {
  return <button className="admin-secondary order-no-print" type="button" disabled={!orders.length}
    onClick={()=>downloadCatalogCsv("taazivo-orders.csv",orderCsvRows(orders,zones,agents))}>{label}</button>;
}

export function DispatchSelection({day,agents}:{day:string;agents:DeliveryAgent[]}) {
  const [state,action,pending]=useActionState(dispatchSelection,{});
  return <form id="dispatch-selection" className="catalog-admin-toolbar" action={action}>
    <input type="hidden" name="day" value={day}/>
    <label>Assign selected orders
      <select name="agent_id" defaultValue="">
        <option value="">Keep current agents</option>
        {agents.map(({id,name})=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <label><input type="checkbox" name="release" value="yes"/> Release for dispatch</label>
    <button className="admin-primary" disabled={pending}>{pending?"Applying…":"Apply to selection"}</button>
    <Notice state={state}/>
  </form>;
}

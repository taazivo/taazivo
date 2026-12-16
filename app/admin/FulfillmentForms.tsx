"use client";

import { useConfirmedSubmit } from "@/app/admin/AdminConfirm";

import { useActionState, useEffect, useState } from "react";
import { adjustStock, approveShortage, receivePurchase, saveAgent, savePacking, saveSupplier, saveWastage } from "./fulfillmentActions";
import { baseQuantity, type AgentProfile, type InventoryPack, type PackingOrder, type PackingLine, type ProcurementLine, type Supplier } from "@/lib/fulfillmentModel";
import { money } from "@/lib/storefrontCatalog";

type State={error?:string;success?:string};
export function FulfillmentNotice({state}:{state:State}) {
  return <>{state.error&&<p className="admin-error" role="alert">{state.error}</p>}
    {state.success&&<p className="admin-success" role="status">{state.success}</p>}</>;
}

export function StockForm({pack}:{pack:InventoryPack}) {
  const [state,action,pending]=useActionState(adjustStock,{});
  const [mode,setMode]=useState("settings");
  return <form className="admin-card catalog-admin-form" action={action}>
    <input type="hidden" name="variant" value={pack.id}/>
    <h2>Stock and availability</h2>
    <div className="catalog-admin-fields">
      <label>Adjustment<select name="mode" value={mode} onChange={(event)=>setMode(event.target.value)}>
        <option value="settings">Settings only</option><option value="count">Set available pack count</option>
        <option value="addition">Add packs</option><option value="damage">Record damaged packs</option>
        <option value="waste">Record wastage</option><option value="untracked">Stop tracking physical stock</option>
      </select></label>
      {mode!=="settings"&&mode!=="untracked"&&<label>Packs<input name="packs" type="number" min={mode==="count"?0:1} max={100000} required/></label>}
      <label>Low-stock alert at<input name="threshold" type="number" min={0} max={100000} defaultValue={pack.low_stock_threshold} required/></label>
      <label>Preorder cap per delivery day<input name="preorder" type="number" min={0} max={100000} defaultValue={pack.preorder_capacity??""} placeholder="No cap"/>
        <small>Applies when physical stock is untracked. Enter 0 to disable preorders.</small></label>
      <label className="catalog-admin-wide">Adjustment note<textarea name="note" maxLength={500} rows={2}/></label>
    </div><FulfillmentNotice state={state}/><button className="admin-primary" disabled={pending}>{pending?"Saving…":"Save stock settings"}</button>
  </form>;
}

export function SupplierForm({supplier}:{supplier?:Supplier}) {
  const [state,action,pending]=useActionState(saveSupplier,{});
  return <form className="catalog-admin-form" action={action}>
    <input type="hidden" name="supplier" value={supplier?.id??""}/>
    <div className="catalog-admin-fields">
      <label>Supplier name<input name="name" maxLength={120} required defaultValue={supplier?.name??""}/></label>
      <label>Contact number<input name="phone" type="tel" maxLength={25} defaultValue={supplier?.phone??""}/></label>
      <label className="catalog-admin-check"><input name="active" type="checkbox" defaultChecked={supplier?.active??true}/>Active supplier</label>
      <label className="catalog-admin-wide">Notes<textarea name="notes" maxLength={600} rows={2} defaultValue={supplier?.notes??""}/></label>
    </div><FulfillmentNotice state={state}/><button className="admin-primary" disabled={pending}>Save supplier</button>
  </form>;
}

export function WastageForm({line}:{line:ProcurementLine}) {
  const [state,action,pending]=useActionState(saveWastage,{});
  return <form className="catalog-admin-toolbar" action={action}>
    <input type="hidden" name="product" value={line.product_id}/>
    <label>Wastage allowance (%)<input name="wastage" type="number" min={0} max={100} step="0.01" defaultValue={line.wastage_bps/100} required/></label>
    <button className="admin-secondary" disabled={pending}>Save allowance</button><FulfillmentNotice state={state}/>
  </form>;
}

export function ReceiptForm({day,initialRequest,packs,suppliers}:{day:string;initialRequest:string;packs:InventoryPack[];suppliers:Supplier[]}) {
  const [state,action,pending]=useActionState(receivePurchase,{});
  const [request,setRequest]=useState(initialRequest);
  useEffect(()=>{if(state.success)setRequest(crypto.randomUUID());},[state]);
  return <form className="admin-card admin-data-status catalog-admin-form order-no-print" action={action}>
    <h2>Record a purchase receipt</h2>
    <p>Enter counts in the selected selling pack. Only usable packs enter available stock or existing reservations.</p>
    <input name="request" type="hidden" value={request}/>
    <div className="catalog-admin-fields">
      <label>Supplier<select name="supplier" required defaultValue=""><option value="" disabled>Select supplier</option>
        {suppliers.filter(({active})=>active).map(({id,name})=><option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Selling pack<select name="variant" required defaultValue=""><option value="" disabled>Select pack</option>
        {packs.map(({id,name,label,sku})=><option key={id} value={id}>{name} · {label} · {sku}</option>)}
      </select></label>
      <label>For delivery date<input name="day" type="date" defaultValue={day} required/></label>
      <label>Packs received<input name="packs" type="number" min={1} max={100000} required/></label>
      <label>Unusable packs<input name="unusable" type="number" min={0} max={100000} defaultValue={0} required/></label>
      <label>Actual total purchase cost (₹)<input name="cost" type="number" inputMode="decimal" min={0} step="0.01" required/></label>
    </div><FulfillmentNotice state={state}/><button className="admin-primary" disabled={pending||!suppliers.some(({active})=>active)}>Record receipt</button>
  </form>;
}

export function PackingChecklist({order}:{order:PackingOrder}) {
  const [state,action,pending]=useActionState(savePacking,{});
  const [checked,setChecked]=useState(false);
  return <form className="admin-card catalog-admin-form order-no-print" action={action}>
    <h2>Item checklist</h2>
    <input name="order" type="hidden" value={order.id}/>
    <div className="catalog-admin-scroll"><table className="catalog-admin-table fulfill-packing-table">
      <thead><tr><th>Product / pack</th><th>Requested</th><th>Packed</th><th>Quality check</th><th>Shortage / issue</th></tr></thead>
      <tbody>{order.lines.map((line)=><tr key={line.variant_id}>
        <td><input type="hidden" name="pack" value={line.variant_id}/><b>{line.product_name}</b><small>{line.pack_label}</small></td>
        <td data-column="Requested">{line.quantity}</td><td data-column="Packed"><input type="number" name={`quantity.${line.variant_id}`} aria-label={`Packed ${line.product_name}`}
          min={0} max={line.quantity} defaultValue={line.packed_quantity??0} required/></td>
        <td data-column="Quality check"><select name={`quality.${line.variant_id}`} defaultValue={line.quality} aria-label={`Quality for ${line.product_name}`}>
          <option value="pending">Pending</option><option value="passed">Passed</option><option value="rejected">Rejected</option></select></td>
        <td data-column="Shortage / issue"><input name={`issue.${line.variant_id}`} defaultValue={line.issue} maxLength={500} aria-label={`Issue for ${line.product_name}`}/>
          {line.approved&&<small className="admin-success">Quantity adjustment approved</small>}</td>
      </tr>)}</tbody>
    </table></div><FulfillmentNotice state={state}/>
    <label className="catalog-admin-check"><input name="checked" type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>Quality and quantity reviewed</label>
    <div className="catalog-admin-toolbar"><button className="admin-secondary" disabled={pending} name="operation" value="save">Save checklist</button>
      <button className="admin-primary" disabled={pending||!checked} name="operation" value="finish">Complete packing</button></div>
  </form>;
}

export function ShortageApproval({order,line}:{order:string;line:PackingLine}) {
  const [state,action,pending]=useActionState(approveShortage,{});
  const confirmSubmit = useConfirmedSubmit(action, {
    title: "Approve fewer packs?",
    description: "The prepaid difference will be flagged for a refund.",
    action: "Approve adjustment",
  });
  return <form onSubmit={confirmSubmit} className="catalog-admin-toolbar" action={action}>
    <input type="hidden" name="order" value={order}/><input type="hidden" name="pack" value={line.variant_id}/>
    <input type="hidden" name="quantity" value={line.packed_quantity??0}/><input type="hidden" name="issue" value={line.issue}/>
    <span>{line.product_name} · {line.packed_quantity} of {line.quantity} packs · {line.issue}</span>
    <button className="admin-secondary" disabled={pending}>Approve quantity adjustment</button>
    <FulfillmentNotice state={state}/>
  </form>;
}

export function AgentForm({agent,zones}:{agent?:AgentProfile;zones:{id:string;name:string}[]}) {
  const [state,action,pending]=useActionState(saveAgent,{});
  return <form className="catalog-admin-form" action={action}>
    <input type="hidden" name="agent" value={agent?.id??""}/>
    <div className="catalog-admin-fields">
      {agent?<div><b>{agent.name}</b><p>{agent.email}</p></div>:<label>Confirmed Taazivo account email<input type="email" name="email" required maxLength={254}/></label>}
      <label>Assigned zones<select multiple name="zones" defaultValue={agent?.zone_ids??[]} size={4}>
        {zones.map(({id,name})=><option value={id} key={id}>{name}</option>)}
      </select><small>Leave empty to allow assignments in any zone.</small></label>
      <label className="catalog-admin-check"><input type="checkbox" name="available" defaultChecked={agent?.available??true}/>Available for assignment</label>
    </div><FulfillmentNotice state={state}/><button className="admin-primary" disabled={pending}>Save agent</button>
  </form>;
}

export function PurchaseExport({rows,day}:{rows:ProcurementLine[];day:string}) {
  return <button type="button" className="admin-secondary order-no-print" disabled={!rows.length} onClick={async()=>{
    const {downloadCatalogCsv}=await import("@/lib/catalogCsv");
    downloadCatalogCsv(`taazivo-purchase-list-${day}.csv`,[["Product","Category","Required","Reserved","Available","To purchase","Estimated INR","Received","Actual INR","Shortage"],
      ...rows.map((line)=>[line.name,line.category,...[line.required,line.reserved,line.available,line.purchase_required].map((quantity)=>baseQuantity(quantity,line.base_unit)),
        line.estimated_cost==null?"":money(line.estimated_cost/100),baseQuantity(line.purchased,line.base_unit),money(line.actual_cost/100),baseQuantity(line.shortage,line.base_unit)])]);
  }}>Export purchase list</button>;
}

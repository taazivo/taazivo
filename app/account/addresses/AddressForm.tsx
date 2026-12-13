"use client";

import { useActionState, useEffect, useState } from "react";
import type { Address } from "@/lib/orderModel";
import { saveAddress } from "./actions";

const fields = [
  ["full_name","Full name","name",100],["phone","Mobile number","tel",18],["house","House or flat no.","address-line1",100],
  ["building","Building or society","address-line2",120],["street","Street","address-line3",120],["landmark","Landmark","off",120],
  ["locality","Locality","address-level3",100],["city","City","address-level2",100],["state","State","address-level1",100],["pin","PIN code","postal-code",6],
] as const;
const required=new Set(["full_name","phone","house","locality","city","state","pin"]);
export function AddressForm({ address }: { address?:Address }) {
  const [state,action,pending]=useActionState(saveAddress,{});
  const [open,setOpen]=useState(!address);
  useEffect(()=>{ if(state.success && address) setOpen(false); },[state.success,address]);
  return <section className="profile-card order-address-card">
    {address && <div className="order-address-heading">
      <div><h2>{address.kind}{address.is_default ? " · Default" : ""}</h2><p>{address.full_name} · {address.phone}</p>
      <p>{address.house}, {address.locality}, {address.city} {address.pin}</p></div>
      <button className="home-button home-secondary" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open ? "Close" : "Edit address"}</button>
    </div>}
    {open && <form className="account-form order-address-form" action={action}>
      {!address && <h2>Add a delivery address</h2>}
      <input name="id" type="hidden" value={address?.id ?? ""}/>
      <div className="order-field-grid">
        {fields.map(([key,label,complete,max])=><label key={key}>{label}<input name={key} defaultValue={address?.[key] ?? ""}
          autoComplete={complete} inputMode={key==="pin"||key==="phone"?"numeric":undefined} maxLength={max} required={required.has(key)}/></label>)}
        <label>Address type<select name="kind" defaultValue={address?.kind ?? "Home"}><option>Home</option><option>Work</option><option>Other</option></select></label>
        <label className="order-checkbox"><input type="checkbox" name="is_default" defaultChecked={address?.is_default}/>Use as default address</label>
      </div>
      <label>Delivery instructions<textarea name="instructions" rows={2} maxLength={500} defaultValue={address?.instructions ?? ""}/></label>
      <details><summary>Add map coordinates (optional)</summary>
        <div className="order-field-grid">
          <label>Latitude<input name="latitude" type="number" step="0.000001" min={-90} max={90} defaultValue={address?.latitude ?? ""}/></label>
          <label>Longitude<input name="longitude" type="number" step="0.000001" min={-180} max={180} defaultValue={address?.longitude ?? ""}/></label>
        </div>
      </details>
      <div className="order-inline">
        <button className="home-button home-primary" disabled={pending}>Save address</button>
        {address && <button className="home-button home-secondary" type="submit" name="operation" value="remove"
          formNoValidate disabled={pending} onClick={(event)=>{if(!window.confirm("Remove this saved address?")) event.preventDefault();}}>Remove</button>}
      </div>
    </form>}
    {state.error && <p role="alert" className="site-dialog-error">{state.error}</p>}
    {state.success && <p role="status" className="site-dialog-message">{state.success}</p>}
  </section>;
}

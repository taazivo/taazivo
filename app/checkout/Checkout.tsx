"use client";

import { ArrowRight, House, Info, MapPin, Pencil, Plus, ShoppingCart } from "lucide-react";
import { NavigationLink as Link } from "@/components/NavigationLink";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useStore } from "@/components/StoreProvider";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import { gramsInUnit, money, selectedPack } from "@/lib/storefrontCatalog";
import { addressText, deliveryDate, type Address, type CartRequest, type CheckoutQuote } from "@/lib/orderModel";
import { reviewCheckout, submitOrder } from "./actions";

export function Checkout({addresses,initialAddressId,returning}:{addresses:Address[];initialAddressId:string;returning:boolean}) {
  useEffect(()=>{
    if (returning) window.scrollTo({top:0,behavior:"instant"});
  },[returning,initialAddressId]);
  const { cart }=useStore();
  const { items,loading,error:catalogError }=useStorefrontCatalog();
  const [addressId,setAddress]=useState(initialAddressId);
  const [review,setReview]=useState<{quote:CheckoutQuote; signature:string; requestKey:string}|null>(null);
  const [slot,setSlot]=useState("");
  const [error,setError]=useState("");
  const [pending,start]=useTransition();
  const router=useRouter();
  const address=addresses.find(({id})=>id===addressId);
  const prepared=useMemo(()=>{
    const products=new Map(items.map((item)=>[item.id,item]));
    const lines:CartRequest[]=[];
    const details=new Map<string,{product_name:string;pack_label:string;quantity:number;price_paise:number;image:string;fallbackImage:string}>();
    let unavailable=0;
    for (const [key,quantity] of Object.entries(cart)) {
      const [slug,choice]=key.split(":");
      const product=products.get(slug);
      if (!product) { unavailable++; continue; }
      const grams=choice?gramsInUnit(choice):null;
      const pack=choice ? product.packs.find((entry)=>entry.id===choice || entry.label===choice || (grams!==null && entry.grams===grams)) : selectedPack(product);
      if (!pack?.available || !Number.isSafeInteger(quantity)) { unavailable++; continue; }
      details.set(pack.id,{
        product_name:product.name, pack_label:pack.label, price_paise:Math.round(pack.price*100),
        image:product.image, fallbackImage:product.fallbackImage,
        quantity:(details.get(pack.id)?.quantity??0)+Math.max(pack.minimum,Math.min(pack.maximum,quantity)),
      });
    }
    for (const [variant_id,{quantity}] of details) lines.push({variant_id,quantity});
    return {lines,unavailable,details};
  },[cart,items]);
  const signature=JSON.stringify([address,prepared.lines]);
  const quote=review?.signature===signature ? review.quote : null;
  const cartSize=Object.keys(cart).length;
  const ready=Boolean(address?.locality_id && prepared.lines.length && !prepared.unavailable && !loading && !catalogError);

  function reviewOrder() {
    setError("");
    setReview(null);
    start(async()=>{
      try {
        const result=await reviewCheckout(addressId,prepared.lines);
        if (!result.quote) {setError(result.error ?? "Could not review checkout.");return;}
        setReview({quote:result.quote,signature,requestKey:crypto.randomUUID()});
        setSlot(result.quote.slots[0]??"");
      } catch {setError("Could not review the order. Try again.");}
    });
  }
  function order() {
    if (!review || !quote) return;
    setError("");
    start(async()=>{
      try {
        const result=await submitOrder(addressId,prepared.lines,slot,review.requestKey,quote);
        if (!result.id) {
          setError(result.error ?? "Payment could not be started.");
          if (result.changed) setReview(null);
          return;
        }
        try { sessionStorage.setItem("checkout:"+result.id, JSON.stringify(cart)); } catch { /* Keep the basket if session storage is unavailable. */ }
        router.push(`/checkout/pay/${result.id}`);
      } catch {setError("Payment could not be started. Retry this checkout.");}
    });
  }

  const rows = quote?.items ?? prepared.lines.map(({variant_id})=>({variant_id,...prepared.details.get(variant_id)!}));
  const subtotal = quote?.subtotal_paise ?? rows.reduce((sum,row)=>sum+row.price_paise*row.quantity,0);
  const count = rows.reduce((sum,row)=>sum+row.quantity,0);
  return <div className="checkout-grid">
    <section className="checkout-card">
      <h2><MapPin/>Delivery Address</h2>
      {addresses.length ? <>
        <label>Saved Address
          <select value={addressId} onChange={(event)=>{setAddress(event.target.value);setReview(null);setError("");}} disabled={pending}>
            {addresses.map((entry)=><option key={entry.id} value={entry.id}>{entry.kind} · {entry.locality} · {entry.pin}{entry.is_default?" (default)":""}</option>)}
          </select>
        </label>
        {address && <div className="checkout-location"><House/><p><strong>{address.full_name}</strong><br/>{addressText(address)}</p></div>}
        {address&&!address.locality_id&&<p role="alert">Edit this saved address and select your locality to continue.</p>}
      </> : <p>Add a delivery address to check serviceability.</p>}
      <div className="checkout-actions">
        {!!addresses.length && <Link href="/account/addresses?from=checkout"><Pencil/>Manage Addresses</Link>}
        <Link href="/account/addresses?from=checkout&new=1"><Plus/>Add New Address</Link>
      </div>
    </section>
    <section className="checkout-card checkout-summary">
      <h2><ShoppingCart/>Order Review</h2>
      {loading ? <p role="status">Loading your basket…</p> : catalogError ? <p role="alert">Prices could not be loaded.</p> : !cartSize ?
        <p>Your basket is empty. <Link href="/shop">Shop fresh produce</Link></p> : prepared.unavailable>0 ?
        <p role="alert">Some packs are no longer available. <Link href="/cart">Review your basket</Link>.</p> : <>
        <ul>{rows.map(item=>{
          const photo=prepared.details.get(item.variant_id);
          return <li key={item.variant_id}>
            {photo && <img src={photo.image} alt="" onError={({currentTarget})=>{
              if(currentTarget.getAttribute("src")!==photo.fallbackImage) currentTarget.src=photo.fallbackImage;
            }}/>}
            <div><strong>{item.product_name}</strong><br/>{item.pack_label}{item.quantity>1 && " × "+item.quantity}</div>
            <b>₹{money(item.price_paise*item.quantity/100)}</b>
          </li>;
        })}</ul>
        {quote && <>
          <p><strong>{deliveryDate(quote.delivery_date)}</strong> · {quote.zone_name}</p>
          <label>Delivery slot<select value={slot} onChange={(event)=>setSlot(event.target.value)} disabled={pending}>
            {quote.slots.map((entry)=><option value={entry} key={entry}>{entry}</option>)}
          </select></label>
        </>}
        <dl>
          <div><dt>Subtotal ({count} {count===1?"item":"items"})</dt><dd>₹{money(subtotal/100)}</dd></div>
          <div><dt>Delivery</dt><dd>{!quote ? "Shown at next step" : quote.delivery_fee_paise ? "₹"+money(quote.delivery_fee_paise/100) : "Free"}</dd></div>
          <div><dt>{quote?"Total payable":"Total"}</dt><dd>₹{money((quote?.total_paise??subtotal)/100)}</dd></div>
        </dl>
        <p className="checkout-note"><Info/>{quote ? "Payment method · Prepaid UPI" : "Delivery date is confirmed after you enter your PIN code."}</p>
        {error && <p className="site-dialog-error" role="alert">{error}</p>}
        <button type="button" disabled={pending||!ready||!!quote&&!slot} onClick={quote?order:reviewOrder}>
          {quote ? pending?"Preparing payment…":"Continue to UPI payment" : pending?"Checking…":"Review delivery and total"}<ArrowRight/>
        </button>
      </>}
    </section>
  </div>;
}

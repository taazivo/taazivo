"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useStore } from "@/components/StoreProvider";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import { gramsInUnit, money, selectedPack } from "@/lib/storefrontCatalog";
import { addressText, deliveryDate, type Address, type CartRequest, type CheckoutQuote } from "@/lib/orderModel";
import { reviewCheckout, submitOrder } from "./actions";

export function Checkout({addresses}:{addresses:Address[]}) {
  const { cart }=useStore();
  const { items,loading,error:catalogError }=useStorefrontCatalog();
  const [addressId,setAddress]=useState(addresses.find(({is_default})=>is_default)?.id ?? addresses[0]?.id ?? "");
  const [review,setReview]=useState<{quote:CheckoutQuote; signature:string; requestKey:string}|null>(null);
  const [slot,setSlot]=useState("");
  const [error,setError]=useState("");
  const [pending,start]=useTransition();
  const router=useRouter();
  const address=addresses.find(({id})=>id===addressId);
  const prepared=useMemo(()=>{
    const products=new Map(items.map((item)=>[item.id,item]));
    const lines:CartRequest[]=[];
    const quantities=new Map<string,number>();
    let unavailable=0;
    for (const [key,quantity] of Object.entries(cart)) {
      const [slug,choice]=key.split(":");
      const product=products.get(slug);
      if (!product) { unavailable++; continue; }
      const grams=choice?gramsInUnit(choice):null;
      const pack=choice ? product.packs.find((entry)=>entry.id===choice || entry.label===choice || (grams!==null && entry.grams===grams)) : selectedPack(product);
      if (!pack?.available || !Number.isSafeInteger(quantity)) { unavailable++; continue; }
      quantities.set(pack.id,(quantities.get(pack.id)??0)+Math.max(pack.minimum,Math.min(pack.maximum,quantity)));
    }
    for (const [variant_id,quantity] of quantities) lines.push({variant_id,quantity});
    return {lines,unavailable};
  },[cart,items]);
  const signature=JSON.stringify([addressId,prepared.lines]);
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
  return <div className="order-checkout-grid">
    <section className="profile-card">
      <h2>Delivery address</h2>
      {addresses.length ? <form className="account-form" onSubmit={(event)=>{event.preventDefault();reviewOrder();}}>
        <label>Saved address<select value={addressId} onChange={(event)=>{setAddress(event.target.value);setReview(null);setError("");}} disabled={pending}>
          {addresses.map((entry)=><option key={entry.id} value={entry.id}>{entry.kind} · {entry.locality} · {entry.pin}{entry.is_default?" (default)":""}</option>)}
        </select></label>
        {address && <p>{address.full_name}<br/>{addressText(address)}</p>}
        {address&&!address.locality_id&&<p role="alert">Edit this saved address and select your locality to continue.</p>}
        <Link className="home-text-link" href="/account/addresses?from=checkout">Manage addresses</Link>
        <button type="submit" className="home-button home-secondary" disabled={pending||!ready}>{pending&&!quote ? "Checking…" : "Review delivery and total"}</button>
      </form> : <><p>Add a delivery address to check serviceability.</p><Link className="home-button home-primary" href="/account/addresses?from=checkout">Add an address</Link></>}
      {loading ? <p role="status">Loading your basket…</p> : catalogError ? <p role="alert">Prices could not be loaded.</p> : !cartSize ?
        <p>Your basket is empty. <Link href="/shop">Shop fresh produce</Link></p> : prepared.unavailable>0 &&
        <p role="alert">Some packs are no longer available. <Link href="/cart">Review your basket</Link>.</p>}
      {error && <p className="site-dialog-error" role="alert">{error}</p>}
    </section>
    <section className="profile-card order-price-summary">
      <h2>Order review</h2>
      {quote ? <>
        <p><strong>{deliveryDate(quote.delivery_date)}</strong><br/>{quote.zone_name}</p>
        <label>Delivery slot<select value={slot} onChange={(event)=>setSlot(event.target.value)} disabled={pending}>
          {quote.slots.map((entry)=><option value={entry} key={entry}>{entry}</option>)}
        </select></label>
        <ul>{quote.items.map((item)=><li key={item.variant_id}><span>{item.product_name} ({item.pack_label}) × {item.quantity}</span><b>₹{money(item.price_paise*item.quantity/100)}</b></li>)}</ul>
        <dl><div><dt>Subtotal</dt><dd>₹{money(quote.subtotal_paise/100)}</dd></div>
          <div><dt>Delivery</dt><dd>{quote.delivery_fee_paise? `₹${money(quote.delivery_fee_paise/100)}`:"Free"}</dd></div>
          <div><dt>Total payable</dt><dd><strong>₹{money(quote.total_paise/100)}</strong></dd></div></dl>
        <p>Payment method · Prepaid UPI</p>
        <button className="home-button home-primary" type="button" disabled={pending||!slot} onClick={order}>{pending?"Preparing payment…":"Continue to UPI payment"}</button>
      </>:<p>Review your address to see the delivery date, available slots and final amount.</p>}
    </section>
  </div>;
}

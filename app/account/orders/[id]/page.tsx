import QRCode from "qrcode";
import { indiaDateTime } from "@/lib/adminTime";
import { PaymentOptions } from "@/app/checkout/PaymentOptions";
import { CancelOrderButton } from "./CancelOrderButton";
import { Phase6Form } from "@/components/Phase6Form";
import { OrderProgress } from "@/components/OrderProgress";
import { submitReview } from "@/app/phase6Actions";
import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { isCmsId } from "@/lib/cmsModel";
import { customerAccess,readCustomerOrders } from "@/lib/orderData";
import { addressText,deliveryDate,orderStatuses } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import "../../../checkout/ordering.css";

export const dynamic="force-dynamic";
export const metadata={title:"Order details",robots:{index:false}};
export default async function CustomerOrderPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{placed?:string;pay?:string}>}) {
  const customer=await customerAccess();
  if (!customer) redirect("/account/orders");
  const {id}=await params;
  if (!isCmsId(id)) notFound();
  const result=await readCustomerOrders(customer.auth,customer.userId,id);
  if (result.error) return <main className="profile-page site-shell"><p role="alert">Could not load your order.</p></main>;
  const order=result.data[0];
  if (!order) notFound();
  const prepaid = order.payment_method === "upi";
  const waiting = prepaid && order.status === "new";
  const payment = waiting ? await customer.auth.rpc("taazivo_prepaid_view", { p_order: id }) : null;
  const attempt = payment?.data;
  const upiUri = attempt?.payable ? `upi://pay?${new URLSearchParams({
    pa: attempt.merchant_id, pn: attempt.merchant_name, tr: attempt.id.replaceAll("-", ""),
    am: (attempt.amount_paise / 100).toFixed(2), cu: "INR",
  }).toString().replaceAll("+", "%20")}` : "";
  const qr = upiUri && attempt.qr_enabled ? await QRCode.toDataURL(upiUri, { width: 480, margin: 4, errorCorrectionLevel: "M" }) : "";
  return <main className="taazivo-home site-shell profile-page ordering-page">
    <Link href="/account/orders" className="profile-back">My orders</Link>
    <h1>{waiting ? "Awaiting payment verification" : (await searchParams).placed==="1"?"Order placed":order.order_number}</h1>
    <div className="order-checkout-grid">
      <section className="profile-card"><h2>{waiting ? "Payment pending" : orderStatuses[order.status] === "New Orders" ? "Order placed" : orderStatuses[order.status]}</h2>
        <p className="order-tracking-date"><strong>{deliveryDate(order.delivery_date)}</strong><br/>{order.delivery_slot}</p>
        {!waiting && <OrderProgress status={order.status} />}
        <p>{order.address_snapshot.full_name}<br/>{addressText(order.address_snapshot)}</p>
        <p><Link className="profile-back" href={`/account/support?order=${id}`}>Get help with this order</Link></p>
        {(order.status === "new" || order.status === "confirmed") && <CancelOrderButton orderId={id} />}
      </section>
      <section className="profile-card order-price-summary"><h2>Order total</h2>
        <ul>{order.items?.map((item)=><li key={item.variant_id}><span>{item.product_name} ({item.pack_label}) × {item.quantity}</span><b>₹{money(item.price_paise*item.quantity/100)}</b></li>)}</ul>
        <dl><div><dt>Subtotal</dt><dd>₹{money(order.subtotal_paise/100)}</dd></div>
          <div><dt>Delivery</dt><dd>₹{money(order.delivery_fee_paise/100)}</dd></div>
          {order.discount_paise>0&&<div><dt>Order adjustments</dt><dd>−₹{money(order.discount_paise/100)}</dd></div>}
          <div><dt>Total</dt><dd>₹{money(order.total_paise/100)}</dd></div></dl>
        <p>{prepaid || order.settled_method === "upi" ? "UPI" : "Cash on Delivery"} · {order.payment_status}</p>
      </section>
    </div>
    {waiting && (upiUri ? <PaymentOptions uri={attempt.app_enabled ? upiUri : ""} qr={qr}
      id={attempt.merchant_id} order={id} deadline={indiaDateTime(attempt.expires_at)} /> : <p role="status">
      {payment?.error ? "Payment details are temporarily unavailable." : "The payment deadline has passed. If you already paid, contact support with your bank reference."}</p>)}
    {["delivered", "replacement_requested"].includes(order.status) && <section className="profile-card">
      <h2>Write a verified review</h2>
      <Phase6Form className="phase-fields" action={submitReview.bind(null, id)} label="Submit review">
        <label>Review<select name="product"><option value="">Overall shopping experience</option>
          {[...new Map(order.items?.map((item) => [item.product_slug, item.product_name])).entries()].map(([slug, name]) =>
            <option key={slug} value={slug}>{name}</option>)}
        </select></label>
        <label>Rating<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} out of 5</option>)}</select></label>
        <label>Review<textarea name="message" minLength={5} maxLength={1400} required rows={3} /></label>
      </Phase6Form>
    </section>}
  </main>;
}

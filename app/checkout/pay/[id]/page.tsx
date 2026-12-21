import { MapPin, ShoppingCart, ChevronDown } from "lucide-react";
import { paymentIntent } from "@/lib/prepaid";
import { UpiMethods } from "../../UpiMethods";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { indiaDateTime } from "@/lib/adminTime";
import { isCmsId } from "@/lib/cmsModel";
import { customerAccess } from "@/lib/orderData";
import {
  addressText,
  deliveryDate,
  type AddressSnapshot,
  type OrderItem,
} from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { CheckoutProgress } from "../../CheckoutProgress";
import "../../ordering.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Complete UPI Payment",
  robots: { index: false },
};

type SessionView = {
  decision: "correction" | "rejected" | null;
  instructions: string;
  channel: "gpay" | "phonepe" | "paytm" | "qr" | null;
  id: string;
  status: string;
  review_closed: boolean;
  payable: boolean;
  late_credit: boolean;
  refunded: number;
  merchant_id: string;
  merchant_name: string;
  app_enabled: boolean;
  qr_enabled: boolean;
  expires_at: string;
  delivery_date: string;
  delivery_slot: string;
  zone_name: string;
  address_snapshot: AddressSnapshot;
  items: OrderItem[];
  subtotal_paise: number;
  delivery_fee_paise: number;
  total_paise: number;
  customer_utr: string;
  claimed_paid_at: string | null;
  order_id: string | null;
};

export default async function CheckoutPayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const customer = await customerAccess();
  if (!customer) redirect("/checkout");
  const { id } = await params;
  if (!isCmsId(id)) notFound();

  const result = await customer.auth.rpc("taazivo_checkout_session_view", {
    p_session: id,
  });
  const session = result.data as SessionView | null;
  if (result.error || !session) notFound();

  if (session.order_id) {
    redirect(`/account/orders/${session.order_id}?placed=1`);
  }

  const s = session;
  const amount = "₹" + money(s.total_paise / 100);
  const date = deliveryDate(s.delivery_date);
  const correction = s.decision === "correction";
  const submitted = !!s.claimed_paid_at && !correction;
  const active = s.payable && !submitted && !s.late_credit;
  const uri = active ? paymentIntent(s) : "";
  const qr =
    uri && s.qr_enabled
      ? await QRCode.toDataURL(uri, {
          width: 720,
          margin: 4,
          errorCorrectionLevel: "M",
        })
      : "";
  const summary = (
    <div className="pay-stack">
      <div className="pay-card pay-delivery">
        <details>
          <summary>
            <MapPin />
            <span>
              <b>Delivery</b>
              {new Intl.DateTimeFormat("en-IN", {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "UTC",
              }).format(new Date(s.delivery_date + "T00:00:00Z"))}{" "}
              · {s.zone_name}
            </span>
          </summary>
          <p>
            {s.delivery_slot}
            <br />
            {s.address_snapshot.full_name} · {addressText(s.address_snapshot)}
          </p>
        </details>
        {active && <Link href="/checkout">Edit</Link>}
      </div>
      <details className="pay-card">
        <summary>
          <ShoppingCart />
          <span>
            <b>Order summary</b>
            {s.items.reduce((sum, item) => sum + item.quantity, 0)} items
          </span>
          <ChevronDown />
        </summary>
        {s.items.map((item) => (
          <div className="pay-row" key={item.variant_id}>
            <span>
              {item.product_name} · {item.pack_label} × {item.quantity}
            </span>
            <span>₹{money((item.price_paise * item.quantity) / 100)}</span>
          </div>
        ))}
      </details>
      <div className="pay-card pay-totals">
        <div className="pay-row">
          Subtotal<span>₹{money(s.subtotal_paise / 100)}</span>
        </div>
        {s.subtotal_paise + s.delivery_fee_paise > s.total_paise && (
          <div className="pay-row">
            Discount
            <span>
              −₹
              {money(
                (s.subtotal_paise + s.delivery_fee_paise - s.total_paise) / 100,
              )}
            </span>
          </div>
        )}
        <div className="pay-row">
          Delivery
          <span>
            {s.delivery_fee_paise
              ? "₹" + money(s.delivery_fee_paise / 100)
              : "Free"}
          </span>
        </div>
        <strong className="pay-row">
          Total payable<span>{amount}</span>
        </strong>
      </div>
    </div>
  );
  if (
    ((active && ((uri && s.app_enabled) || qr)) || correction) &&
    !s.late_credit
  )
    return (
      <main className="pay-page">
        <UpiMethods
          key={id}
          uri={s.app_enabled ? uri : ""}
          qr={qr}
          id={s.merchant_id}
          name={s.merchant_name}
          paise={s.total_paise}
          sessionId={s.id}
          deadline={s.expires_at}
          deadlineLabel={indiaDateTime(s.expires_at)}
          instructions={s.instructions}
          correction={correction}
          channel={s.channel}
          summary={summary}
        />
      </main>
    );
  const rejected = s.decision === "rejected";
  const title = s.late_credit
    ? s.refunded >= s.total_paise
      ? "Refund issued"
      : "Refund pending"
    : rejected
      ? "Payment rejected"
      : s.review_closed
        ? "Expired · bank review"
        : submitted
          ? "Payment Submitted"
          : "Payment window expired";
  return (
    <main className="pay-page pay-single">
      <h1>{title}</h1>
      <CheckoutProgress step={submitted || s.late_credit ? 3 : 2} />
      <section className="pay-card pay-panel">
        <h2>{amount}</h2>
        <strong>
          Checkout #{id.slice(0, 8)} ·{" "}
          {submitted && !rejected && !s.late_credit && !s.review_closed
            ? "Pending verification"
            : title}
        </strong>
        <p role="status">
          {s.late_credit
            ? "We received your payment without creating an order. Refunded ₹" +
              money(s.refunded / 100) +
              "."
            : rejected
              ? "We couldn’t match your reference. Contact support with your receipt."
              : s.review_closed
                ? "The verification window has closed. We’ll check the bank credit for a refund. Contact support with your receipt."
                : submitted
                  ? "Your payment is being verified. Your order will be confirmed once the verification is complete."
                  : "This checkout closed at " +
                    indiaDateTime(s.expires_at) +
                    " IST. Contact support with your receipt if debited."}
        </p>
        {submitted && !rejected && !s.late_credit && !s.review_closed && (
          <p>
            Expected delivery · {date}, subject to verification and cutoff. Late
            credits go to refund review.
          </p>
        )}
        <p className="pay-info">If debited or pending, do not pay again.</p>
        <Link className="pay-primary" href="/account/orders">
          View My Orders
        </Link>
        <Link href="/account/support">Customer support</Link>
      </section>
    </main>
  );
}

import {paymentIntent} from "@/lib/prepaid";
import {CopyMerchant} from "./CopyMerchant";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { indiaDateTime } from "@/lib/adminTime";
import { isCmsId } from "@/lib/cmsModel";
import { customerAccess } from "@/lib/orderData";
import { addressText, deliveryDate, type AddressSnapshot, type OrderItem } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { ConfirmPaymentForm } from "./ConfirmPaymentForm";
import "../../ordering.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Complete UPI Payment", robots: { index: false } };

type SessionView = {
  id: string;
  status: string;
  payable: boolean; late_credit:boolean;refunded:number;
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

export default async function CheckoutPayPage({ params }: { params: Promise<{ id: string }> }) {
  const customer = await customerAccess();
  if (!customer) redirect("/checkout");
  const { id } = await params;
  if (!isCmsId(id)) notFound();

  const result = await customer.auth.rpc("taazivo_checkout_session_view", { p_session: id });
  const session = result.data as SessionView | null;
  if (result.error || !session) notFound();

  if (session.order_id) {
    redirect(`/account/orders/${session.order_id}?placed=1`);
  }

  const submitted=Boolean(session.claimed_paid_at);
  const upiUri=session.payable&&!submitted?paymentIntent(session):"";

  const qr =
    upiUri && session.qr_enabled
      ? await QRCode.toDataURL(upiUri, { width: 480, margin: 4, errorCorrectionLevel: "M" })
      : "";

  const deadline = indiaDateTime(session.expires_at);

  return (
    <main className="taazivo-home site-shell profile-page ordering-page">
      <Link href="/checkout" className="profile-back">
        Back to checkout
      </Link>
      <h1>Complete UPI payment</h1>

      <div className="order-checkout-grid">
        <section className="profile-card">
          <h2>Delivery details</h2>
          <p className="order-tracking-date">
            <strong>{deliveryDate(session.delivery_date)}</strong>
            <br />
            {session.delivery_slot} · {session.zone_name}
          </p>
          <p>
            {session.address_snapshot.full_name}
            <br />
            {addressText(session.address_snapshot)}
          </p>
        </section>

        <section className="profile-card order-price-summary">
          <h2>Checkout summary</h2>
          <ul>
            {session.items?.map((item) => (
              <li key={item.variant_id}>
                <span>
                  {item.product_name} ({item.pack_label}) × {item.quantity}
                </span>
                <b>₹{money((item.price_paise * item.quantity) / 100)}</b>
              </li>
            ))}
          </ul>
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>₹{money(session.subtotal_paise / 100)}</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>{session.delivery_fee_paise ? `₹${money(session.delivery_fee_paise / 100)}` : "Free"}</dd>
            </div>
            <div>
              <dt>Total payable</dt>
              <dd>
                <strong>₹{money(session.total_paise / 100)}</strong>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {session.late_credit?<section className="profile-card">
        <h2>{session.refunded>=session.total_paise?"Refund issued":"Payment received · refund pending"}</h2>
        <p>This payment did not create an order. Please do not pay again.</p>
        {session.refunded>0&&<p>Refunded ₹{money(session.refunded/100)}</p>}
        <Link className="home-text-link" href="/account/support">Customer support</Link>
      </section>:submitted ? (
        <section className="profile-card">
          <h2>Payment submitted for verification</h2>
          <p role="status">Your bank reference is on file. Please do not pay again. Contact support if you need help with this transfer.</p>
          <Link className="home-text-link" href="/account/support">Customer support</Link>
        </section>
      ) : session.payable && upiUri ? (
        <>
          <section className="profile-card prepaid-options">
            <h2>Pay ₹{money(session.total_paise / 100)} with UPI</h2>
            <p>
              Your order will be created and confirmed as soon as we verify your payment. Pay early enough for
              verification before {deadline} IST.
            </p>
            {session.app_enabled && (
              <a href={upiUri} className="home-button home-primary prepaid-upi-app">
                Open UPI app
              </a>
            )}
            {qr && (
              <div className="prepaid-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="Scan to pay the exact total via UPI" width={240} height={240} />
                <a className="home-text-link" href={qr} download="taazivo-upi-qr.png">
                  Save QR
                </a>
              </div>
            )}
            <p>
              Merchant UPI ID <strong>{session.merchant_id}</strong> <CopyMerchant value={session.merchant_id}/>
            </p>
          </section>
          <ConfirmPaymentForm
            sessionId={session.id}
            alreadyClaimed={session.status === "paid_claimed"}
            existingUtr={session.customer_utr ?? ""}
          />
        </>
      ) : (
        <section className="profile-card">
          <h2>Payment window expired</h2>
          <p role="status">
            This checkout session has expired. Return to your basket to start a fresh checkout, or contact support if
            your bank account was debited.
          </p>
          <Link href="/cart" className="home-button home-primary">
            Return to basket
          </Link>
        </section>
      )}
    </main>
  );
}

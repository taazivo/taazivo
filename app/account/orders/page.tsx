import Link from "next/link";
import { customerAccess, readCustomerOrders } from "@/lib/orderData";
import { deliveryDate, orderStatuses } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { ProfileSignIn } from "../ProfileForms";
import "../../checkout/ordering.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "My orders", robots: { index: false } };
export default async function CustomerOrdersPage() {
  const customer = await customerAccess();
  const result =
    customer && (await readCustomerOrders(customer.auth, customer.userId));
  const attempts =
    customer && (await customer.auth.rpc("taazivo_my_checkouts"));
  return (
    <main className="taazivo-home site-shell profile-page ordering-page">
      <Link href="/account" className="profile-back">
        My Profile
      </Link>
      <h1>My orders</h1>
      {attempts?.error && (
        <p role="alert">
          Payment status unavailable. Check with support before paying again.
        </p>
      )}
      {!!attempts?.data?.length && (
        <section className="order-status-list">
          <h2>Checkout payments</h2>
          {attempts.data.map(
            (a: { id: string; state: string; total_paise: number }) => (
              <Link
                className="profile-card"
                key={a.id}
                href={`/checkout/pay/${a.id}`}
              >
                <strong>
                  {a.state} · ₹{money(a.total_paise / 100)}
                </strong>
                <p>#{a.id.slice(0, 8)} · View payment →</p>
              </Link>
            ),
          )}
        </section>
      )}
      {!customer ? (
        <section className="profile-card">
          <p>Sign in to view your orders.</p>
          <ProfileSignIn />
        </section>
      ) : result?.error ? (
        <p role="alert">Your orders could not be loaded.</p>
      ) : result?.data?.length ? (
        <div className="order-status-list">
          {result.data.map((order) => (
            <Link
              className="profile-card"
              key={order.id}
              href={`/account/orders/${order.id}`}
            >
              <strong>{order.order_number}</strong>
              <p>
                {orderStatuses[order.status]} ·{" "}
                {deliveryDate(order.delivery_date)} · ₹
                {money(order.total_paise / 100)}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <section className="profile-card">
          <p>No confirmed orders yet.</p>
          <Link className="home-button home-primary" href="/shop">
            Shop fresh produce
          </Link>
        </section>
      )}
    </main>
  );
}

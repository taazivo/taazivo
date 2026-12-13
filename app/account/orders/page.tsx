import Link from "next/link";
import { customerAccess,readCustomerOrders } from "@/lib/orderData";
import { deliveryDate,orderStatuses } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { ProfileSignIn } from "../ProfileForms";
import "../../checkout/ordering.css";

export const dynamic="force-dynamic";
export const metadata={title:"My orders",robots:{index:false}};
export default async function CustomerOrdersPage() {
  const customer=await customerAccess();
  const result=customer && await readCustomerOrders(customer.auth,customer.userId);
  return <main className="taazivo-home site-shell profile-page ordering-page">
    <Link href="/account" className="profile-back">My Profile</Link><h1>My orders</h1>
    {!customer?<section className="profile-card"><p>Sign in to view your orders.</p><ProfileSignIn/></section>:
      result?.error?<p role="alert">Your orders could not be loaded.</p>:
      result?.data?.length ? <div className="order-status-list">{result.data.map((order)=><Link className="profile-card" key={order.id} href={`/account/orders/${order.id}`}>
        <strong>{order.order_number}</strong><p>{orderStatuses[order.status]} · {deliveryDate(order.delivery_date)} · ₹{money(order.total_paise/100)}</p>
      </Link>)}</div>:<section className="profile-card"><p>You haven’t placed an order yet.</p><Link className="home-button home-primary" href="/shop">Shop fresh produce</Link></section>}
  </main>;
}

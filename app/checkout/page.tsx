import Link from "next/link";
import { ProfileSignIn } from "@/app/account/ProfileForms";
import { customerAccess,readAddresses } from "@/lib/orderData";
import { Checkout } from "./Checkout";
import "./ordering.css";

export const dynamic="force-dynamic";
export const metadata={title:"Checkout",robots:{index:false}};
export default async function CheckoutPage() {
  const customer=await customerAccess();
  const addresses=customer && await readAddresses(customer.auth,customer.userId);
  return <main className="taazivo-home site-shell profile-page ordering-page">
    <Link href="/cart" className="profile-back">Back to your basket</Link>
    <h1>Checkout</h1>
    {!customer ? <section className="profile-card"><p>Sign in to select a delivery address and place an order.</p><ProfileSignIn/></section> :
      addresses?.error ? <p role="alert">Delivery addresses could not be loaded.</p> : <Checkout addresses={addresses?.data??[]}/>}
  </main>;
}

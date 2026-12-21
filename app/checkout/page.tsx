import { CheckoutProgress } from "./CheckoutProgress";
import { ArrowLeft } from "lucide-react";
import { NavigationLink } from "@/components/NavigationLink";
import { ProfileSignIn } from "@/app/account/ProfileForms";
import { customerAccess, readAddresses } from "@/lib/orderData";
import { Checkout } from "./Checkout";
import "./checkout.css";

export const dynamic = "force-dynamic";
export const metadata = {title:"Checkout", robots:{index:false}};

export default async function CheckoutPage({ searchParams }:{ searchParams:Promise<{address?:string}> }) {
  const customer = await customerAccess();
  const result = customer && await readAddresses(customer.auth, customer.userId);
  const addresses = result?.data ?? [];
  const requested = (await searchParams).address;
  const selected = addresses.find(entry => entry.id === requested) ??
    addresses.find(entry => entry.is_default) ?? addresses[0];

  return <main className="checkout-page">
    <div className="checkout-content">
      <NavigationLink href="/cart" className="checkout-back"><ArrowLeft/>Back to your basket</NavigationLink>
      <h1>Checkout</h1>
      <CheckoutProgress step={1} />
      {!customer ? <section className="profile-card"><p>Sign in to select a delivery address and place an order.</p><ProfileSignIn/></section> :
        result?.error ? <p role="alert">Delivery addresses could not be loaded.</p> :
        <Checkout key={selected?.id} returning={!!requested && requested===selected?.id} addresses={addresses} initialAddressId={selected?.id ?? ""}/>}
    </div>
    <svg className="checkout-hills" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">
      <path fill="#eff7dd" d="M0 158 Q175 175 355 90 T706 93 T1000 130 T1200 132 V160 H0Z"/>
      <path fill="#e1f2bb" d="M0 80 Q205 15 402 101 T850 160 H0Z"/>
    </svg>
  </main>;
}

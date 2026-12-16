import Link from "next/link";
import { customerAccess, readAddresses } from "@/lib/orderData";
import { ProfileSignIn } from "../ProfileForms";
import { AddressForm } from "./AddressForm";
import "../../checkout/ordering.css";

export const dynamic="force-dynamic";
export const metadata={title:"Saved addresses",robots:{index:false}};
export default async function AddressesPage({searchParams}:{searchParams:Promise<{from?:string;new?:string}>}) {
  const customer=await customerAccess();
  const params=await searchParams;
  const from=params.from==="checkout";
  const adding=from && params.new==="1";
  const result=customer && await readAddresses(customer.auth,customer.userId);
  return <main className="taazivo-home site-shell profile-page ordering-page">
    <div className="order-inline"><Link className="profile-back" href="/account">My Profile</Link>
      {from && <Link className="home-pill" href="/checkout">Back to checkout</Link>}</div>
    <h1>{adding ? "New address" : "Saved addresses"}</h1>
    {!customer ? <section className="profile-card"><p>Sign in to manage delivery addresses.</p><ProfileSignIn/></section> :
      result?.error ? <p role="alert">Addresses could not be loaded.</p> :
      <div className="order-address-list">{!adding && result?.data?.map((address)=><AddressForm key={address.id} address={address} fromCheckout={from}/>)}<AddressForm fromCheckout={from}/></div>}
  </main>;
}

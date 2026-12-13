import type { Metadata } from "next";
import Link from "next/link";
import { Headset } from "lucide-react";
import { Heart, LayoutDashboard, MapPin, PackageCheck, ShoppingCart, UserRound } from "lucide-react";
import { readAccount } from "@/lib/accountProfile";
import { adminRoles } from "@/lib/adminPermissions";
import { ProfileForm, ProfileSignIn, ProfileSignOut } from "./ProfileForms";

export const metadata: Metadata = { title: "My Profile | Taazivo", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const account = await readAccount({ writable: false });
  return <main className="taazivo-home">
    <div className="site-shell profile-page">
      <Link href="/" className="profile-back">Home</Link>
      <h1>My Profile</h1>
      {account.email ? <div className="profile-grid">
        <section className="profile-card" aria-labelledby="profile-details">
          <div className="account-identity">
            <span className="account-avatar"><UserRound aria-hidden="true" /></span>
            <div>
              <h2 id="profile-details">{account.name || "Account details"}</h2>
              <p className="account-email">{account.email}</p>
            </div>
          </div>
          <ProfileForm name={account.name ?? ""} />
        </section>

        <section className="profile-card profile-shortcuts" aria-labelledby="profile-shortcuts">
          <h2 id="profile-shortcuts">Quick links</h2>
          {account.staffRole && <div className="profile-staff">
            <span className="account-role">{adminRoles[account.staffRole]}</span>
            <a className="home-button home-primary" href="/admin"><LayoutDashboard aria-hidden="true" />Admin Dashboard</a>
          </div>}
          <Link href="/account/addresses"><MapPin aria-hidden="true" />Saved addresses</Link>
          <Link href="/account/orders"><PackageCheck aria-hidden="true" />My orders</Link>
          <Link href="/account/support"><Headset aria-hidden="true" />Customer support</Link>
          <Link href="/shop?wishlist=1"><Heart aria-hidden="true" />Favorites</Link>
          <Link href="/cart"><ShoppingCart aria-hidden="true" />Cart</Link>
          <ProfileSignOut />
        </section>
      </div> : <section className="profile-card profile-guest">
        {account.error ? <p role="alert">{account.error}</p> : <p>Sign in to view and edit your profile.</p>}
        <ProfileSignIn />
      </section>}
    </div>
  </main>;
}

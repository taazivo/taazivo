import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Crown, Headset, Heart, House, LayoutGrid, LoaderCircle, Mail, MapPin, Package, Phone, ShoppingCart, Truck, UserRound, Zap } from "lucide-react";
import { accountDetails, profilePhotoPath, profilePhotosBucket, readAccount } from "@/lib/accountProfile";
import { adminRoles } from "@/lib/adminPermissions";
import { customerAccess, readAddresses, readCustomerOrders } from "@/lib/orderData";
import { addressText, orderStatuses, type OrderStatus } from "@/lib/orderModel";
import { money } from "@/lib/storefrontCatalog";
import { ProfileForm, ProfilePhoto, ProfileSignIn } from "./ProfileForms";

export const metadata: Metadata = { title: "My Profile | Taazivo", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const quickLinks = [
  { title: "My Orders", description: "Track and manage your orders", href: "/account/orders", Icon: Package },
  { title: "Saved Addresses", description: "Manage delivery addresses", href: "/account/addresses", Icon: MapPin },
  { title: "Wishlist", description: "Your saved products", href: "/shop?wishlist=1", Icon: Heart },
  { title: "Customer Support", description: "Get help and support", href: "/account/support", Icon: Headset },
  { title: "Cart", description: "View items in your cart", href: "/cart", Icon: ShoppingCart },
];
const orderDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short", day: "numeric", year: "numeric" });

function ProfileHeading({ id, Icon, title, description }: { id: string; Icon: typeof UserRound; title: string; description: string }) {
  return <div className="profile-section-heading">
    <span className="profile-icon"><Icon aria-hidden="true" /></span>
    <div><h2 id={id}>{title}</h2><p>{description}</p></div>
  </div>;
}

function OrderBadge({ status }: { status: OrderStatus }) {
  const Icon = status === "delivered" ? Check : status === "out_for_delivery" ? Truck : LoaderCircle;
  const label = status === "new" ? "Processing" : orderStatuses[status];
  return <span className={`profile-order-status status-${status}`}><Icon aria-hidden="true" />{label}</span>;
}

export default async function AccountPage() {
  const customer = await customerAccess();
  const [account, addresses, recent, photo, payments] = customer ? await Promise.all([
    accountDetails(customer.auth, customer.user),
    readAddresses(customer.auth, customer.userId).limit(1),
    readCustomerOrders(customer.auth, customer.userId, undefined, 3),
    customer.auth.storage.from(profilePhotosBucket).createSignedUrl(profilePhotoPath(customer.userId), 300),
    customer.auth.rpc("taazivo_my_checkouts").limit(3),
  ]) : [await readAccount({ writable: false }), null, null, null, null] as const;

  const defaultAddress = addresses?.data?.find((address) => address.is_default);
  const orders = recent?.data ?? [];
  const slugs = [...new Set(orders.flatMap((order) => order.items?.[0]?.product_slug ? [order.items[0].product_slug] : []))];
  const pictures = customer && slugs.length ? (await customer.auth.from("products")
    .select("slug,product_images(image_url)").in("slug", slugs).order("is_primary", { referencedTable: "product_images", ascending: false })
    .order("sort_order", { referencedTable: "product_images" }).limit(1, { referencedTable: "product_images" })).data : null;
  const productImages = new Map(pictures?.map(({ slug, product_images }) => [slug, product_images[0]?.image_url]));

  return <main className="taazivo-home profile-main">
    <div className="site-shell profile-page profile-overview">
      <nav aria-label="Breadcrumb" className="profile-breadcrumb"><Link href="/" className="profile-back">Home</Link><ChevronRight aria-hidden="true" /><span aria-current="page">My Profile</span></nav>
      <header className="profile-page-heading"><h1>My Profile</h1><p>Manage your account, addresses, orders, and preferences in one place.</p></header>

      {account.email ? <div className="profile-overview-grid">
        <div className="profile-column">
          <section className="profile-card profile-leaf-panel" aria-labelledby="profile-details">
            <ProfileHeading id="profile-details" Icon={UserRound} title="Account details" description="Update your personal information and contact details." />
            <div className="profile-identity">
              <ProfilePhoto photo={photo?.data?.signedUrl} />
              <div className="profile-identity-copy">
                <strong>{account.name || "Taazivo account"}</strong>
                <p><Mail aria-hidden="true" />{account.email}</p>
                {account.phone && <p><Phone aria-hidden="true" />{account.phone}</p>}
              </div>
            </div>
            <ProfileForm name={account.name ?? ""} phone={account.phone ?? ""} />
          </section>

          <section className="profile-card profile-leaf-panel" aria-labelledby="profile-address">
            <ProfileHeading id="profile-address" Icon={MapPin} title="Default delivery address" description="Your primary address for faster checkout." />
            <div className="profile-default-address">
              <House aria-hidden="true" />
              {defaultAddress ? <><div><strong>{defaultAddress.kind}</strong><p>{addressText(defaultAddress)}</p></div>
                <span className="account-role"><Check aria-hidden="true" />Default</span></> :
                <p>{addresses?.error ? "Your address could not be loaded." : "You haven’t set a default delivery address yet."}</p>}
            </div>
            <Link className="storefront-button storefront-outline profile-address-link" href="/account/addresses"><MapPin aria-hidden="true" />Manage addresses</Link>
          </section>
        </div>

        <div className="profile-column">
          <section className="profile-card" aria-labelledby="profile-shortcuts">
            <div className="profile-section-top">
              <ProfileHeading id="profile-shortcuts" Icon={Zap} title="Quick actions" description="Access your key account features quickly." />
              {account.staffRole && <span className="account-role"><Crown aria-hidden="true" />{adminRoles[account.staffRole]}</span>}
            </div>
            {account.staffRole && <a className="profile-admin-link storefront-solid" href="/admin"><LayoutGrid aria-hidden="true" />Admin Dashboard<ArrowRight aria-hidden="true" /></a>}
            <div className="profile-action-grid">
              {quickLinks.map(({ title, description, href, Icon }) => <Link key={href} href={href} className="profile-action">
                <span className="profile-icon"><Icon aria-hidden="true" /></span>
                <span><strong>{title}</strong><small>{description}</small></span><ChevronRight aria-hidden="true" />
              </Link>)}
            </div>
          </section>

          <section className="profile-card" aria-labelledby="profile-orders">
            <div className="profile-section-top">
              <ProfileHeading id="profile-orders" Icon={Package} title="Recent orders" description="Your latest orders at a glance." />
              <Link href="/account/orders" className="profile-orders-link">View all orders<ArrowRight aria-hidden="true" /></Link>
            </div>
            {payments?.data?.map((entry:{id:string,state:string,total_paise:number})=>
              <Link key={entry.id} className="profile-order" href={`/checkout/pay/${entry.id}`}>
                <Package aria-hidden="true"/><span className="profile-order-copy"><strong>{entry.state}</strong><small>Checkout #{entry.id.slice(0,8)} · ₹{money(entry.total_paise/100)}</small></span><ChevronRight/>
              </Link>)}
            {orders.length ? <div className="profile-order-list">{orders.map((order) => {
              const itemCount = order.items?.reduce((total, item) => total + item.quantity, 0) ?? 0;
              const image = productImages.get(order.items?.[0]?.product_slug ?? "");
              return <Link href={`/account/orders/${order.id}`} className="profile-order" key={order.id}>
                <span className="profile-order-image">{image ? <img src={image} alt="" width={76} height={54} /> : <Package aria-hidden="true" />}</span>
                <span className="profile-order-copy"><strong>Order #{order.order_number}</strong>
                  <small>{orderDate.format(new Date(order.created_at))} · {itemCount} {itemCount === 1 ? "item" : "items"} · ₹{money(order.total_paise / 100)}</small></span>
                <OrderBadge status={order.status} /><ChevronRight aria-hidden="true" />
              </Link>;
            })}</div> : <div className="profile-orders-empty">
              <p role={recent?.error ? "alert" : undefined}>{recent?.error ? "Your orders could not be loaded." : "You haven’t placed an order yet."}</p>
              {!recent?.error && <Link href="/shop" className="profile-back">Shop fresh produce</Link>}
            </div>}
          </section>
        </div>
      </div> : <section className="profile-card profile-guest">
        {account.error ? <p role="alert">{account.error}</p> : <p>Sign in to view and edit your profile.</p>}
        <ProfileSignIn />
      </section>}
    </div>
  </main>;
}

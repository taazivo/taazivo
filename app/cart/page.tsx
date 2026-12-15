"use client";

import { StoreLoader } from "@/components/StoreLoader";

import { NavigationLink as Link } from "@/components/NavigationLink";

import { useMemo } from "react";
import { ArrowLeft, ArrowRight, Clock3, House, Leaf, Truck, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useStore } from "@/components/StoreProvider";
import { useStorefrontCatalog } from "@/components/useStorefrontCatalog";
import { gramsInUnit, money, selectedPack } from "@/lib/storefrontCatalog";
import "./cart.css";

export default function CartPage() {
  const { cart, cartCount, setQuantity, removeCartItems } = useStore();
  const { items, loading, error } = useStorefrontCatalog();
  const products = useMemo(() => Object.fromEntries(items.map((item) => [item.id, item])), [items]);

  const lines = useMemo(() => Object.entries(cart).flatMap(([key, quantity]) => {
    const [productId, option] = key.split(":");
    const product = products[productId];
    if (!product) return [];
    const grams = option ? gramsInUnit(option) : null;
    const pack = option ? product.packs.find((entry) => entry.id === option || entry.label === option || (grams !== null && entry.grams === grams))
      : selectedPack(product);
    return pack?.available ? [{ key, quantity: Math.max(pack.minimum, Math.min(pack.maximum, quantity)), product, pack }] : [];
  }), [cart, products]);

  const missing = Object.keys(cart).filter((key) => !lines.some((line) => line.key === key));
  const saleCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.pack.price * line.quantity, 0);

  return (
    <main className="cart-page">
      {loading && cartCount > 0 && <StoreLoader label="Loading your cart" />}
      <section className="cart-content container">
        <div className="cart-title">
          <Link className="cart-back" href="/shop">
            <House size={18} /><ArrowLeft size={19} /> Continue Shopping
          </Link>
          <h1>
            Your Cart <small>{cartCount} {cartCount === 1 ? "Item" : "Items"}</small>
          </h1>
          {cartCount > 0 && <p>Review your items and proceed to checkout.</p>}
          <div className="cart-art" aria-hidden="true">
            <img src="/images/taazivo/account/produce-basket.webp" alt="" />
          </div>
        </div>
        {!loading && !error && missing.length > 0 && <div className="cart-empty" role="status">
          <p>{missing.length} {missing.length === 1 ? "pack is" : "packs are"} no longer available.</p>
          <button className="btn primary" type="button" onClick={() => removeCartItems(missing)}>Remove unavailable packs</button>
        </div>}
        {cartCount > 0 && (loading || error) ? (
          <div className="cart-empty" role="status">{loading ? "Loading your basket…" : "Your basket prices are temporarily unavailable."}</div>
        ) : !lines.length ? (
          <div className="cart-empty">
            <ShoppingBag size={42} />
            <h2>Your basket is empty</h2>
            <p>Browse today’s fresh produce and add something you love.</p>
            <Link className="btn primary" href="/shop">
              Shop Fresh <ArrowLeft size={18} />
            </Link>
          </div>
        ) : (
          <div className="cart-layout">
            <div className="cart-lines">
              {lines.map((line) => (
                <article className="cart-line" key={line.key}>
                  <img
                    src={line.product.image}
                    alt={line.product.name}
                    onError={(e) => {
                      if (line.product.fallbackImage && e.currentTarget.getAttribute("src") !== line.product.fallbackImage) {
                        e.currentTarget.src = line.product.fallbackImage;
                      }
                    }}
                  />
                  <div className="cart-line-info">
                    <small>{line.pack.label}</small>
                    <h2>{line.product.name}</h2>
                    <b>
                      ₹{money(line.pack.price)}
                    </b>
                  </div>
                  <div className="cart-quantity">
                    <button
                      aria-label="Decrease quantity"
                      disabled={line.quantity <= line.pack.minimum}
                      onClick={() => setQuantity(line.key, line.quantity - 1)}
                    >
                      <Minus size={16} />
                    </button>
                    <span>{line.quantity}</span>
                    <button
                      aria-label="Increase quantity"
                      disabled={line.quantity >= line.pack.maximum}
                      onClick={() => setQuantity(line.key, line.quantity + 1)}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <strong className="line-total">₹{money(line.pack.price * line.quantity)}</strong>
                  <button
                    className="remove-line"
                    aria-label={`Remove ${line.product.name}`}
                    onClick={() => setQuantity(line.key, 0)}
                  >
                    <Trash2 size={18} />
                  </button>
                </article>
              ))}
            </div>
            <aside className="cart-summary">
              <h2>Order Summary</h2>
              <div>
                <span>Subtotal ({saleCount} {saleCount === 1 ? "item" : "items"})</span>
                <b>₹{money(subtotal)}</b>
              </div>
              <div>
                <span>Delivery</span>
                <b>Shown at checkout</b>
              </div>
              <hr />
              <div className="summary-total" aria-live="polite">
                <b>Total</b>
                <strong>₹{money(subtotal)}</strong>
              </div>
              <p>Delivery date is confirmed after you enter your PIN code.</p>
              <Link className="btn primary" href="/checkout">Continue to checkout <ArrowRight size={21} /></Link>
            </aside>
            <ul className="cart-benefits" aria-label="Shopping benefits">
              <li><Clock3 /><span><b>Order by 10 PM</b><span> for next-day delivery</span></span></li>
              <li><Truck /><span><b>Farm-fresh</b> <span className="cart-farm-desktop">fruits &amp; vegetables</span><span className="cart-farm-mobile">produce</span></span></li>
              <li><Leaf /><span><b>Market-linked</b> pricing</span></li>
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}

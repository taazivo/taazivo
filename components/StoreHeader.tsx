"use client";

import { useState } from "react";
import {
  ChevronDown,
  Heart,
  MapPin,
  Menu,
  Search,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useStore } from "@/components/StoreProvider";
import { TaazivoLogo } from "@/components/TaazivoIllustrations";

export function StoreHeader({ active }: { active?: string }) {
  const { cartCount } = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pincode, setPincode] = useState("110001");
  const [pincodeInput, setPincodeInput] = useState("110001");
  const [deliveryChecked, setDeliveryChecked] = useState(true);

  const links = [
    ["Home", "/"],
    ["Shop", "/shop"],
    ["Categories", "/categories/vegetables"],
    ["Price Tracker", "/price-tracker"],
    ["Our Farmers", "/farmers"],
    ["Contact", "#footer"],
  ];

  return (
    <>
      <header className="header">
        <Link className="logo-link" href="/">
          <TaazivoLogo />
        </Link>
        <nav>
          {links.map(([label, href]) => (
            <Link key={label} href={href} className={active === label ? "active" : ""}>
              {label}
              {label === "Categories" && <ChevronDown size={15} />}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="deliver-pill"
            type="button"
            onClick={() => setDeliveryOpen(true)}
            aria-label="Change delivery pincode"
          >
            <MapPin />
            <span>Deliver to {pincode}</span>
            <ChevronDown size={14} />
          </button>
          <button type="button" aria-label="Search" onClick={() => setSearchOpen(true)}>
            <Search />
          </button>
          <Link href="/cart" aria-label="Account">
            <UserRound />
          </Link>
          <Link href="/shop?wishlist=1" aria-label="Wishlist">
            <Heart />
          </Link>
          <Link aria-label="Cart" className="cart-icon" href="/cart">
            <ShoppingCart />
            <i>{cartCount}</i>
          </Link>
          <button
            type="button"
            className="mobile-menu"
            aria-label="Menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            <Menu />
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <nav className="mobile-drawer">
          {links.map(([label, href]) => (
            <Link key={label} href={href} onClick={() => setMobileMenuOpen(false)}>
              {label}
            </Link>
          ))}
        </nav>
      )}

      {searchOpen && (
        <div className="modal-backdrop" onClick={() => setSearchOpen(false)}>
          <div className="search-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              aria-label="Close"
              onClick={() => setSearchOpen(false)}
            >
              <X />
            </button>
            <h2>Find fresh produce</h2>
            <div className="modal-input-wrap">
              <Search size={19} />
              <input
                autoFocus
                placeholder="Search fruits, vegetables..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && query.trim()) {
                    window.location.href = `/shop?search=${encodeURIComponent(query)}`;
                  }
                }}
              />
            </div>
            {query && (
              <button
                type="button"
                className="search-submit"
                onClick={() => {
                  window.location.href = `/shop?search=${encodeURIComponent(query)}`;
                }}
              >
                Search produce
              </button>
            )}
          </div>
        </div>
      )}

      {deliveryOpen && (
        <div className="modal-backdrop" onClick={() => setDeliveryOpen(false)}>
          <div className="search-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              aria-label="Close"
              onClick={() => setDeliveryOpen(false)}
            >
              <X />
            </button>
            <h2>Check next-day delivery</h2>
            <div className="modal-input-wrap">
              <MapPin size={19} color="#197d13" />
              <input
                autoFocus
                maxLength={6}
                placeholder="Enter 6-digit pincode (e.g. 110001)"
                value={pincodeInput}
                onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <button
              type="button"
              className="search-submit"
              onClick={() => {
                if (pincodeInput.length === 6) {
                  setPincode(pincodeInput);
                  setDeliveryChecked(true);
                }
              }}
            >
              Check availability
            </button>
            {deliveryChecked && pincode && (
              <div className="delivery-status">
                Next-day morning delivery is available for pincode {pincode}. Order before 10 PM!
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

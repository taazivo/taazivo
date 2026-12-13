"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Facebook, Instagram, Linkedin, Mail, MapPin, Phone, Youtube } from "lucide-react";
import { StorefrontBrand } from "@/components/StorefrontParts";

const socials = [
  { Icon: Instagram, label: "Instagram" },
  { Icon: Facebook, label: "Facebook" },
  { Icon: Youtube, label: "YouTube" },
  { Icon: Linkedin, label: "LinkedIn" },
];

export function StorefrontFooter({
  description = "Fresh fruits and vegetables from trusted farmers, delivered to your doorstep with care.",
  onDelivery,
}: { description?: string; onDelivery: () => void }) {
  return (
      <footer id="footer" className="home-footer">
        <div className="home-shell">
          <div className="home-footer-grid">
            <div className="home-footer-intro">
              <a href="/" aria-label="Taazivo home"><StorefrontBrand /></a>
              <p>{description}</p>
              <div className="home-social">
                {socials.map(({ Icon, label }) => (
                  <a href="#footer" aria-label={label} key={label}><Icon /></a>
                ))}
              </div>
            </div>
            <FooterGroup title="Shop"><a href="/shop">All Products</a><a href="/categories/fruits">Fruits</a><a href="/categories/vegetables">Vegetables</a><a href="/categories/seasonal-picks">Seasonal Picks</a><a href="/shop?deals=1">Today’s Deals</a></FooterGroup>
            <FooterGroup title="Company"><a href="/#farmers">About Us</a><a href="/farmers">Our Farmers</a><a href="/farmers#how-we-work">Sustainability</a><a href="#footer">Careers</a><a href="#footer">Blog</a></FooterGroup>
            <FooterGroup title="Help"><a href="/farmers#sourcing-faq">FAQs</a><button type="button" onClick={onDelivery}>Delivery &amp; Returns</button><a href="#footer">Replace an Item</a><a href="/cart">Track Your Order</a><a href="/price-tracker">Price Tracker</a></FooterGroup>
            <FooterGroup title="Contact" className="home-contact"><a href="mailto:support@taazivo.in"><Mail />support@taazivo.in</a><a href="tel:+919876543210"><Phone />+91 98765 43210</a><span><MapPin />Bengaluru, Karnataka</span></FooterGroup>
          </div>
          <div className="home-footer-bottom"><span>© 2025 Taazivo. All rights reserved.</span><div><a href="#footer">Privacy Policy</a><a href="#footer">Terms of Use</a><a href="#footer">Refund Policy</a></div></div>
        </div>
        <svg className="home-footer-wave" viewBox="0 0 1400 78" preserveAspectRatio="none" aria-hidden="true"><path fill="#edf7d4" d="M0 20Q55 0 108 45T225 61Q296 42 350 52T455 44Q540 0 636 43T830 67Q895 80 973 59T1115 48Q1170 42 1240 56T1400 12V78H0Z" /><path fill="#d9edb8" d="M0 55Q40 47 100 71T211 78H1200Q1255 57 1304 66T1400 38V78H0Z" /></svg>
      </footer>

  );
}

function FooterGroup({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  return <div className={`home-footer-group ${className}`}>
    <h3>{title}</h3>
    <button className="home-footer-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {title}<ChevronDown />
    </button>
    <div className={expanded ? "home-footer-links is-expanded" : "home-footer-links"}>{children}</div>
  </div>;
}


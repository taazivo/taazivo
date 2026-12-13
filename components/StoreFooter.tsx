import Link from "next/link";
import { Facebook, Instagram, Linkedin, Mail, MapPin, Phone, Youtube } from "lucide-react";
import { TaazivoLogo } from "@/components/TaazivoIllustrations";

export function StoreFooter() {
  return (
    <div className="footer-outer">
      <footer id="footer" className="footer container">
        <div className="footer-main">
          <div>
            <Link className="logo-link" href="/">
              <TaazivoLogo size="lg" />
            </Link>
            <p>
              Fresh, natural fruits and vegetables direct from trusted farms to your home, with
              fair, market-linked prices.
            </p>
            <div className="social">
              <a href="#footer" aria-label="Instagram">
                <Instagram size={16} />
              </a>
              <a href="#footer" aria-label="Facebook">
                <Facebook size={16} />
              </a>
              <a href="#footer" aria-label="YouTube">
                <Youtube size={16} />
              </a>
              <a href="#footer" aria-label="LinkedIn">
                <Linkedin size={16} />
              </a>
            </div>
          </div>

          <div>
            <h3>Shop</h3>
            <Link href="/categories/fruits">Fruits</Link>
            <Link href="/categories/vegetables">Vegetables</Link>
            <Link href="/categories/leafy-greens">Leafy Greens</Link>
            <Link href="/categories/seasonal-picks">Seasonal Picks</Link>
            <Link href="/categories/farm-boxes">Farm Boxes</Link>
          </div>

          <div>
            <h3>Company</h3>
            <Link href="/farmers">Our Farmers</Link>
            <Link href="/farmers">About Taazivo</Link>
            <Link href="/farmers#how-we-work">Sustainability</Link>
            <Link href="#footer">Careers</Link>
          </div>

          <div>
            <h3>Help</h3>
            <Link href="/cart">Delivery &amp; Tracking</Link>
            <Link href="#footer">Returns &amp; Replacement</Link>
            <Link href="/shop">Subscriptions</Link>
            <Link href="#footer">Contact Support</Link>
          </div>

          <div>
            <h3>Contact</h3>
            <a href="tel:+919876543210">
              <Phone size={16} className="footer-contact-icon" /> +91 98765 43210
            </a>
            <a href="mailto:support@taazivo.in">
              <Mail size={16} className="footer-contact-icon" /> support@taazivo.in
            </a>
            <a href="#footer">
              <MapPin size={16} className="footer-contact-icon" /> Bengaluru, Karnataka
            </a>
          </div>
        </div>

        <div className="copyright">
          <span>© 2025 Taazivo. All rights reserved.</span>
          <span className="footer-links-inline">
            <a href="#footer">Privacy Policy</a>
            <span>|</span>
            <a href="#footer">Terms of Use</a>
            <span>|</span>
            <a href="#footer">Refund Policy</a>
          </span>
        </div>
      </footer>

      <svg
        className="footer-wave"
        viewBox="0 0 1440 44"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 24C240 4 480 40 720 22C960 4 1200 36 1440 16V44H0V24Z"
          fill="#e5f3ba"
          opacity="0.7"
        />
      </svg>
    </div>
  );
}

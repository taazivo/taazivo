import { CmsOptionalActions, CmsOptionalLabel, CmsSlotText, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import type { Metadata } from "next";
import { Headphones, Leaf, Mail, MapPin, Phone } from "lucide-react";
import { SiteLogo } from "@/components/SiteLogo";
import { ContactForm } from "./ContactForm";
import { validPin } from "@/lib/orderModel";
import "../company.css";

export const metadata: Metadata = {
  title: "Contact Us | Taazivo",
  description: "Contact Taazivo for produce, delivery, and order support.",
};
const topics: Record<string, string> = {
  careers: "Careers enquiry",
  replacement: "Replace an item",
  returns: "Refund or return",
  "delivery-waitlist": "Join the delivery waitlist",
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string | string[]; pin?: string | string[] }> }) {
  const { topic, pin } = await searchParams;
  const selectedTopic = typeof topic === "string" && Object.hasOwn(topics, topic) ? topics[topic] : "";
  const subject = topic === "delivery-waitlist" && typeof pin === "string" && validPin(pin) ? `${selectedTopic} (PIN ${pin})` : selectedTopic;

  return <main className="taazivo-home company-page contact-page">
    <section className="company-hero company-contact-hero" aria-labelledby="contact-title">
      <div className="company-hero-art contact-basket-art" aria-hidden="true">
        <Leaf className="contact-leaf contact-leaf-left" />
        <Leaf className="contact-leaf contact-leaf-right" />
        <CmsHeroPhoto page="contact" className="company-hero-photo" src="/images/taazivo/company/contact-basket.webp" />
      </div>
      <div className="site-shell company-hero-inner">
        <div className="company-hero-copy">
          <CmsOptionalLabel page="contact" />
        <h1 id="contact-title"><CmsText page="contact" field="heading">Get in Touch<br />with Taazivo</CmsText></h1>
          <p><CmsText page="contact" field="description">Have a question, suggestion, or need help with your order? We’re here for you!</CmsText></p>
          <CmsOptionalActions page="contact" />
        </div>
      </div>
    </section>

    <div className="site-shell contact-sections">
      <div className="contact-grid">
        <address className="contact-methods" aria-label="Contact information">
          <div><span className="contact-method-icon"><Phone aria-hidden="true" /></span>
            <div><h2>Call Us</h2><a href="tel:+919876543210">+91 98765 43210</a><small>Mon – Sat, 9:00 AM – 8:00 PM</small></div>
          </div>
          <div><span className="contact-method-icon"><Mail aria-hidden="true" /></span>
            <div><h2>Email Us</h2><a href="mailto:support@taazivo.in">support@taazivo.in</a><small>We usually reply within 24 hours</small></div>
          </div>
          <div><span className="contact-method-icon"><MapPin aria-hidden="true" /></span>
            <div><h2>Our Location</h2><p>Bengaluru, Karnataka</p><small>Delivery across select areas</small></div>
          </div>
        </address>
        <ContactForm key={subject} topic={subject} />
      </div>

      <section className="contact-order-help" id="delivery-info" aria-labelledby="order-help-title">
        <div className="contact-help-art" aria-hidden="true">
          <img src="/images/taazivo/categories/farm-box.webp" alt="" loading="lazy" />
          <SiteLogo className="contact-box-logo" />
        </div>
        <div className="contact-order-copy">
          <Headphones aria-hidden="true" />
          <div><h2 id="order-help-title"><CmsSlotText page="contact" slot="order-help-heading">Need Help with Your Order?</CmsSlotText></h2>
            <p>For order-related queries, please share your order ID while contacting us for faster support.</p>
            <p className="contact-delivery-note"><CmsSlotText page="contact" slot="contact-delivery-body">Next-day delivery is available in select areas for orders placed before 10 PM.</CmsSlotText></p>
          </div>
        </div>
      </section>
    </div>
  </main>;
}

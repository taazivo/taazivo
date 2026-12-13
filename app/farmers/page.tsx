"use client";

import { PublicReviews } from "@/components/PublicReviews";
import { CmsAction, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  Apple, ArrowRight, BadgeCheck, CalendarDays, CheckCircle2, ChevronDown, Coins,
  Droplets, Handshake, Headphones, Leaf, MapPin, Package, Phone, Plus, ShieldCheck,
  ShoppingCart, Sprout, Store, Sun, Truck,
  type LucideIcon,
} from "lucide-react";
import { ResponsiveCarousel } from "@/components/ResponsiveCarousel";
import { StorefrontBrand, StorefrontDialog, StorefrontService } from "@/components/StorefrontParts";
import { HeroUnderline } from "@/components/TaazivoIllustrations";
import "../home.css";
import "./farmers.css";

const photos = "/images/taazivo/";
const artwork = photos + "farmers/";

const benefits = [
  { Icon: Leaf, title: "Fresh Daily Sourcing", text: "Produce sourced every day from trusted sources." },
  { Icon: ShieldCheck, title: "Verified Suppliers", text: "Only from quality-checked and reliable suppliers." },
  { Icon: Coins, title: "Fair Pricing", text: "Competitive, market-linked prices for everyday value." },
  { Icon: Truck, title: "Next-Day Delivery", text: "Get fresh produce at your doorstep, as early as next day." },
];

type Detail = { Icon: LucideIcon; title: string; text: string };
type PhotoDetail = Detail & { photo: string; href?: string };

const steps: PhotoDetail[] = [
  { Icon: Store, title: "Early Morning Market Sourcing", photo: "market-sourcing", text: "We source fresh produce daily from trusted wholesale mandis and local markets." },
  { Icon: ShieldCheck, title: "Supplier Verification", photo: "supplier-verification", text: "We work with verified suppliers and check for consistent quality, freshness, and safety." },
  { Icon: Sprout, title: "Quality Sorting & Cleaning", photo: "quality-sorting", text: "Produce is carefully sorted, cleaned, and packed to keep it fresh and ready for delivery." },
  { Icon: Truck, title: "Fast Delivery to Homes", photo: "home-delivery", text: "Packed with care and delivered quickly, so you get fresh produce by the next day." },
];

const checks: Detail[] = [
  { Icon: Sprout, title: "Freshness", text: "Produce is crisp, firm, and in good condition." },
  { Icon: Apple, title: "Color & Texture", text: "Natural color and healthy texture for better taste." },
  { Icon: CheckCircle2, title: "Damage-Free Produce", text: "We avoid bruised, rotten, or spoiled items." },
  { Icon: Coins, title: "Fair Market-Linked Pricing", text: "Prices based on current market rates, for everyday value." },
  { Icon: Droplets, title: "Hygiene Handling", text: "Clean, safe, and careful handling at every step." },
];

const promises: PhotoDetail[] = [
  { Icon: Handshake, title: "Transparency in Sourcing", photo: "mandi-partners", text: "We are honest about where our produce comes from: trusted mandis, local markets, and verified suppliers." },
  { Icon: Leaf, title: "Focus on Freshness", photo: "fresh-tomatoes", text: "We source daily and select fresh, seasonal produce to help you bring better food to your table." },
  { Icon: Sprout, title: "Building Farm Connections", photo: "growing-fields", text: "We are building stronger, long-term relationships with farmers so we can source more directly from farms over time." },
];

const network: PhotoDetail[] = [
  { Icon: Store, title: "Trusted Mandi Partners", photo: "mandi-partners", href: "#how-we-work", text: "We source a wide range of fresh produce from trusted wholesale mandis and local markets for a steady supply." },
  { Icon: BadgeCheck, title: "Verified Produce Suppliers", photo: "verified-produce", href: "#quality-checks", text: "We work with selected suppliers who meet our standards for freshness, safety, and consistency." },
  { Icon: Sprout, title: "Future Farm Partners", photo: "farm-partners", href: "#partner", text: "We are building direct relationships with growers across key growing regions to source more directly over time." },
];

const sourcingAdvantages: Detail[] = [
  { Icon: Leaf, title: "Better Daily Freshness", text: "Sourcing from active mandis and trusted suppliers helps us bring in fresh produce every day." },
  { Icon: Package, title: "Steady Availability", text: "A wider sourcing base supports a steady supply of everyday essentials and seasonal favourites." },
  { Icon: Coins, title: "Fair Market-Linked Pricing", text: "We source at transparent, market-linked rates, helping you get everyday value." },
  { Icon: Sun, title: "Seasonal Flexibility", text: "We can source seasonal produce from the right markets and growing regions as availability changes." },
];

const regionExamples = [
  { name: "Rajasthan", text: "Onions, garlic, and root vegetables known for their good keeping quality.", photo: "rajasthan", mobileArt: "" },
  { name: "Haryana", text: "Leafy greens like spinach, fenugreek (methi), coriander, and other everyday greens.", photo: "haryana", mobileArt: "" },
  { name: "Maharashtra", text: "Seasonal fruit arrivals like mangoes, along with selected vegetables and greens.", mobileText: "Tomatoes, onions & everyday staples", photo: "maharashtra", mobileArt: "tomato.webp" },
  { name: "Local Market Picks", text: "Fresh produce from reliable local markets keeps the mix fresh and diverse.", photo: "local-market", mobileArt: "" },
  { name: "Karnataka", text: "Leafy greens, gourds & seasonal vegetables", photo: "", mobileArt: "category-leafy-greens.webp" },
  { name: "Andhra Pradesh", text: "Chillies, okra & fresh vegetables", photo: "", mobileArt: "category-vegetables.webp" },
  { name: "Seasonal Picks", text: "The best of each season, always fresh", photo: "", mobileArt: "category-seasonal.webp" },
];

const faqs = [
  { Icon: Leaf, question: "Where does Taazivo source its fresh produce from?", answer: "We work with trusted wholesale mandis, local markets, and verified suppliers. We select produce based on season, availability, and quality." },
  { Icon: Handshake, question: "Is Taazivo’s produce directly from farmers?", answer: "Our sourcing currently includes mandis, local markets, and verified suppliers. We are building direct relationships with growers so we can source more directly over time." },
  { Icon: ShieldCheck, question: "How does Taazivo check the quality of produce?", answer: "We check freshness, colour, texture, and visible damage. Produce is sorted, cleaned, and handled carefully during packing." },
  { Icon: Coins, question: "How does pricing work for fresh produce?", answer: "Prices reflect current market rates and can change with season and availability. The Shop shows the current price for each product." },
  { Icon: Truck, question: "What if there is a quality issue with my order?", answer: "Contact support with your order details and the affected item so the team can help with the next step." },
  { Icon: Sprout, question: "Can new farm partners join Taazivo’s network?", answer: "Yes. Farmers, mandi partners, and produce suppliers can use the partnership form below to draft an introduction for our sourcing team." },
];

export default function FarmersPage() {
  const [partnerOpen, setPartnerOpen] = useState(false);

  return <div className="taazivo-home farm-page">
    <StorefrontService />
    <main>
      <section className="farm-hero" aria-labelledby="farm-title">
        <div className="farm-hero-copy home-shell">
          <span className="home-eyebrow"><Sprout /><CmsText page="farmers" field="label">Our Farmers</CmsText></span>
          <h1 id="farm-title"><CmsText page="farmers" field="heading">Our Farmers &amp;<br /><em>Sourcing Network<HeroUnderline /></em></CmsText></h1>
          <p><CmsText page="farmers" field="description">We bring you fresh fruits and vegetables every day by sourcing from trusted wholesale mandis, local markets, and verified suppliers, while also building stronger, long-term relationships with farmers over time.</CmsText></p>
          <div className="farm-hero-photo"><CmsHeroPhoto page="farmers" src={artwork + "hero.webp"} alt="Three people standing in a vegetable field with a basket of fresh produce" /></div>
          <div className="farm-actions">
            <CmsAction page="farmers" className="home-button home-primary" href="/shop"><ShoppingCart />Shop Fresh Now<ArrowRight /></CmsAction>
            <CmsAction page="farmers" variant="secondary" className="home-button home-secondary" href="/categories">Explore Categories<ArrowRight /></CmsAction>
          </div>
        </div>
      </section>

      <section className="farm-benefits home-wide" aria-label="How we source and deliver">
        {benefits.map(({ Icon, title, text }) => <div key={title}><Icon /><div><h2>{title}</h2><p>{text}</p></div></div>)}
      </section>

      <div className="farm-content home-shell">
        <section className="farm-process" id="how-we-work">
          <SectionHeading title={<>How We Source <em>Fresh Produce</em></>} text="A simple, transparent process to get fresh, quality fruits and vegetables to your home." />
          <ol className="farm-card-grid farm-process-grid">
            {steps.map((step, index) => <li key={step.title}>
              <PhotoCard detail={step} index={index + 1} />
              {index < steps.length - 1 && <span className="farm-step-arrow" aria-hidden="true"><ArrowRight /></span>}
            </li>)}
          </ol>
        </section>

        <section className="farm-quality" id="quality-checks">
          <SectionHeading title={<>What We Check <em>Every Day</em></>} text="Every batch of fruits and vegetables goes through quality checks so you get fresh and reliable produce." />
          <ResponsiveCarousel label="Quality checks" trackClassName="farm-quality-grid">{checks.map((check) => <InfoCard detail={check} key={check.title} />)}</ResponsiveCarousel>
        </section>

        <section className="farm-promise">
          <SectionHeading title={<>Our <em>Sourcing Promise</em></>} text="A clear commitment to quality, transparency, and a stronger connection with farmers over time." />
          <div className="farm-card-grid farm-three">{promises.map((promise) => <PhotoCard detail={promise} key={promise.title} />)}</div>
        </section>

        <section className="farm-network" id="featured-farmers">
          <SectionHeading title={<>Meet Our <em>Growing Network</em></>} text="We work with a trusted mix of wholesale mandis, local markets, and verified suppliers today, while gradually building stronger, long-term relationships directly with farmers." />
          <div className="farm-card-grid farm-three">{network.map((partner) => <PhotoCard detail={partner} key={partner.title} />)}</div>
        </section>

        <section className="farm-advantages">
          <SectionHeading title={<>Why This <em>Sourcing Model Works</em></>} text="A practical, transparent approach that helps us bring you fresh, quality produce every day." />
          <ResponsiveCarousel label="Sourcing benefits" trackClassName="farm-advantages-grid">{sourcingAdvantages.map((advantage) => <InfoCard detail={advantage} key={advantage.title} />)}</ResponsiveCarousel>
        </section>

        <section className="farm-regions">
          <SectionHeading title={<>Regions &amp; <em>Seasonal Sourcing</em></>} text="We bring fresh produce from key growing regions across India and local markets, based on season, availability, and quality." />
          <div className="farm-region-grid">
            {regionExamples.map(({ name, text, photo, mobileArt, mobileText }) => {
              const Pin = name === "Seasonal Picks" ? CalendarDays : MapPin;
              return <article className={`farm-region${photo ? "" : " farm-mobile-only"}${mobileArt ? "" : " farm-desktop-only"}`} key={name}>
                {photo && <img className="farm-region-photo" src={artwork + photo + ".webp"} alt="" loading="lazy" />}
                <div><h3><Pin />{name}</h3>
                  <p className={mobileText ? "farm-desktop-only" : undefined}>{text}</p>
                  {mobileText && <p className="farm-mobile-only">{mobileText}</p>}
                </div>
                {mobileArt && <img className="farm-region-produce" src={photos + "home/" + mobileArt} alt="" loading="lazy" />}
              </article>;
            })}
          </div>
        </section>

        <section className="farm-reviews">
          <SectionHeading title={<><span className="farm-desktop-only">Voices <em>of Trust</em></span><span className="farm-mobile-only">Why Families <em>Trust Taazivo</em></span></>} text="Hear what customers say about the freshness, quality, and consistency of Taazivo’s produce." />
          <PublicReviews variant="farm" />
        </section>

        <section className="farm-faq" id="sourcing-faq">
          <SectionHeading title={<>Questions About <em>Our Sourcing</em></>} text="Quick answers to common questions about our sourcing, suppliers, and produce." />
          <div className="farm-accordion">
            {faqs.map(({ Icon, question, answer }) => <details key={question}>
              <summary><Icon className="farm-faq-icon" /><span>{question}</span><Plus className="farm-faq-plus" /><ChevronDown className="farm-faq-chevron" /></summary>
              <p>{answer}</p>
            </details>)}
          </div>
        </section>

        <section className="farm-partner" id="partner">
          <div className="farm-partner-photo"><img src={artwork + "partner-crate.webp"} alt="" loading="lazy" /><span aria-hidden="true"><StorefrontBrand /></span></div>
          <div className="farm-partner-copy">
            <h2>Are You a <em>Farmer or Supplier?</em></h2>
            <p>If you’re a farmer, grower, mandi partner, or produce supplier, we’d love to hear from you. We are open to building reliable, long-term sourcing relationships.</p>
            <div className="farm-actions">
              <button type="button" className="home-button home-primary" onClick={() => setPartnerOpen(true)}><Handshake />Partner With Taazivo<ArrowRight /></button>
              <a className="home-button home-secondary" href="mailto:support@taazivo.in"><Phone />Contact Us<ArrowRight /></a>
            </div>
          </div>
        </section>
      </div>

      <section className="home-shop-banner home-wide farm-banner">
        <h2><span className="farm-desktop-only">Fresh Produce, From Trusted Sources Today,<br /> and Closer to Farms Tomorrow.</span><span className="farm-mobile-only">Bring Farm-Fresh Goodness Home Today!</span></h2>
        <div><a className="home-pill home-white" href="/shop"><ShoppingCart />Shop Fresh Now<ArrowRight /></a>
          <a className="home-pill home-on-green farm-mobile-only" href="mailto:support@taazivo.in"><Headphones />Contact Us</a></div>
      </section>
    </main>

    {partnerOpen && <PartnerDialog onClose={() => setPartnerOpen(false)} />}
  </div>;
}

function SectionHeading({ title, text }: { title: ReactNode; text: string }) {
  return <div className="farm-heading"><h2>{title}</h2><p>{text}</p></div>;
}

function PhotoCard({ detail: { Icon, title, text, photo, href }, index }: { detail: PhotoDetail; index?: number }) {
  return <article className="farm-photo-card">
    <div className="farm-card-photo">
      <img src={artwork + photo + ".webp"} alt="" loading="lazy" />
      {index && <span className="farm-step-number">{index}</span>}
    </div>
    <div className="farm-card-copy"><h3><Icon />{title}</h3><p>{text}</p></div>
    {href && <a href={href} className="farm-network-link" aria-label={`Learn more about ${title}`}><ArrowRight /></a>}
  </article>;
}

function InfoCard({ detail: { Icon, title, text } }: { detail: Detail }) {
  return <article className="farm-info-card"><Icon /><div><h3>{title}</h3><p>{text}</p></div></article>;
}

function PartnerDialog({ onClose }: { onClose: () => void }) {
  const [emailLink, setEmailLink] = useState("");
  function prepareEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const message = `Name: ${fields.get("name")}\nPhone: ${fields.get("phone")}\nRegion: ${fields.get("region")}\n\n${fields.get("details")}`;
    const href = `mailto:support@taazivo.in?subject=${encodeURIComponent("Taazivo sourcing partnership")}&body=${encodeURIComponent(message)}`;
    setEmailLink(href);
    window.location.href = href;
  }

  return <StorefrontDialog title="Partner With Taazivo" onClose={onClose}>
    <p>Enter your details to open a partnership email addressed to our team.</p>
    <form className="farm-partner-form" onSubmit={prepareEmail}>
      <label>Name or farm / business name<input name="name" autoFocus required /></label>
      <label>Phone number<input name="phone" type="tel" autoComplete="tel" required /></label>
      <label>Growing region or market<input name="region" required /></label>
      <label>Produce you supply<textarea name="details" rows={3} /></label>
      <button type="submit" className="home-button home-primary">Open Email Draft<ArrowRight /></button>
    </form>
    {emailLink && <p role="status">If your email app didn’t open, <a href={emailLink}>open the draft again</a>.</p>}
  </StorefrontDialog>;
}

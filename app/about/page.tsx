import type { Metadata } from "next";
import { BadgeCheck, ChevronRight, IndianRupee, Coins, Leaf, Package, ShieldCheck, ShoppingBasket, Sprout, Tractor, Truck } from "lucide-react";
import { CmsOptionalActions, CmsSlotImage, CmsSlotText, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import { SiteLogo } from "@/components/SiteLogo";
import "./about.css";

export const metadata: Metadata = {
  title: "About Us | Taazivo",
  description: "How Taazivo brings fresh produce, market-linked prices, and reliable delivery to everyday shopping.",
};

const promises = [
  { Icon: ShoppingBasket, title: <>Farm Fresh<br />Produce</> },
  { Icon: ShieldCheck, title: <>Quality<br />Checked</> },
  { Icon: Truck, title: <>Next-Day<br />Delivery</> },
];

const steps = [
  { Icon: Sprout, photo: "farm-partners", title: "Source Fresh", text: "We choose seasonal produce from growers and local markets." },
  { Icon: Package, photo: "quality-sorting", title: "Pack Carefully", text: "We sort, check and pack your produce with care." },
  { Icon: Truck, photo: "home-delivery", title: "Deliver Next Day", text: "Your order arrives at your door as soon as the next day." },
];

const reasons = [
  { Icon: Coins, title: "Market-Linked Pricing", text: "Compare our prices with local market rates." },
  { Icon: BadgeCheck, title: "Trusted Quality", text: "We check freshness and condition before packing." },
  { Icon: Tractor, title: "Support Farmers", text: "We build lasting relationships with growers." },
  { Icon: Truck, title: "Reliable Delivery", text: "See your delivery date before placing your order." },
];

const benefits = [
  { Icon: ShoppingBasket, title: "Fresh Produce", text: "Handpicked and quality checked." },
  { Icon: Leaf, title: "Daily Selection", text: "Seasonal fruits and vegetables." },
  { Icon: IndianRupee, title: "Fair Prices", text: "Clear, market-linked prices." },
  { Icon: Truck, title: "Fast Delivery", text: "As soon as the next day." },
];

function Highlights({ items, label, strip = false }: { items: typeof reasons; label: string; strip?: boolean }) {
  return <div className={strip ? "about-highlights about-strip" : "about-highlights"} role="list" aria-label={label}>
    {items.map(({ Icon, title, text }) => <div key={title} role="listitem">
      <Icon aria-hidden="true" /><div><h3>{title}</h3><p>{text}</p></div>
    </div>)}
  </div>;
}

export default function AboutPage() {
  return <main className="taazivo-home about-page">
    <section className="about-intro" aria-labelledby="about-title">
      <svg width="0" height="0" aria-hidden="true"><defs>
        <clipPath id="about-curve" clipPathUnits="objectBoundingBox">
          <path d="M.24 0 C-.19 .14 .25 .74 .02 1 H1 V0 Z" />
        </clipPath>
      </defs></svg>
      <div className="about-art" aria-hidden="true">
        <CmsHeroPhoto page="about" className="about-photo" src="/images/taazivo/shop/basket-hero.webp" />
        <SiteLogo className="about-brand" />
      </div>
      <div className="about-lead">
        <div>
          <span className="about-tag"><CmsText page="about" field="label">About Taazivo</CmsText></span>
          <h1 id="about-title"><CmsText page="about" field="heading">Farm Fresh,<br />Every Day at Your<br />Doorstep</CmsText></h1>
          <p><CmsText page="about" field="description">Fresh fruits and vegetables from trusted sources, with quality you can count on and fair, market-linked prices.</CmsText></p>
          <CmsOptionalActions page="about" />
        </div>
        <div className="about-promises">
          {promises.map(({ Icon, title }) => <div key={Icon.displayName}><Icon aria-hidden="true" /><b>{title}</b></div>)}
        </div>
      </div>
    </section>

    <div className="about-content">
      <section className="about-band" id="our-story" aria-labelledby="our-story-title">
        <CmsSlotImage page="about" slot="story" src="/images/taazivo/company/about-story.webp" alt="A farmer looking out over a field at sunrise" />
        <div>
          <h2 id="our-story-title"><CmsSlotText page="about" slot="story-heading">Our Story</CmsSlotText></h2>
          <p><CmsSlotText page="about" slot="story-body">Taazivo started with a simple idea. Buying fresh fruits and vegetables for your family should be as easy as choosing them at the market. You should know what’s in season, how much you’re getting and what it costs.</CmsSlotText></p>
          <p>We bring that market experience to your doorstep. Pick the pack that fits your kitchen, compare prices and follow how they’ve changed over time.</p>
        </div>
      </section>

      <section aria-labelledby="about-process">
        <h2 className="about-heading" id="about-process">How Taazivo Works</h2>
        <div className="about-steps">
          {steps.map(({ Icon, photo, title, text }, index) => <article key={photo}>
            <img src={`/images/taazivo/farmers/${photo}.webp`} alt="" loading="lazy" />
            <div><Icon aria-hidden="true" /><h3>{title}</h3><p>{text}</p></div>
            {index < steps.length - 1 && <ChevronRight className="about-next" aria-hidden="true" />}
          </article>)}
        </div>
      </section>

      <section aria-labelledby="about-values-title">
        <h2 className="about-heading" id="about-values-title"><CmsSlotText page="about" slot="values-heading">Why Families Choose Taazivo</CmsSlotText></h2>
        <Highlights items={reasons} label="Why choose Taazivo" />
      </section>

      <section className="about-band about-sourcing" aria-labelledby="about-sources">
        <img src="/images/taazivo/farmers/local-market.webp" alt="Fresh vegetables at a local market" loading="lazy" />
        <div>
          <h2 id="about-sources">Sourcing from Trusted<br /> Partners and Local Markets</h2>
          <p>Our produce comes from local mandis, trusted suppliers and a growing network of farmers. What’s ready to harvest changes with the seasons, so we choose from what’s fresh at the market and check each batch before packing your order.</p>
        </div>
      </section>
      <Highlights items={benefits} label="Shopping with Taazivo" strip />
    </div>
  </main>;
}

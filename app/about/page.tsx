import { CmsOptionalActions, CmsSlotImage, CmsSlotText, CmsHeroPhoto, CmsText } from "@/components/WebsiteCms";
import type { Metadata } from "next";
import { Handshake, IndianRupee, Leaf, ShieldCheck, Sprout, Truck, Users } from "lucide-react";
import { SiteLogo } from "@/components/SiteLogo";
import "../company.css";

export const metadata: Metadata = {
  title: "About Us | Taazivo",
  description: "How Taazivo brings fresh produce, market-linked prices, and reliable delivery to everyday shopping.",
};

const promises = [
  { Icon: Sprout, title: <>Farm Fresh<br />Produce</> },
  { Icon: ShieldCheck, title: <>Quality<br />Checked</> },
  { Icon: Truck, title: <>Next-Day<br />Delivery</> },
  { Icon: IndianRupee, title: <>Market-Linked<br />Prices</> },
];

const values = [
  { Icon: Leaf, title: "Freshness First", description: "Fresh, seasonal produce selected for everyday meals." },
  { Icon: Users, title: "Support Farmers", description: "Building lasting relationships with growers and local farms." },
  { Icon: Handshake, title: "Trust & Transparency", description: "Honest quality, fair pricing, and a reliable delivery experience." },
];

export default function AboutPage() {
  return <main className="taazivo-home company-page about-page">
    <section className="company-hero company-about-hero" aria-labelledby="about-title">
      <div className="company-hero-art" aria-hidden="true">
        <CmsHeroPhoto page="about" className="company-hero-photo" src="/images/taazivo/company/about-hero.webp" />
        <SiteLogo className="about-crate-logo" />
      </div>
      <div className="site-shell company-hero-inner">
        <div className="company-hero-copy">
          <p className="company-kicker"><CmsText page="about" field="label">About Taazivo</CmsText></p>
          <CmsOptionalActions page="about" />
          <h1 id="about-title"><CmsText page="about" field="heading">Farm Fresh,<br />Everyday at Your<br />Doorstep</CmsText></h1>
          <p><CmsText page="about" field="description">Taazivo brings you fresh fruits and vegetables from trusted sources, with everyday quality and fair, market-linked prices.</CmsText></p>
        </div>
      </div>
    </section>

    <div className="site-shell about-sections">
      <section className="about-benefits" aria-label="The Taazivo promise">
        {promises.map(({ Icon, title }, index) => <div key={index}><Icon aria-hidden="true" /><b>{title}</b></div>)}
      </section>
      <section className="about-story" id="our-story" aria-labelledby="our-story-title">
        <CmsSlotImage page="about" slot="story" src="/images/taazivo/company/about-story.webp" alt="A farmer looking out over a field at sunrise" />
        <div>
          <h2 className="company-kicker" id="our-story-title"><CmsSlotText page="about" slot="story-heading">Our Story</CmsSlotText></h2>
          <p><CmsSlotText page="about" slot="story-body">Taazivo started with a simple idea: make fresh, trustworthy fruits and vegetables accessible to every home. We source from trusted markets and verified suppliers while building direct relationships with growers, so shoppers can find quality produce at fair prices.</CmsSlotText></p>
        </div>
      </section>
      <section className="about-values" aria-labelledby="about-values-title">
        <h2 id="about-values-title"><CmsSlotText page="about" slot="values-heading">What We Believe In</CmsSlotText></h2>
        <div>
          {values.map(({ Icon, title, description }) => <article key={title}>
            <Icon aria-hidden="true" /><h3>{title}</h3><p>{description}</p>
          </article>)}
        </div>
      </section>
    </div>
  </main>;
}

"use client";

import { Send } from "lucide-react";
import { Phase6Form } from "@/components/Phase6Form";
import { openTicket } from "@/app/phase6Actions";

export function ContactForm({ topic }: { topic: string }) {
  return <section className="contact-form-card" id="contact-form" aria-labelledby="contact-form-title">
    <h2 id="contact-form-title">Send Us a Message</h2>
    <Phase6Form action={openTicket} requestKey showId label={<><Send aria-hidden="true" />Send Message</>}>
      <input autoComplete="name" name="name" aria-label="Your name" placeholder="Your Name *" required maxLength={100} />
      <input autoComplete="tel" name="phone" type="tel" aria-label="Phone number" placeholder="Phone Number *" required maxLength={30} />
      <input autoComplete="email" name="email" type="email" aria-label="Email address" placeholder="Email Address *" required maxLength={180} />
      {topic.startsWith("Join the delivery waitlist (PIN ") ? <>
      <input type="hidden" name="waitlist" value={topic}/>
      <input name="message" aria-label="Locality or society" placeholder="Locality or society *" required maxLength={100}/>
      </> : <textarea name="message" rows={4} aria-label="Your message" placeholder="Your Message *" defaultValue={topic ? `${topic}: ` : ""} required minLength={5} maxLength={1400} />}
    </Phase6Form>
  </section>;
}

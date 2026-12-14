import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { SiteLogo } from "@/components/SiteLogo";
import { readAdminAccess } from "@/lib/adminData";
import { AdminLoginForm } from "../AdminForms";

export const metadata: Metadata = { title: "Staff sign-in" };

export default async function AdminLogin() {
  const access = await readAdminAccess();
  const { state } = access;
  if (state === "staff") redirect(access.role === "delivery_agent" ? "/delivery" : "/admin");

  return <div className="admin-staff-layout">
    <aside className="admin-staff-sidebar">
      <Link className="admin-login-logo" href="/" aria-label="Taazivo storefront"><SiteLogo /></Link>
      <b>Staff access</b><p>Sign in to your assigned workspace.</p>
    </aside>
    <div>
      <header className="admin-staff-header">Taazivo / Staff access</header>
      <main className="admin-staff-main">
        <div className="admin-page-heading"><div><h1>Staff sign-in</h1><p>Secure access for the Taazivo team</p></div></div>
        <div className="admin-staff-grid">
          <section className="admin-staff-brand">
            <div><SiteLogo /></div>
            <h2>Your business, in control.</h2>
            <p>Manage produce, prices, orders and deliveries from one workspace.</p>
          </section>
          <section className="admin-card admin-staff-form">
            <h2>Welcome back</h2>
            <p>Use your Taazivo staff account.</p>
            {state === "forbidden" && <p className="admin-error" role="alert">This account has no staff access. Sign in with an authorized account.</p>}
            {state === "unavailable" && <p className="admin-error" role="alert">Staff access is unavailable. Check the admin database setup.</p>}
            <AdminLoginForm />
            <Link className="admin-back" href="/"><ArrowLeft aria-hidden="true" /> Back to storefront</Link>
          </section>
        </div>
      </main>
    </div>
  </div>;
}

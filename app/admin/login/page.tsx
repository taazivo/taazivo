import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";
import { SiteLogo } from "@/components/SiteLogo";
import { readAdminAccess } from "@/lib/adminData";
import { AdminLoginForm } from "../AdminForms";

export const metadata: Metadata = { title: "Staff sign-in" };

export default async function AdminLogin() {
  const access = await readAdminAccess();
  const { state } = access;
  if (state === "staff") redirect(access.role === "delivery_agent" ? "/delivery" : "/admin");

  return <main className="admin-login">
    <div className="admin-login-card">
      <Link className="admin-login-logo" href="/" aria-label="Taazivo storefront"><SiteLogo /></Link>
      <div className="admin-login-icon"><LockKeyhole aria-hidden="true" /></div>
      <h1>Staff sign-in</h1>
      <p>Use your Taazivo staff account to open the operations dashboard.</p>
      {state === "forbidden" && <p className="admin-error" role="alert">This account has no staff access. Sign in with an authorized account.</p>}
      {state === "unavailable" && <p className="admin-error" role="alert">Staff access is unavailable. Check the admin database setup.</p>}
      <AdminLoginForm />
      <Link className="admin-back" href="/"><ArrowLeft aria-hidden="true" /> Back to the storefront</Link>
    </div>
  </main>;
}

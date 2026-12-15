import Link from "next/link";
import type { Metadata } from "next";
import { Clock3, History } from "lucide-react";
import { notFound } from "next/navigation";
import { canManageSettings } from "@/lib/adminPermissions";
import { readBusinessSettings, requireAdmin } from "@/lib/adminData";
import { indiaDateTime } from "@/lib/adminTime";
import { CutoffForm } from "../../AdminForms";

export const metadata: Metadata = { title: "Business settings" };

type AuditEntry = {
  id: number;
  action: string;
  created_at: string;
  previous_value: { order_cutoff: string; minutes: number };
  new_value: { order_cutoff: string; minutes: number };
};

export default async function BusinessSettingsPage() {
  const { auth, role } = await requireAdmin();
  if (!canManageSettings(role)) notFound();
  const [settings, audit] = await Promise.all([
    readBusinessSettings(auth),
    auth
      .from("taazivo_admin_audit")
      .select("id,action,created_at,previous_value,new_value")
      .in("action", [
        "order_cutoff_updated",
        "payment_review_window",
        "business_profile_updated",
        "merchant_upi_updated",
      ])
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(10)
      .returns<AuditEntry[]>(),
  ]);

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Business settings</h1>
          <p>Set the daily order cutoff for Taazivo operations.</p>
        </div>
      </div>
      <nav className="ops-tabs">
        <Link href="/admin/settings" aria-current="page">
          Business
        </Link>
        <Link href="/admin/payments?view=methods">Payment methods</Link>
        <Link href="/admin/notifications">Notifications</Link>
        <Link href="#history">Activity log</Link>
      </nav>
      <div className="ops-split">
        <section className="admin-card">
          <h2>
            <Clock3 aria-hidden="true" /> Daily order cutoff
          </h2>
          <p>Orders placed before cutoff use the next eligible delivery day.</p>
          {settings ? (
            <CutoffForm
              key={settings.version}
              city={settings.city}
              phone={settings.support_phone}
              email={settings.support_email}
              cutoff={settings.order_cutoff}
              version={settings.version}
              minutes={settings.review_minutes}
            />
          ) : (
            <p role="alert">Settings are unavailable.</p>
          )}
        </section>
        <section className="admin-card catalog-admin-form">
          <h2>Configuration status</h2>
          <p>Business timezone · {settings?.timezone ?? "Unavailable"}</p>
          <p>Payment · Prepaid UPI with bank verification</p>
          <p>Delivery · Approved locality required</p>
          <Link href="/admin/delivery-zones" className="admin-text-link">
            Check delivery areas →
          </Link>
          <Link href="/admin/payments?view=methods" className="admin-text-link">
            Check merchant settings →
          </Link>
          <h2 id="history">
            <History aria-hidden="true" /> Recent changes
          </h2>
          {audit.error ? (
            <p role="alert">Audit history could not be loaded.</p>
          ) : audit.data?.length ? (
            <ol className="admin-history">
              {audit.data.map((entry) => (
                <li key={entry.id}>
                  <b>
                    {entry.action === "order_cutoff_updated"
                      ? `Cutoff changed from ${entry.previous_value.order_cutoff.slice(0, 5)} to ${entry.new_value.order_cutoff.slice(0, 5)} IST`
                      : entry.action === "payment_review_window"
                        ? `Review period changed to ${entry.new_value.minutes} minutes`
                        : entry.action.replaceAll("_", " ")}
                  </b>
                  <time dateTime={entry.created_at}>{indiaDateTime(entry.created_at)} IST</time>
                </li>
              ))}
            </ol>
          ) : (
            <p>No settings changes have been recorded.</p>
          )}
        </section>
      </div>
    </>
  );
}

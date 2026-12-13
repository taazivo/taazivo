import type { Metadata } from "next";
import { Clock3, History } from "lucide-react";
import { notFound } from "next/navigation";
import { canManageSettings } from "@/lib/adminPermissions";
import { readBusinessSettings, requireAdmin } from "@/lib/adminData";
import { indiaDateTime } from "@/lib/adminTime";
import { CutoffForm } from "../../AdminForms";

export const metadata: Metadata = { title: "Business settings" };

type AuditEntry = {
  id: number; created_at: string; previous_value: { order_cutoff: string }; new_value: { order_cutoff: string };
};

export default async function BusinessSettingsPage() {
  const { auth, role } = await requireAdmin();
  if (!canManageSettings(role)) notFound();
  const [settings, audit] = await Promise.all([
    readBusinessSettings(auth),
    auth.from("taazivo_admin_audit").select("id,created_at,previous_value,new_value")
      .eq("action", "order_cutoff_updated").order("created_at", { ascending: false }).order("id", { ascending: false })
      .limit(10).returns<AuditEntry[]>(),
  ]);

  return <>
    <div className="admin-page-heading"><div><h1>Business settings</h1><p>Set the daily order cutoff for Taazivo operations.</p></div></div>
    <div className="admin-overview-grid">
      <section className="admin-card">
        <h2><Clock3 aria-hidden="true" /> Daily order cutoff</h2>
        <p>The overview uses this cutoff. Checkout scheduling will use it when delivery batches are connected.</p>
        {settings ? <CutoffForm cutoff={settings.order_cutoff} version={settings.version} /> : <p role="alert">Settings are unavailable.</p>}
      </section>
      <section className="admin-card">
        <h2><History aria-hidden="true" /> Recent changes</h2>
        {audit.error ? <p role="alert">Audit history could not be loaded.</p>
          : audit.data?.length ? <ol className="admin-history">
            {audit.data.map((entry) => <li key={entry.id}>
              <b>Cutoff changed from {entry.previous_value.order_cutoff.slice(0, 5)} to {entry.new_value.order_cutoff.slice(0, 5)} IST</b>
              <time dateTime={entry.created_at}>{indiaDateTime(entry.created_at)} IST</time>
            </li>)}
          </ol> : <p>No cutoff changes have been recorded.</p>}
      </section>
    </div>
  </>;
}

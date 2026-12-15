import { AreaList } from "./AreaList";
import { readZones, requireOrders } from "@/lib/orderData";
import { canManageSettings } from "@/lib/adminPermissions";
import { DeliveryCoverage } from "../../DeliveryCoverage";
export const metadata = { title: "Delivery areas" };
export default async function DeliveryAreas({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; zone?: string; status?: string }>;
}) {
  const { auth, role } = await requireOrders();
  const filters = await searchParams;
  const owner = canManageSettings(role);
  const [zones, demand] = await Promise.all([
    readZones(auth, true),
    owner
      ? auth
          .from("taazivo_support_messages")
          .select("id", { count: "exact", head: true })
          .eq("kind", "customer")
          .like("body", "Join the delivery waitlist (PIN %")
      : null,
  ]);
  if (zones.error)
    return <p role="alert">Delivery areas could not be loaded.</p>;
  return (
    <>
      <AreaList
        initial={zones.data}
        defaults={filters}
        key={JSON.stringify(filters)}
        owner={owner}
        requests={demand?.count}
      />
      <details className="ops-block">
        <summary>Test an address</summary>
        <DeliveryCoverage />
      </details>
    </>
  );
}

import { AdminMetrics } from "../../OperationSummary";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Package, PackageCheck, Truck } from "lucide-react";
import { isoDay, listStaffOrders, readAgents, readZones, requireOrders, type OrderFilters } from "@/lib/orderData";
import { businessDay } from "@/lib/catalogAdmin";
import { OrderBulkForm } from "../../OrderForms";
import { OrderTable } from "../../OrderTable";
import { OrderFilterBar } from "./OrderFilterBar";

export const metadata = { title: "Orders" };

const statusTabs = [
  ["", "All orders"],
  ["new", "On hold"],
  ["confirmed", "Confirmed"],
  ["ready_for_packing", "Packing"],
  ["ready_for_dispatch", "Dispatch"],
  ["out_for_delivery", "Out for Delivery"],
  ["delivered", "Completed"],
  ["cancelled", "Cancelled"],
] as const;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<OrderFilters> }) {
  const { auth } = await requireOrders();
  const filters = await searchParams;
  const page = /^[1-9]\d{0,3}$/.test(filters.page ?? "") ? Number(filters.page) : 1;
  const summaryDay = isoDay(filters.delivery) ?? businessDay(new Date(Date.now() + 86_400_000));
  const [orderPage, zones, agents, kpiResult] = await Promise.all([
    listStaffOrders(auth, filters, { page }),
    readZones(auth),
    readAgents(auth),
    auth.rpc("taazivo_order_kpis", { p_day: summaryDay }),
  ]);

  const orders = orderPage.data ?? [];
  const totalCount = orderPage.count ?? 0;
  const pageSize = 35;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const url = (changes: OrderFilters) =>
    "/admin/orders?" +
    new URLSearchParams(
      Object.entries({ ...filters, ...changes }).flatMap(([key, value]) =>
        typeof value === "string" && value ? [[key, value]] : [],
      ),
    );

  const kpiData = (kpiResult.data ?? {}) as { new_orders?: number; confirmed?: number; ready_to_pack?: number; out_for_delivery?: number };
  const kpis = [
    { label: "Awaiting verification", value: kpiData.new_orders ?? null, Icon: Package, sub: summaryDay },
    { label: "Confirmed", value: kpiData.confirmed ?? null, Icon: CheckCircle2, sub: summaryDay },
    { label: "Ready to Pack", value: kpiData.ready_to_pack ?? null, Icon: PackageCheck, sub: summaryDay },
    { label: "Out for Delivery", value: kpiData.out_for_delivery ?? null, Icon: Truck, sub: summaryDay },
  ];

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
  );

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Orders</h1>
          <p>Review and manage customer orders, payments, and delivery progress.</p>
        </div>
        <Link
          className="admin-primary"
          style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
          href={url({ page: undefined }).replace("/admin/orders?", "/admin/orders/export?")}
        >
          <Download size={16} aria-hidden /> Export orders
        </Link>
      </div>

      <AdminMetrics metrics={kpis.map(({sub,...metric},i)=>({...metric,description:sub,href:i===0?undefined:
        url({delivery:summaryDay,status:["","confirmed","ready_for_packing","out_for_delivery"][i],page:undefined})}))}/>
      <nav className="ops-tabs" aria-label="Order status">
        {statusTabs.map(([key, label]) => (
          <Link key={key} href={url({ status: key, page: undefined })} aria-current={(filters.status ?? "") === key ? "page" : undefined}>
            {label}
          </Link>
        ))}

      </nav>

      <OrderFilterBar filters={filters} zones={zones.data??[]} agents={agents.data}/>
      {orderPage.error || zones.error || agents.error ? (
        <p role="alert" className="admin-error">
          Orders could not be loaded.
        </p>
      ) : (
        <OrderBulkForm
          agents={agents.data}
          footerRight={
            <div className="order-pagination-wrap">
              <small>
                Showing {orders.length} of {totalCount} {totalCount === 1 ? "order" : "orders"}
              </small>
              {totalPages > 1 && (
                <nav className="order-pagination" aria-label="Pagination">
                  {page > 1 && (
                    <Link href={url({ page: String(page - 1) })} aria-label="Previous page">
                      <ChevronLeft size={15} />
                    </Link>
                  )}
                  {pageNumbers.map((p, index) => (
                    <span key={p} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      {index > 0 && p - pageNumbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
                      <Link href={url({ page: String(p) })} aria-current={p === page ? "page" : undefined}>
                        {p}
                      </Link>
                    </span>
                  ))}
                  {page < totalPages && (
                    <Link href={url({ page: String(page + 1) })} aria-label="Next page">
                      <ChevronRight size={15} />
                    </Link>
                  )}
                </nav>
              )}
            </div>
          }
        >
          <OrderTable orders={orders} zones={zones.data} agents={agents.data} selectable />
        </OrderBulkForm>
      )}
    </>
  );
}

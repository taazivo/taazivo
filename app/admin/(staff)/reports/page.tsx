import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminData";
import { canManageFinance, canManageOrders } from "@/lib/adminPermissions";
import { readReportDates } from "@/lib/reportDates";
import { Phase6Form } from "@/components/Phase6Form";
import { recordExpense } from "../../phase6Actions";
import { ReportTable, type ReportColumn, type ReportRow } from "../../ReportTable";
import { AdminMetrics } from "../../OperationSummary";
import { asRupees } from "@/lib/phase6";

const text = (key: string, label: string): ReportColumn => ({ key, label });
const money = (key: string, label: string): ReportColumn => ({ key, label, money: true });
const reports = [
  { key: "periods", title: "Revenue and cash collections", columns: [text("period", "Period starting"), money("receipts", "Receipts"), money("cod", "COD collected"), money("refunds", "Refunds")] },
  { key: "products", title: "Product sales", columns: [text("product_name", "Product"), text("packs", "Packs delivered"), money("sales", "Produce sales")] },
  { key: "areas", title: "Area sales", columns: [text("zone", "Area"), text("delivered", "Delivered orders"), money("sales", "Order sales")] },
  { key: "expenses", title: "Operating expenses", columns: [text("category", "Category"), money("total", "Recorded cost")] },
  { key: "requirements", title: "Procurement requirements", columns: [text("delivery_date", "Delivery day"), text("product_name", "Product"), text("pack_label", "Pack"), text("packs", "Packs")] },
  { key: "prices", title: "Historical prices", columns: [text("effective_on", "Effective date"), text("sku", "SKU"), money("price_paise", "Unit price")] },
  { key: "movements", title: "Inventory movements", columns: [text("sku", "SKU"), text("reason", "Reason"), text("entries", "Events"), text("packs", "Pack movement")] },
  { key: "deliveries", title: "Delivery reports", columns: [text("event", "Event"), text("entries", "Occurrences")] },
];
type Finance = Record<string, number | null | ReportRow[]>;

export const metadata = { title: "Reports" };
export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; period?: string }> }) {
  const { auth, role } = await requireAdmin();
  if (!canManageOrders(role)) notFound();
  const finance = canManageFinance(role);
  const query = await searchParams;
  const { from, to, today, error } = readReportDates(query);
  const period = query.period === "week" || query.period === "month" ? query.period : "day";
  const [operations, financial] = error ? [null, null] : await Promise.all([
    auth.rpc("taazivo_customer_report", { p_from: from, p_to: to }),
    finance ? auth.rpc("taazivo_finance_report", { p_from: from, p_to: to, p_period: period }) : null,
  ]);
  const data = financial?.data as Finance | null | undefined;
  const amount = (key: string) => Number(data?.[key] ?? 0);
  const gross = data?.estimated_cogs == null ? null : amount("delivered_sales") - amount("estimated_cogs");
  const summary = [
    ["Collected payments", amount("receipts")], ["COD collected", amount("cod")], ["Refunds issued", amount("refunds")],
    ["Net payment receipts", amount("receipts") - amount("refunds")], ["Procurement spend", amount("procurement")],
    ["Wastage allocated from procurement", amount("wastage_allocated")], ["Recorded operating expenses", amount("operating_expenses")],
    ["Delivered order sales", amount("delivered_sales")], ["Order discounts and adjustments", amount("discounts")],
    ["Estimated cost of delivered produce", data?.estimated_cogs ?? null], ["Estimated gross profit", gross],
    ["Estimated operating profit", gross === null ? null : gross - amount("operating_expenses") - amount("wastage_allocated")],
  ].map(([metric, total]) => ({ metric, total })) as ReportRow[];
  return <>
    <div className="admin-page-heading"><div><h1>Business analytics</h1><p>Review Taazivo’s performance by date, area and product.</p></div><Link className="admin-link-button" href="/admin/orders">Orders and exports</Link></div>
    <form className="admin-card phase-filter">
      <label>From<input type="date" name="from" defaultValue={from} required /></label>
      <label>To<input type="date" name="to" defaultValue={to} required /></label>
      {finance && <label>Revenue period<select name="period" defaultValue={period}><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select></label>}
      <button>Apply dates</button>
    </form>
    {(error || operations?.error || financial?.error) && <p role="alert">{error || "Some reports could not be loaded."}</p>}
    <div className="phase-records">
      {operations?.data && <ReportTable title="Orders and customers by area" filename="taazivo-area-customers.csv"
        columns={[text("area", "Area"), text("orders", "Orders"), text("customers", "Unique customers"), text("delivered", "Delivered"), text("cancelled", "Cancelled")]} rows={operations.data} />}
      {data && <>
        <AdminMetrics metrics={[
          { label: "Delivered sales", value: asRupees(amount("delivered_sales")) },
          { label: "Net receipts", value: asRupees(amount("receipts") - amount("refunds")) },
          { label: "Procurement cost", value: asRupees(amount("procurement")) },
          { label: "Estimated gross profit", value: gross === null ? null : asRupees(gross) },
        ]} />
        <ReportTable title="Financial summary" columns={[text("metric", "Metric"), money("total", "Amount")]} rows={summary} filename="taazivo-financial-summary.csv" />
        <p>Sales use delivered order totals. Estimates use current variant costs and recorded operating expenses. {amount("uncosted_packs") > 0 && `${amount("uncosted_packs")} delivered packs need a cost before profit can be estimated.`}</p>
        {reports.map(({ key, title, columns }) => <ReportTable key={key} title={title} columns={columns} rows={data[key] as ReportRow[]} filename={`taazivo-${key}.csv`} />)}
      </>}
      {finance && <section className="admin-card"><h2>Record operating expense</h2>
        <Phase6Form action={recordExpense} requestKey label="Save expense" className="phase-fields">
          <label>Date<input type="date" defaultValue={today} name="date" max={today} required /></label>
          <label>Category<select name="category"><option value="packaging">Packaging</option><option value="delivery">Delivery</option><option value="wastage">Additional wastage</option><option value="other">Other</option></select></label>
          <label>Amount (₹)<input name="amount" inputMode="decimal" required /></label>
          <label>Description<input name="description" required maxLength={500} /></label>
          <label>Reference<input name="reference" maxLength={100} /></label>
        </Phase6Form>
      </section>}
    </div>
  </>;
}

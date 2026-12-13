"use client";

import { downloadCatalogCsv } from "@/lib/catalogCsv";
import { asRupees } from "@/lib/phase6";

export type ReportColumn = { key: string; label: string; money?: boolean };
export type ReportRow = Record<string, string | number | null>;

export function ReportTable({ title, columns, rows, filename }: { title: string; columns: ReportColumn[]; rows: ReportRow[]; filename: string }) {
  return <section className="admin-card">
    <div className="phase-table-head"><h2>{title}</h2>
      <button className="admin-link-button" type="button" disabled={!rows.length} onClick={() => downloadCatalogCsv(filename, [
        columns.map((column) => column.money ? column.label + " (INR)" : column.label),
        ...rows.map((row) => columns.map(({ key, money }) => money && typeof row[key] === "number" ? Number(row[key]) / 100 : row[key])),
      ])}>Export CSV</button>
    </div>
    {rows.length ? <div className="phase-table-scroll" tabIndex={0} role="region" aria-label={title}><table className="phase-table"><thead><tr>{columns.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>{columns.map(({ key, money }) =>
        <td key={key}>{money && typeof row[key] === "number" ? asRupees(Number(row[key])) : row[key] ?? "—"}</td>)}</tr>)}</tbody>
    </table></div> : <p>No records for these dates.</p>}
  </section>;
}

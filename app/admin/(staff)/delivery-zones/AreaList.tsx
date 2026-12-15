"use client";

import { useState } from "react";
import { BulkList, SelectRow, DeleteButton } from "../../BulkDelete";
import { AdminMetrics } from "../../OperationSummary";
import { money } from "@/lib/storefrontCatalog";
import type { DeliveryZone } from "@/lib/orderModel";
import Link from "next/link";

type Filters = { q?: string; zone?: string; status?: string };

export function AreaList({
  initial,
  defaults,
  owner,
  requests,
}: {
  initial: DeliveryZone[];
  defaults: Filters;
  owner: boolean;
  requests?: number | null;
}) {
  const [filters, setFilters] = useState(defaults);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  function didDelete(ids: string[]) {
    setRemoved((previous) => new Set([...previous, ...ids]));
    if (filters.zone && ids.includes(filters.zone))
      setFilters((prev) => ({ ...prev, zone: "" }));
  }
  const zones = initial
    .filter((z) => !removed.has(z.id))
    .map((z) => ({
      ...z,
      rules: z.rules?.filter((rule) => !rule.id || !removed.has(rule.id)),
    }));
  const all = zones.flatMap(
    (z) =>
      z.rules?.map((r) => ({ z, r, active: r.enabled && z.is_active })) ?? [],
  );
  const managedZones = zones.filter(
    (z) => !filters.zone || z.id === filters.zone,
  );
  const term = String(filters.q ?? "")
    .trim()
    .toLowerCase();
  const visible = all.filter(
    ({ z, r, active }) =>
      (!filters.zone || filters.zone === z.id) &&
      (!filters.status || active === (filters.status === "active")) &&
      [r.pin, r.locality, z.name, z.city].some((s) =>
        s.toLowerCase().includes(term),
      ),
  );
  const pins = [...new Set(visible.map((x) => x.r.pin))].sort();
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Delivery areas</h1>
          <p>Select exact localities under a PIN code.</p>
        </div>
        <Link className="admin-primary" href="/admin/delivery-zones/new">
          + Add PIN code
        </Link>
      </div>
      <AdminMetrics
        metrics={[
          {
            label: "Configured PINs",
            value: new Set(all.map((x) => x.r.pin)).size,
            description: "Postal directory lookup",
          },
          {
            label: "Active localities",
            value: all.filter((x) => x.active).length,
            description: "Approved explicitly",
          },
          {
            label: "Delivery zones",
            value: zones.length,
            description: "Configured zones",
          },
          ...(owner
            ? [
                {
                  label: "Area requests",
                  value: requests,
                  description: "Waitlist messages",
                  href: "/admin/area-demand",
                },
              ]
            : []),
        ]}
      />
      <nav className="ops-tabs">
        <Link href="/admin/delivery-zones" aria-current="page">
          Service areas
        </Link>
        {owner && <Link href="/admin/area-demand">Area demand</Link>}
      </nav>
      <div className="admin-card ops-filter">
        <input
          name="q"
          type="search"
          aria-label="Search delivery areas"
          placeholder="Search PIN, locality or zone"
          value={filters.q ?? ""}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
        />
        <select
          name="zone"
          aria-label="Zone"
          value={filters.zone ?? ""}
          onChange={(e) => setFilters({ ...filters, zone: e.target.value })}
        >
          <option value="">All zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </select>
        <select
          name="status"
          aria-label="Status"
          value={filters.status ?? ""}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="off">Disabled</option>
        </select>
        <button
          type="button"
          className="admin-secondary"
          onClick={() => setFilters({})}
        >
          Clear filters
        </button>
      </div>
      <details className="admin-card ops-block" open>
        <summary>Manage zones ({managedZones.length})</summary>
        <BulkList
          kind="zone"
          onDeleted={didDelete}
          key={filters.zone}
          ids={managedZones.map((z) => z.id)}
        >
          {managedZones.map((z) => (
            <div className="ops-zone-row" key={z.id}>
              <SelectRow id={z.id} name={"zone " + z.name} />
              <Link href={"/admin/delivery-zones/" + z.id}>
                {z.name} · {z.rules?.length ?? 0}{" "}
                {z.rules?.length === 1 ? "locality" : "localities"} · Edit →
              </Link>
              <DeleteButton
                kind="zone"
                onDone={() => didDelete([z.id])}
                ids={[z.id]}
                name={z.name}
              />
            </div>
          ))}
        </BulkList>
      </details>
      <BulkList
        kind="area"
        onDeleted={didDelete}
        ids={visible.flatMap(({ r }) => (r.id ? [r.id] : []))}
        key={JSON.stringify([filters.zone, filters.status, filters.q])}
      >
        {pins.map((pin) => {
          const rows = visible.filter((x) => x.r.pin === pin);
          return (
            <details
              className="admin-card ops-block"
              key={pin}
              open={pins.length < 5 || pin === pins[0]}
            >
              <summary>
                <b>
                  {pin} •{" "}
                  {[
                    ...new Set(rows.map(({ z }) => z.city + ", " + z.state)),
                  ].join(" / ")}
                </b>{" "}
                · {rows.length} configured
              </summary>
              <div className="catalog-admin-scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Select",
                        "Locality",
                        "Delivery zone",
                        "Fee",
                        "Min. order",
                        "Free above",
                        "Status",
                        "",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ r, z, active }) => {
                      const free = r.free_above_paise ?? z.free_above_paise;
                      return (
                        <tr key={r.id ?? z.id + r.locality}>
                          <td>
                            {r.id && (
                              <SelectRow
                                id={r.id}
                                name={r.pin + " " + r.locality}
                              />
                            )}
                          </td>
                          <td>{r.locality || "Locality required"}</td>
                          <td>{z.name}</td>
                          <td>₹{money((r.fee_paise ?? z.fee_paise) / 100)}</td>
                          <td>
                            ₹{money((r.minimum_paise ?? z.minimum_paise) / 100)}
                          </td>
                          <td>
                            {free == null ? "—" : "₹" + money(free / 100)}
                          </td>
                          <td>{active ? "Active" : "Disabled"}</td>
                          <td>
                            <Link
                              href={
                                "/admin/delivery-zones/" + z.id + "?pin=" + pin
                              }
                            >
                              Edit →
                            </Link>{" "}
                            {r.id && (
                              <DeleteButton
                                kind="area"
                                onDone={() => didDelete([r.id!])}
                                ids={[r.id]}
                                name={r.locality + " (" + r.pin + ")"}
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
      </BulkList>
      {!pins.length && <p>No localities match these filters.</p>}
    </>
  );
}

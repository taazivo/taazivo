"use client";
import { useState, useEffect } from "react";
import type {
  DeliveryAgent,
  DeliveryRule,
  DeliveryZone,
} from "@/lib/orderModel";
import { validPin } from "@/lib/orderModel";
import { postalAreas } from "./orderActions";

const norm = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
const prices = [
  ["fee_paise", "Fee"],
  ["minimum_paise", "Minimum"],
  ["free_above_paise", "Free above"],
] as const;
export function ZoneAreas({
  zone,
  agents,initialPin,
}: {
  zone?: DeliveryZone; initialPin?:string;
  agents: DeliveryAgent[];
}) {
  const [pin, setPin] = useState(initialPin && validPin(initialPin)? initialPin : zone?.rules?.[0]?.pin ?? "");
  const [rules, setRules] = useState(
    zone?.rules?.filter((r) => r.locality) ?? [],
  );
  const [city, setCity] = useState(zone?.city ?? "");
  const [state, setState] = useState(zone?.state ?? "");
  const [query, setQuery] = useState("");
  const [offices, setOffices] =
    useState<Awaited<ReturnType<typeof postalAreas>>>();
  useEffect(() => {
    if (!validPin(pin)) return;
    let alive = true;
    postalAreas(pin)
      .catch(() => null)
      .then((rows) => {
        if (!alive) return;
        setOffices(rows);
        if (
          rows?.length &&
          new Set(rows.map((r) => r.district + r.state)).size === 1
        ) {
          setCity((c) => c || rows[0].district);
          setState((s) => s || rows[0].state);
        }
      });
    return () => {
      alive = false;
    };
  }, [pin]);
  const selected = (name: string) =>
    rules.find((r) => r.pin === pin && norm(r.locality) === norm(name));
  const toggle = (name: string) =>
    setRules(
      selected(name)
        ? rules.filter((r) => r !== selected(name))
        : [...rules, { pin, locality: name.trim(), enabled: true }],
    );
  const update = (r: DeliveryRule, values: Partial<DeliveryRule>) =>
    setRules(rules.map((row) => (row === r ? { ...r, ...values } : row)));
  const matches = [...new Set(offices?.map((r) => r.office))].filter((n) =>
    norm(n).includes(norm(query)),
  );
  return (
    <>
      <input type="hidden" name="rules" value={JSON.stringify(rules)} />
      <label>
        Find by PIN code
        <input
          inputMode="numeric"
          maxLength={6}
          placeholder="6 digits"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ""));
            setOffices(undefined);
            setQuery("");
            if (!rules.length) {
              setCity("");
              setState("");
            }
          }}
        />
      </label>
      <label>
        City / district
        <input
          required
          name="city"
          maxLength={100}
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
      </label>
      <label>
        State
        <input
          required
          name="state"
          maxLength={100}
          value={state}
          onChange={(e) => setState(e.target.value)}
        />
      </label>
      {validPin(pin) && (
        <div className="catalog-admin-wide">
          <small role="status">
            {offices === undefined
              ? "Looking up post offices…"
              : offices === null
                ? "Directory unavailable. Add localities manually."
                : offices.length
                  ? [
                      ...new Set(
                        offices.map((o) => o.district + ", " + o.state),
                      ),
                    ].join(" · ")
                  : "No post offices found. Add a locality manually."}
          </small>
          <div className="catalog-admin-toolbar">
            <label>
              Search or add a colony
              <input
                maxLength={100}
                value={query}
                placeholder="Locality or society"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="admin-secondary"
              disabled={!query.trim() || !!selected(query)}
              onClick={() => {
                toggle(query);
                setQuery("");
              }}
            >
              Add locality
            </button>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit,minmax(min(100%,190px),1fr))",
              gap: 8,
              maxHeight: 180,
              overflowY: "auto",
            }}
          >
            {matches.map((name) => (
              <label className="catalog-admin-check" key={name}>
                <input
                  type="checkbox"
                  checked={!!selected(name)}
                  onChange={() => toggle(name)}
                />
                {name}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="catalog-admin-wide">
        <strong>Selected localities · {rules.length}</strong>{" "}
        <small>Open a locality to override zone defaults.</small>
        {rules.map((r) => (
          <details
            key={r.pin + r.locality}
            style={{ paddingBlock: 8, borderBottom: "1px solid #dee6df" }}
          >
            <summary style={{ cursor: "pointer" }}>
              {r.pin} · {r.locality} · {r.enabled ? "Enabled" : "Off"}
            </summary>
            <div className="catalog-admin-fields">
              {prices.map(([key, title]) => (
                <label key={key}>
                  {title} (₹)
                  <input
                    type="number"
                    min={0}
                    max={key === "fee_paise" ? 1000 : 100000}
                    step=".01"
                    placeholder="Zone default"
                    defaultValue={r[key] == null ? "" : r[key] / 100}
                    onChange={(e) =>
                      update(r, {
                        [key]: e.target.value
                          ? Math.round(Number(e.target.value) * 100)
                          : null,
                      })
                    }
                  />
                </label>
              ))}
              <label>
                Daily limit
                <input
                  type="number"
                  min={1}
                  max={10000}
                  placeholder="Zone default"
                  value={r.capacity ?? ""}
                  onChange={(e) =>
                    update(r, { capacity: Number(e.target.value) || null })
                  }
                />
              </label>
              <label>
                Slot
                <input
                  maxLength={80}
                  placeholder="Zone default"
                  value={r.slot ?? ""}
                  onChange={(e) => update(r, { slot: e.target.value })}
                />
              </label>
              <label>
                Delivery agent
                <select
                  value={r.agent_id ?? ""}
                  onChange={(e) =>
                    update(r, { agent_id: e.target.value || null })
                  }
                >
                  <option value="">Zone default</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="catalog-admin-check">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) => update(r, { enabled: e.target.checked })}
                />
                Enabled
              </label>
              <button
                className="admin-secondary"
                type="button"
                onClick={() => setRules(rules.filter((row) => row !== r))}
              >
                Remove locality
              </button>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}

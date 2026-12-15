"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Filter } from "lucide-react";
import type { DeliveryAgent, DeliveryZone } from "@/lib/orderModel";

export function OrderFilterBar({
  status,
  batch,
  q: initialQ,
  delivery: initialDelivery,
  zone: initialZone,
  payment: initialPayment,
  agent: initialAgent,
  zones,
  agents,
}: {
  status: string;
  batch: string;
  q: string;
  delivery: string;
  zone: string;
  payment: string;
  agent: string;
  zones: DeliveryZone[];
  agents: DeliveryAgent[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(initialQ);
  const [delivery, setDelivery] = useState(initialDelivery);
  const [zone, setZone] = useState(initialZone);
  const [payment, setPayment] = useState(initialPayment);
  const [agent, setAgent] = useState(initialAgent);

  function applyFilters(overrides?: Partial<{ zone: string; payment: string; agent: string; delivery: string }>) {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (batch) params.set("batch", batch);
    const nextQ = q.trim();
    const nextDelivery = overrides?.delivery ?? delivery;
    const nextZone = overrides?.zone ?? zone;
    const nextPayment = overrides?.payment ?? payment;
    const nextAgent = overrides?.agent ?? agent;
    if (nextQ) params.set("q", nextQ);
    if (nextDelivery) params.set("delivery", nextDelivery);
    if (nextZone) params.set("zone", nextZone);
    if (nextPayment) params.set("payment", nextPayment);
    if (nextAgent) params.set("agent", nextAgent);
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/admin/orders?${qs}` : "/admin/orders");
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters();
  }

  return (
    <form className="admin-card order-filter-bar order-no-print" method="get" action="/admin/orders" onSubmit={handleSubmit}>
      <input type="hidden" name="status" value={status} />
      {batch && <input type="hidden" name="batch" value={batch} />}
      <label className="order-filter-search">
        Search order / customer / phone
        <input
          name="q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Enter order ID, customer name or phone"
        />
      </label>
      <label>
        Delivery date
        <input
          name="delivery"
          type="date"
          value={delivery}
          onChange={(e) => {
            setDelivery(e.target.value);
            applyFilters({ delivery: e.target.value });
          }}
        />
      </label>
      <label>
        Area
        <select
          name="zone"
          value={zone}
          onChange={(e) => {
            setZone(e.target.value);
            applyFilters({ zone: e.target.value });
          }}
        >
          <option value="">All zones</option>
          {zones.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Payment status
        <select
          name="payment"
          value={payment}
          onChange={(e) => {
            setPayment(e.target.value);
            applyFilters({ payment: e.target.value });
          }}
        >
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="collected">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </label>
      <label>
        Agent
        <select
          name="agent"
          value={agent}
          onChange={(e) => {
            setAgent(e.target.value);
            applyFilters({ agent: e.target.value });
          }}
        >
          <option value="">All agents</option>
          {agents.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="order-filter-actions">
        <button type="submit" className="admin-primary" disabled={pending}>
          <Filter size={15} aria-hidden /> {pending ? "Filtering…" : "Filter"}
        </button>
        <Link href="/admin/orders" className="admin-secondary">
          Reset
        </Link>
      </div>
    </form>
  );
}

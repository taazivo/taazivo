import assert from "node:assert/strict";
import test from "node:test";
import { addBuyerOrders, buyerPage } from "../lib/orderDirectory.ts";

test("order-only directory merges pages and keeps the latest buyer and paid amounts", () => {
  const buyers = new Map();
  const order = {
    customer_id: "buyer", created_at: "2026-12-15", status: "delivered",
    payment_status: "collected", total_paise: 3900,
    address_snapshot: { full_name: "Test Buyer", locality: "Test area", phone: "1234567890", pin: "302001" },
  };
  addBuyerOrders(buyers, [order, { ...order, customer_id: null }, { ...order, customer_id: "unpaid", payment_status:"pending" }]);
  addBuyerOrders(buyers, [
    { ...order, status: "cancelled" },
    { ...order, payment_status: "pending" },
    { ...order, created_at: "2026-12-14", status: "confirmed", address_snapshot: {full_name: "Old name"} },
  ]);
  const page = buyerPage(buyers, { q: "TEST", group: "repeat", area: "Test area" }, 1);
  assert.equal(page.total, null);
  assert.equal(page.buyers, 1);
  assert.equal(page.repeat, 1);
  assert.equal(page.rows[0].orders, 2);
  assert.equal(page.rows[0].paid, 2);
  assert.equal(page.rows[0].delivered, 3900);
  assert.equal(page.rows[0].name, "Test Buyer");
  assert.equal(buyerPage(buyers,{group:"none"},1).count, 0);
});

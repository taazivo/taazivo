import assert from "node:assert/strict";
import { test } from "node:test";
import { adminWorkspace, catalogSlug, filterCatalogRows } from "../lib/adminRedesign.ts";

test("CMS pages and blog get dedicated site navigation", () => {
  for (const path of ["/admin/website", "/admin/website/home", "/admin/website/media", "/admin/blog/fruit"]) {
    assert.equal(adminWorkspace(path), "website");
  }
  assert.equal(adminWorkspace("/admin/products/123"), "business");
  assert.equal(adminWorkspace("/admin/websites"), "business");
});

test("English product names generate editable slug defaults", () => {
  assert.equal(catalogSlug("  Café Apple / सेब  "), "cafe-apple");
  assert.equal(catalogSlug("हरी सब्जी"), "");
  assert(catalogSlug("L".repeat(95)).length <= 80);
});

test("catalog filters combine search, primary and additional category, and availability", () => {
  const rows = [
    { id: "1", name: "Tomato", slug: "tomato", category_id: "veg", is_active: true, product_variants: [{ sku: "TOM-1" }], taazivo_product_categories: [{ category_id: "sale" }] },
    { id: "2", name: "Potato", slug: "potato", category_id: "veg", is_active: false, product_variants: [{ sku: "POT-1" }], taazivo_product_categories: [] },
  ];
  assert.deepEqual(filterCatalogRows(rows, { search: " tom-1 ", category: "sale", status: "active" }).map(p => p.id), ["1"]);
  assert.deepEqual(filterCatalogRows(rows, { search: "", category: "veg", status: "inactive" }).map(p => p.id), ["2"]);
});

test("drafts and archived products have separate filters", () => {
  const rows = ["active","draft","archived"].map(id => ({
    id, name:id, is_active:id==="active", archived_at:id==="archived" ? "2026-12-15" : null, product_variants:[]
  }));
  for(const status of ["active","draft","archived"]) {
    assert.deepEqual(filterCatalogRows(rows,{search:"",category:"",status}).map(p=>p.id),[status]);
  }
});

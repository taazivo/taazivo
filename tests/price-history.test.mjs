import assert from "node:assert/strict";
import test from "node:test";
import { recordedPrices, priceSeries } from "../lib/storefrontCatalog.ts";

test("product charts retain an older effective price without fabricating a sale today", () => {
  const item = { variantId: "v", updatedOn: "2020-12-07", price: 24 };
  assert.deepEqual(recordedPrices(item, []), [{date: "2020-12-07", price: 24}]);
  assert.deepEqual(priceSeries(item, [], 7).points, []);
});

test("recorded prices use the selected pack and keep only the latest seven distinct dates", () => {
  const item = { variantId: "v", updatedOn: "2020-12-09", price: 24 };
  const rows = Array.from({length:9}, (_, i) => ({
    product_variant_id: "v", effective_on: "2020-12-0"+(9-i), price_paise: 2400+i*100,
  }));
  rows.push({...rows[0], product_variant_id:"other", price_paise: 100});
  const result = recordedPrices(item, rows);
  assert.equal(result.length, 7);
  assert.deepEqual(result[0], {date:"2020-12-03", price:30});
  assert.deepEqual(result.at(-1), {date:"2020-12-09", price:24});
});

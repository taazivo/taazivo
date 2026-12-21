import test from "node:test";
import assert from "node:assert/strict";
import { paymentIntent, unchangedCartKeys, appLink } from "../lib/prepaid.ts";

test("UPI preserves merchant, checkout reference and exact paise", () => {
  const sample = {
    id: "1234-abcd",
    merchant_id: "store@test",
    merchant_name: "Fruit & Veg",
    total_paise: 34905,
  };
  const url = new URL(paymentIntent(sample));
  assert.equal(url.protocol, "upi:");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    pa: "store@test",
    pn: "Fruit & Veg",
    tr: "1234abcd",
    tn: "Taazivo checkout 1234abcd",
    am: "349.05",
    cu: "INR",
  });
  for (const total_paise of [0, -1, 1.4, NaN])
    assert.throws(() => paymentIntent({ ...sample, total_paise }));
});
test("payment confirmation preserves new or changed basket lines", () => {
  const cart = { "tomato:1kg": 2, apple: 1, orange: 1 };
  assert.deepEqual(
    unchangedCartKeys(cart, JSON.stringify({ "tomato:1kg": 1, apple: 1 })),
    ["apple"],
  );
  for (const bad of [null, "not JSON", "[]"])
    assert.deepEqual(unchangedCartKeys(cart, bad), []);
});

test("Only the chosen mobile app receives the unchanged payment query", () => {
  const uri = "upi://pay?pa=shop%40test&am=252.00&cu=INR";
  for (const [app, scheme, pkg] of [
    ["gpay", "gpay://upi/pay", "com.google.android.apps.nbu.paisa.user"],
    ["phonepe", "phonepe://pay", "com.phonepe.app"],
    ["paytm", "paytmmp://upi/pay", "net.one97.paytm"],
  ]) {
    assert.equal(appLink(uri, app, "iPhone"), scheme + uri.slice(9));
    assert.equal(
      appLink(uri, app, "Android"),
      "intent://pay" +
        uri.slice(9) +
        "#Intent;scheme=upi;package=" +
        pkg +
        ";end",
    );
    assert.equal(appLink(uri, app, "Macintosh"), null);
  }
});

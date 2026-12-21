import test from "node:test";
import assert from "node:assert/strict";
import { readEmailLink } from "../lib/emailLink.ts";

test("invite and recovery sessions take priority over the callback's default error", () => {
  for (const type of ["invite", "recovery"]) {
    const url = new URL("https://example.test/?account=link-error&keep=1#type="+type+"&access_token=a&refresh_token=b");
    assert.deepEqual(readEmailLink(url), { type, access:"a", refresh:"b" });
    assert.equal(url.search, "?keep=1");
    assert.equal(url.hash, "");
  }
});

test("expired or incomplete links cannot open a password form on an existing session", () => {
  for (const fragment of ["error=access_denied&error_code=otp_expired","type=invite&access_token=a","type=invite&refresh_token=b"]) {
    const url = new URL("https://example.test/?account=reset#"+fragment);
    assert.equal(readEmailLink(url), "link-error");
    assert.equal(url.hash,"");
  }
  const page = new URL("https://example.test/#products");
  assert.equal(readEmailLink(page),null);
  assert.equal(page.hash,"#products");
  assert.equal(readEmailLink(new URL("https://example.test/?account=reset")), "reset");
});

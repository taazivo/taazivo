import test from "node:test";
import assert from "node:assert/strict";
import { emailFeedback } from "../lib/authFeedback.ts";

test("email quota and individual cooldown are distinct",()=>{
  const quota = emailFeedback({status:429,code:"over_email_send_rate_limit"});
  assert.match(quota.error,/email limit/);
  assert.equal(quota.retryAfter,undefined);
  assert.deepEqual(emailFeedback({status:429,message:"Email rate limit exceeded"}), quota);
  assert.equal(emailFeedback({status:429,message:"Try again in 42 seconds"}).retryAfter,42);
  assert.equal(emailFeedback({code:"over_request_rate_limit"}).retryAfter,60);
  assert.match(emailFeedback({code:"email_address_not_authorized"}).error,/contact support/);
  assert.equal(emailFeedback({status:400,code:"invalid_credentials"}),undefined);
});

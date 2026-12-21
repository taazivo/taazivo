import test from "node:test";
import assert from "node:assert/strict";
import { emailFeedback, teamInviteError } from "../lib/authFeedback.ts";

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


test("team invitation auth failures identify server configuration, without exposing credentials", () => {
  for (const status of [401, 403]) {
    const message = teamInviteError({status, message:"private detail"});
    assert.match(message, /server key/i);
    assert.doesNotMatch(message, /private detail|email provider/i);
  }
});

test("team invite feedback distinguishes existing accounts, bad addresses and sender restrictions", () => {
  for (const code of ["email_exists", "user_already_exists"]) {
    assert.match(teamInviteError({code}), /uncheck.*invitation/i);
  }
  assert.match(teamInviteError({code:"email_address_invalid"}), /email address/i);
  assert.match(teamInviteError({code:"email_address_not_authorized"}), /SMTP/);
  assert.match(teamInviteError({code:"over_email_send_rate_limit"}), /email limit/i);
  assert.match(teamInviteError({status:429}), /wait/i);
  assert.doesNotMatch(teamInviteError({status:500,message:"private detail"}), /private detail/);
});

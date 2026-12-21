type AuthFailure = { status?: number; code?: string; message?: string };

export function emailFeedback(error: AuthFailure) {
  if (error.code === "over_email_send_rate_limit" || (error.status === 429 && /email rate limit/i.test(error.message ?? ""))) {
    return { error: "Taazivo’s email limit has been reached. Check your inbox and spam for an earlier link. If you didn’t receive one, try again in an hour." };
  }
  if (error.code === "email_address_not_authorized") {
    return { error: "Taazivo can’t send email to this address yet. Please contact support." };
  }
  if (error.status === 429 || error.code === "over_request_rate_limit") {
    const seconds = error.message?.match(/\b(\d{1,4}) seconds?\b/i)?.[1];
    return { error: "Please wait before trying again.", retryAfter: seconds ? Math.max(1, Number(seconds)) : 60 };
  }
}

export const inviteConfigError = "Invitation unavailable. Check the Supabase server key (SUPABASE_SERVICE_ROLE_KEY) and project URL. No staff access was saved.";

export function teamInviteError({ code, status }: AuthFailure) {
  if (code === "email_exists" || code === "user_already_exists") {
    return "This email already has an account. If the employee has verified it, uncheck “Send an account invitation”, review the role and save again.";
  }
  if (code === "email_address_invalid") return "Check the employee’s email address and try again.";
  if (code === "email_address_not_authorized") return "Supabase cannot send invites to this address. Check custom SMTP settings in Supabase Auth.";
  if (code === "over_email_send_rate_limit") return "The email limit has been reached. Wait for the sending limit to reset before inviting again.";
  if (status === 429 || code === "over_request_rate_limit") return "Too many requests. Please wait before sending another invitation.";
  if (status === 401 || status === 403 || code === "not_admin") return inviteConfigError;
  return "Staff access was not saved. Check the Supabase Auth logs and confirm whether the employee received an invitation before retrying.";
}

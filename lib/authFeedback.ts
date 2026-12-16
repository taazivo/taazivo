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

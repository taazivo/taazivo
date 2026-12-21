export function paymentIntent(session: {
  id: string;
  merchant_id: string;
  merchant_name: string;
  total_paise: number;
}) {
  if (!Number.isSafeInteger(session.total_paise) || session.total_paise <= 0)
    throw new Error("Invalid payment total");
  const query = new URLSearchParams({
    pa: session.merchant_id,
    pn: session.merchant_name,
    tr: session.id.replaceAll("-", ""),
    tn: "Taazivo checkout " + session.id.slice(0, 9).replaceAll("-", ""),
    am: (session.total_paise / 100).toFixed(2),
    cu: "INR",
  });
  return "upi://pay?" + query.toString().replaceAll("+", "%20");
}

export function unchangedCartKeys(
  cart: Record<string, number>,
  snapshot: string | null,
) {
  if (!snapshot) return [];
  try {
    const saved: unknown = JSON.parse(snapshot);
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return [];
    return Object.entries(saved)
      .filter(([key, value]) => Object.hasOwn(cart, key) && cart[key] === value)
      .map(([key]) => key);
  } catch {
    return [];
  }
}

export const apps = {
  gpay: {
    name: "Google Pay",
    ios: "gpay://upi/pay",
    android: "com.google.android.apps.nbu.paisa.user",
  },
  phonepe: {
    name: "PhonePe",
    ios: "phonepe://pay",
    android: "com.phonepe.app",
  },
  paytm: {
    name: "Paytm",
    ios: "paytmmp://upi/pay",
    android: "net.one97.paytm",
  },
};
export type UpiApp = keyof typeof apps;
export function appLink(uri: string, key: UpiApp, agent: string) {
  if (!uri.startsWith("upi://pay?")) return null;
  const query = uri.slice(9);
  if (/Android/i.test(agent))
    return (
      "intent://pay" +
      query +
      "#Intent;scheme=upi;package=" +
      apps[key].android +
      ";end"
    );
  if (/iPhone|iPad|iPod/i.test(agent)) return apps[key].ios + query;
  return null;
}
export function validReference(ref: string) {
  return (
    /^\d{12}$/.test(ref) ||
    (/^[a-z0-9][a-z0-9-]{6,33}[a-z0-9]$/i.test(ref) &&
      /[a-z]/i.test(ref) &&
      /\d/.test(ref))
  );
}

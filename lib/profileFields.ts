export function profileName(value: FormDataEntryValue | null) {
  return typeof value === "string" && value.length <= 80 && !/[\u0000-\u001f\u007f]/.test(value)
    ? value.trim()
    : null;
}

export function profilePhone(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || value.length > 24 || !/^[+\d ()-]*$/.test(value)) return null;
  const digits = value.trim().replace(/[ ()-]/g, "");
  if (!digits) return "";
  const localNumber = digits.replace(/^\+91/, "");
  return /^\d{10}$/.test(localNumber) ? `+91 ${localNumber.slice(0, 5)} ${localNumber.slice(5)}` : null;
}

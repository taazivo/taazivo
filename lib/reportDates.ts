const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
function day(value: unknown): value is string {
  if (typeof value !== "string" || !dayPattern.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function readReportDates(query: { from?: string; to?: string }) {
  const today = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
  const start = new Date(Date.parse(today) - 29 * 86400000).toISOString().slice(0, 10);
  const from = day(query.from) ? query.from : start;
  const to = day(query.to) ? query.to : today;
  const difference = (Date.parse(to) - Date.parse(from)) / 86400000;
  const error = (query.from && !day(query.from)) || (query.to && !day(query.to)) || difference < 0 || difference > 366
    ? "Select a valid date range up to 367 days." : null;
  return { from, to, today, error };
}

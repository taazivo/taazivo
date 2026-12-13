const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function nextOrderCutoff(now: number, cutoff: string) {
  const day = Object.fromEntries(dateFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  const cutoffToday = Date.parse(`${day.year}-${day.month}-${day.day}T${cutoff.slice(0, 5)}:00+05:30`);
  return now < cutoffToday ? cutoffToday : cutoffToday + 86_400_000;
}

export function indiaDateTime(value: string | number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

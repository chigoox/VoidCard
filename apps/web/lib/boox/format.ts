/** True when any (draft or live) section is a Boox booking section. */
export function hasBookingSection(...lists: unknown[]): boolean {
  return lists.some((list) => Array.isArray(list) && list.some((s) => (s as { type?: string })?.type === "booking"));
}

/** "03-15-27 02:30 pm" (boox wall-clock format) → "Mon, Mar 15 · 2:30 PM". */
export function formatBooxDate(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const m = /^(\d{2})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})\s*([ap])?/i.exec(raw.trim());
  if (!m) return raw;
  const d = new Date(Date.UTC(2000 + Number(m[3]), Number(m[1]) - 1, Number(m[2])));
  const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return `${day} · ${Number(m[4])}:${m[5]} ${(m[6] ?? "a").toLowerCase() === "p" ? "PM" : "AM"}`;
}


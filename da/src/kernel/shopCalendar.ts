/** The shop works on French time: days and years follow Europe/Paris. */
export const SHOP_TIME_ZONE = "Europe/Paris";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHOP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar day in the shop, as YYYY-MM-DD. */
export function shopDay(timestampMs: number): string {
  return dayFormat.format(new Date(timestampMs));
}

export function shopYear(timestampMs: number): number {
  return Number(shopDay(timestampMs).slice(0, 4));
}

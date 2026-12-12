/**
 * The sentences of "Why the paywall showed no price" (decision 0270), from the backend's codes and counts. Pure: type-only
 * imports, so `tools/price-reasons-words-check.mjs` runs it under plain Node. Each label says what was seen, never why
 * (AGENTS-EVENTS 1.14): "left the plan out" is not "this country has no price".
 */
import type { PaywallPriceReasons } from "@/lib/types";

/** What each `price_reason` code says. An unknown code is shown as it is, never folded into another. */
export const REASON_WORDS: Record<string, string> = {
  billing_not_connected: "Google Play (or the App Store) was not connected",
  store_error: "The store answered with an error",
  product_not_returned: "The store answered and left the plan out",
  offer_missing: "The store listed the plan with nothing to sell",
  network: "The store said its network was down, or did not answer",
  no_answer_yet: "No answer yet when the paywall opened",
  not_recorded: "Not recorded (an older build)",
};

export const reasonWords = (code: string): string => REASON_WORDS[code] ?? code;

export const fmtInt = (n: number | null | undefined): string => (n == null ? "—" : Math.round(n).toLocaleString("en-US"));

/** "34 of 144 (23.6 %)": the number, its denominator and the share, always together. */
export function ofLine(x: number, n: number, share: number | null | undefined): string {
  if (n <= 0) return `${fmtInt(x)} of ${fmtInt(n)}`;
  return share == null ? `${fmtInt(x)} of ${fmtInt(n)}` : `${fmtInt(x)} of ${fmtInt(n)} (${share.toFixed(1)} %)`;
}

/** The one line above the tables. */
export function headline(r: PaywallPriceReasons): string {
  if (r.views.reported <= 0) {
    return r.views.all > 0
      ? `${fmtInt(r.views.all)} paywall view(s), none from a build that reports its plans: nothing to read yet.`
      : "No paywall view in this range.";
  }
  return `${ofLine(r.views.noPrice, r.views.reported, r.noPriceSharePercent)} paywall views had a plan with no price; ` +
    `${fmtInt(r.phonesWithNoPrice)} of ${fmtInt(r.phonesAll)} phones.`;
}

/** What is not known, said plainly, when some no-price views carry no reason. */
export function unknownLine(r: PaywallPriceReasons): string | null {
  const n = r.views.noPriceReasonNotRecorded;
  if (n <= 0) return null;
  return `${fmtInt(n)} of ${fmtInt(r.views.noPrice)} no-price views come from a build that does not say why. They shrink as phones update.`;
}

/** One country's cell: the share only when there are enough views, else the counts alone. */
export function countryShare(c: PaywallPriceReasons["byCountry"][number], minViews: number): string {
  return c.enoughData && c.sharePercent != null
    ? ofLine(c.noPrice, c.reported, c.sharePercent)
    : `${fmtInt(c.noPrice)} of ${fmtInt(c.reported)} (under ${minViews} views: not enough data)`;
}

/** A country's reasons, biggest first: "store_error 5, product_not_returned 2" in words. */
export function countryReasons(byReason: Record<string, number>): string {
  const rows = Object.entries(byReason).sort((a, b) => b[1] - a[1]);
  return rows.length === 0 ? "—" : rows.map(([k, v]) => `${reasonWords(k)}: ${fmtInt(v)}`).join("; ");
}

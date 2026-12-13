import { apiRequest } from "@/lib/api";
import { rangeQuery } from "./api";
import type { PaywallDesignResponse } from "./paywallDesign";
import type { RangeChoice } from "./types";

/**
 * "Paywall: v1 vs v2" (decision 0272): its own read, its own cache on the server. The backend allows 31 days at most, so
 * "Release shuru se" asks for the default (the last 30 days). A 503 is the endpoint's own answer, not a fault.
 */
export function paywallDesignRead(r: RangeChoice) {
  const q = r === "since" ? "?platform=Android" : rangeQuery(r);
  return apiRequest<PaywallDesignResponse>(`/v1/webpanel/release-impact/paywall-design${q}`, { expectedStatuses: [503] });
}

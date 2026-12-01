import { ApiError, apiRequest } from "@/lib/api";
import { rangeQuery } from "./query";
import type { AbTestsResponse, Unavailable, WindowChoice } from "./types";

export { rangeQuery };

const BASE = "/v1/webpanel/ab-tests";

export const abTestsApi = {
  /**
   * One read. A 503 is this endpoint's own answer ("still computing", "busy", "too slow"), not a fault, so it is
   * declared expected and not filed in the panel's failure log.
   */
  get(platform: string, w: WindowChoice, versions: readonly number[] = []) {
    return apiRequest<AbTestsResponse>(`${BASE}${rangeQuery(platform, w, new Date(), versions)}`, { expectedStatuses: [503] });
  },
};

/** The backend's reason when it had no answer to show yet; null for any other failure. */
export function unavailableReason(e: unknown): Unavailable | null {
  if (!(e instanceof ApiError) || e.status !== 503) return null;
  const data = e.data as { reason?: string } | undefined;
  const r = data?.reason;
  return r === "computing" || r === "busy" || r === "too_slow" || r === "error" ? r : null;
}

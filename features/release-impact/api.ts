import { ApiError, api, apiRequest } from "@/lib/api";
import type { AdsSdkResponse, FirstFormsResponse, GuideResponse, SplashTestsResponse, FeatureResponse, OnboardingResponse, SplashResponse, FirstGateResponse, LedgerResponse, RangeChoice, ReleaseImpactResponse, SecondInvoiceResponse, SignupInviteResponse, Unavailable } from "./types";

const BASE = "/v1/webpanel/release-impact";

/** The query for a range: full ISO instants only (a bare date is refused by the backend, AGENTS-EVENTS 3.13). */
export function rangeQuery(r: RangeChoice, now: Date = new Date()): string {
  const q = new URLSearchParams({ platform: "Android" });
  if (r !== "since") q.set("from", new Date(now.getTime() - r * 24 * 3600 * 1000).toISOString());
  return `?${q.toString()}`;
}

export const releaseImpactApi = {
  /**
   * One read. A 503 is this endpoint's own answer ("computing", "busy", "too slow"), not a fault. [release]: the main
   * section's release by versionCode (decision 0261); absent = the newest listed release.
   */
  get(r: RangeChoice, release: number | null = null) {
    const q = rangeQuery(r) + (release != null ? `&release=${release}` : "");
    return apiRequest<ReleaseImpactResponse>(`${BASE}${q}`, { expectedStatuses: [503] });
  },

  /** The "Doosri invoice" section (decision 0227): its own read and cache; the last 30 days unless a range is picked. */
  secondInvoice(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<SecondInvoiceResponse>(`${BASE}/second-invoice${q}`, { expectedStatuses: [503] });
  },

  /** "Payments aur Receipts" (decision 0265): the last 30 days unless a range is picked. */
  receipts(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<FeatureResponse>(`${BASE}/receipts${q}`, { expectedStatuses: [503] });
  },

  /** "Items, Add Item aur Remarks" (decision 0265): the last 30 days unless a range is picked. */
  itemsRemarks(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<FeatureResponse>(`${BASE}/items-remarks${q}`, { expectedStatuses: [503] });
  },

  /** The "Signup at exit" section (decision 0232): its own read and cache; the last 30 days unless a range is picked. */
  signupAtExit(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<SignupInviteResponse>(`${BASE}/signup-at-exit${q}`, { expectedStatuses: [503] });
  },

  /** The "First invoice gate" section (decision 0233): its own read and cache; the last 30 days unless a range is picked. */
  firstInvoiceGate(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<FirstGateResponse>(`${BASE}/first-invoice-gate${q}`, { expectedStatuses: [503] });
  },

  /** The "First invoice forms" section (decision 0234): its own read and cache; the last 30 days unless a range is picked. */
  firstInvoiceForms(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<FirstFormsResponse>(`${BASE}/first-invoice-forms${q}`, { expectedStatuses: [503] });
  },

  /** The "Ledgers" section (decisions 0243, 0254): its own read and cache; the last 30 days unless a range is picked. */
  ledgers(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<LedgerResponse>(`${BASE}/ledgers${q}`, { expectedStatuses: [503] });
  },

  /** 1.5.7 "Onboarding by arm": the first-invoice ladder per arm of first_forms_assigned; the last 30 days unless a range is picked. */
  onboardingArms(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<OnboardingResponse>(`${BASE}/onboarding-arms${q}`, { expectedStatuses: [503] });
  },

  /** 1.5.7 "Ads SDK" (decision 0248): build 120 against sdk=nextgen; the last 7 days unless a range is picked (31 days at most). */
  adsSdk(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<AdsSdkResponse>(`${BASE}/ads-sdk${q}`, { expectedStatuses: [503] });
  },

  /** 1.5.7 "Splash instant start": arms of splash_instant_assigned; the last 30 days unless a range is picked. */
  splashInstant(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<SplashResponse>(`${BASE}/splash-instant${q}`, { expectedStatuses: [503] });
  },

  /** 1.5.7 "Splash guide" (decision 0258): guide against ring; the last 30 days unless a range is picked. */
  splashGuide(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<GuideResponse>(`${BASE}/splash-guide${q}`, { expectedStatuses: [503] });
  },

  /** 1.5.8 "Splash guide: ad aur tareeqa" (decision 0259): the held splash ad and the manual guide, inside the guide arm. */
  splashTests(r: RangeChoice) {
    const q = r === "since" ? "?platform=Android" : rangeQuery(r);
    return apiRequest<SplashTestsResponse>(`${BASE}/splash-tests${q}`, { expectedStatuses: [503] });
  },

  /** The Health Centre's silence check for feature events, for the one strip this page shows (never a copy of the card). */
  async silence(): Promise<{ status: string; summary: string } | null> {
    const o = await api.getHealthCentre(false);
    const c = o.checks.find((x) => x.id === "feature-events-arriving");
    return c ? { status: c.status, summary: c.summary } : null;
  },
};

export function unavailableReason(e: unknown): Unavailable | null {
  if (!(e instanceof ApiError) || e.status !== 503) return null;
  const r = (e.data as { reason?: string } | undefined)?.reason;
  return r === "computing" || r === "busy" || r === "too_slow" || r === "error" ? r : null;
}

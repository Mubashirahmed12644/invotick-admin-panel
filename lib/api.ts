import { getAccessToken } from "@/lib/auth";
import type { CompareBy, JourneyCompare } from "@/features/funnel-analysis/types";
import type {
  ExchangeRatesHealth,
  HealthCentreOverview,
  ErrorsUsersSaw,
  AdminLoginResponse,
  AdminVerifyOtpRequest,
  ActiveUser,
  ActiveUsersPage,
  EventDetail,
  JourneyReport,
  EventSummaryPage,
  AppVersion,
  ApiResponse,
  ApiTokenResponse,
  AuthResponse,
  AdminPasskey,
  AdminDevice,
  AdminSignInEvent,
  PasskeyOptions,
  LiveEvent,
  LoginRequest,
  UserMapLocation,
  WebpanelInventoryItemResponse,
  WebpanelInvoiceFullResponse,
  WebpanelInvoiceSummaryResponse,
  WebpanelTestingDeviceLookupResponse,
  ContactDataStats,
  ContactPage,
  SyncHealthOccurrence,
  BillingHealthSummary,
  PaywallPriceReasons,
  SyncHealthSignature,
  SyncHealthTrace,
  SyncHealthTraceLine,
  SyncHealthVersion,
  WebpanelTestingDeviceResponse,
  WebpanelUserStatsAndAnalyticsByUserIdResponse,
  WebpanelUserWithStatsAndAnalyticsResponse,
  WebpanelUserListItem,
  WebpanelUserListResult,
  RevenueDetail,
  RevenueLifetime,
  RevenueSummary,
  EventLabel,
  WebpanelUserWithStatsResponse,
  WebpanelUserStatsResponse,
  AppFlowTimelineResponse,
  FunnelBy,
  FunnelDimensions,
  FunnelQueryRequest,
  FunnelQueryResponse,
  SupportDevices,
  SupportLookupResult,
  SupportPremium,
  SupportReveal,
  SupportRevealField,
  SupportSummary,
  SupportSyncFailures,
  SupportViewLogPage,
} from "@/lib/types";
import type {
  IpStatsResponse,
  IpRecordResponse,
  SuspiciousIpFullResponse,
} from "@/features/ip-stats/types";
import { noteApiSuccess, recordApiFailure } from "./diagnostics";

// In the browser, call same-origin "/backend" (proxied to the backend by the
// next.config rewrite) so the panel works even where the backend origin isn't
// directly reachable. Server-side keeps calling the backend origin directly.
const API_BASE_URL =
  typeof window !== "undefined"
    ? "/backend"
    : (process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "");
const IS_NGROK_BASE_URL = /https?:\/\/[^/]*ngrok[^/]*/i.test(API_BASE_URL);

/**
 * One retry for a request that never got an answer — and only for a GET.
 *
 * A deployment replacing the app under an open tab kills whatever it had in flight. Nothing is
 * broken, the next attempt succeeds, and the page was showing an error and filing a fault for it: on
 * 2026-08-22 that produced seventeen recorded failures across six moments, every one of them within
 * six minutes of a deploy, and the report was carried over as evidence of an outage.
 *
 * GET only, deliberately. A POST or PUT that never answered may still have been applied — retrying it
 * risks doing the thing twice, and a duplicate write is worse than an error message.
 *
 * A single retry, and a short one. This exists to absorb a switchover, not to paper over a server
 * that is actually down: the second failure is recorded and surfaced exactly as before.
 */
async function fetchWithOneRetry(url: string, init: RequestInit, method: string): Promise<Response> {
  // 502, 503 and 504 are the gateway saying the server did not answer it — the shape a restart takes
  // from out here. They are not the application refusing anything, so they are worth one more try in
  // exactly the way a dropped connection is.
  const GATEWAY = new Set([502, 503, 504]);
  try {
    const first = await fetch(url, init);
    if (!GATEWAY.has(first.status) || method !== "GET") return first;
    await new Promise((r) => setTimeout(r, 800));
    return await fetch(url, init);
  } catch (err) {
    if (method !== "GET") throw err;
    await new Promise((r) => setTimeout(r, 600));
    return await fetch(url, init);
  }
}

export class ApiError extends Error {
  status: number;
  data: unknown;
  isNetworkError: boolean;
  /**
   * Which request this was.
   *
   * Without it an error is a status and a sentence, and every diagnosis starts by working out what
   * was even being asked for — which is the question a sign-out makes hardest, because the request
   * has left the screen by the time anybody reads the message.
   */
  url?: string;

  constructor(
    message: string,
    options?: { status?: number; data?: unknown; isNetworkError?: boolean; url?: string },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options?.status ?? 500;
    this.data = options?.data ?? null;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.url = options?.url;
  }
}

function buildUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }

  return `${API_BASE_URL}${path}`;
}

async function parseResponseBody<T>(response: Response): Promise<ApiResponse<T> | null> {
  try {
    return (await response.json()) as ApiResponse<T>;
  } catch {
    return null;
  }
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
  /**
   * Statuses that are this endpoint's answer rather than a fault, so they are not filed as one.
   *
   * The failure log exists to be believed. A designed "nothing here" filed beside real outages
   * teaches whoever reads it to skim past it. Opt-in per call, because a 404 is a fault anywhere
   * that did not say otherwise.
   */
  expectedStatuses?: number[];
}

async function requestWithAuth(path: string, options: RequestOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers ?? {});
  const requiresAuth = options.requiresAuth ?? true;

  headers.set("Content-Type", "application/json");
  if (IS_NGROK_BASE_URL) {
    headers.set("ngrok-skip-browser-warning", "true");
  }

  if (requiresAuth) {
    const token = getAccessToken();

    if (!token) {
      throw new ApiError("Unauthorized", { status: 401 });
    }

    headers.set("Authorization", `Bearer ${token}`);
  }

  // Recorded here because this is the one place every request in the panel passes through. Doing it
  // at the call sites would mean the diagnostics were only as complete as whoever remembered.
  const method = (options.method ?? "GET").toUpperCase();
  try {
    const response = await fetchWithOneRetry(buildUrl(path), { ...options, headers }, method);
    // A status the caller declared as this endpoint's answer is the server answering, not failing.
    const answered = response.ok || (options.expectedStatuses?.includes(response.status) ?? false);
    if (answered) {
      // Something answered, so whatever was still waiting to be called a failure was a blip.
      noteApiSuccess();
    }
    if (!answered) {
      recordApiFailure({
        at: new Date().toISOString(),
        hidden: typeof document !== "undefined" && document.visibilityState !== "visible",
        method,
        url: path,
        status: response.status,
        message: response.statusText || `HTTP ${response.status}`,
      });
    }
    return response;
  } catch (error) {
    // Status 0: the request never got an answer, and the one retry above did not either. A refused
    // connection and a 502 from the proxy look the same from here, and both are worth keeping —
    // they are what "the errors flash past" is.
    recordApiFailure({
      at: new Date().toISOString(),
      hidden: typeof document !== "undefined" && document.visibilityState !== "visible",
      method,
      url: path,
      status: 0,
      message: error instanceof Error ? error.message : String(error),
    });
    throw new ApiError("Network error. Please check your connection and retry.", {
      status: 0,
      data: error,
      isNetworkError: true,
    });
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await requestWithAuth(path, options);

  const body = await parseResponseBody<T>(response);

  if (!response.ok) {
    throw new ApiError(body?.message || `Request failed with status ${response.status}`, {
      status: response.status,
      data: body?.data,
      url: path,
    });
  }

  if (!body) {
    throw new ApiError("Invalid server response.", {
      status: response.status,
    });
  }

  if (!body.success) {
    throw new ApiError(body.message || "Request failed.", {
      status: response.status,
      data: body.data,
    });
  }

  return body.data as T;
}

export async function apiRequestRaw<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await requestWithAuth(path, options);
  const rawBody = (await response.json().catch(() => null)) as
    | T
    | { message?: string; data?: unknown }
    | null;

  if (!response.ok) {
    const message =
      rawBody && typeof rawBody === "object" && "message" in rawBody && typeof rawBody.message === "string"
        ? rawBody.message
        : `Request failed with status ${response.status}`;

    throw new ApiError(message, {
      status: response.status,
      data: rawBody && typeof rawBody === "object" && "data" in rawBody ? rawBody.data : rawBody,
      url: path,
    });
  }

  if (rawBody === null) {
    throw new ApiError("Invalid server response.", {
      status: response.status,
    });
  }

  return rawBody as T;
}

export function getErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof ApiError && error.message) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

/**
 * Is this the session being over — as opposed to this one thing being off limits?
 *
 * 403 used to count, and it is not the same claim. The backend says 403 "Insufficient permissions"
 * when the token is perfectly good and the account simply may not call that endpoint; treating it as
 * a dead session logs a working login out, and does it again on the next poll. Only 401 means the
 * token itself was not accepted.
 */
export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export const api = {
  login(payload: LoginRequest) {
    return apiRequest<AdminLoginResponse>("/v2/auth/admin-login", {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: false,
    });
  },

  verifyAdminOtp(payload: AdminVerifyOtpRequest) {
    return apiRequest<AuthResponse>("/v2/auth/admin-verify-otp", {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: false,
    });
  },

  // ── Passkeys (decision 0117) ── the two sign-in steps need no pass; the rest need the admin sign-in's.

  passkeySignInOptions(email?: string) {
    return apiRequest<PasskeyOptions>("/v2/auth/admin-passkey/sign-in/options", {
      method: "POST",
      body: JSON.stringify(email ? { email } : {}),
      requiresAuth: false,
    });
  },

  passkeySignInVerify(challengeId: string, credential: Record<string, unknown>) {
    return apiRequest<AuthResponse>("/v2/auth/admin-passkey/sign-in/verify", {
      method: "POST",
      body: JSON.stringify({ challengeId, credential }),
      requiresAuth: false,
    });
  },

  listPasskeys() {
    return apiRequest<AdminPasskey[]>("/v2/auth/admin-passkeys");
  },

  sendPasskeyCode() {
    return apiRequest<null>("/v2/auth/admin-passkeys/registration/code", { method: "POST", body: "{}" });
  },

  passkeyRegistrationOptions(code: string) {
    return apiRequest<PasskeyOptions>("/v2/auth/admin-passkeys/registration/options", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
  },

  passkeyRegistrationVerify(challengeId: string, credential: Record<string, unknown>, name: string) {
    return apiRequest<AdminPasskey>("/v2/auth/admin-passkeys/registration/verify", {
      method: "POST",
      body: JSON.stringify({ challengeId, credential, name }),
    });
  },

  removePasskey(id: string) {
    return apiRequest<null>(`/v2/auth/admin-passkeys/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  // ── Devices and sign-in history (decision 0120) ──────────────────────────────────────────────────────────────
  // Every one of these answers the signed-in admin's own account, and the browser sends the device cookie with them
  // because the panel's calls go through the same-origin /backend rewrite.

  listAdminDevices() {
    return apiRequest<AdminDevice[]>("/v2/auth/admin-security/devices");
  },

  adminDeviceEvents(deviceKey: string, page = 0, size = 25) {
    return apiRequest<AdminSignInEvent[]>(
      `/v2/auth/admin-security/devices/${encodeURIComponent(deviceKey)}/events?page=${page}&size=${size}`,
    );
  },

  adminSecurityActivity(page = 0, size = 25) {
    return apiRequest<AdminSignInEvent[]>(`/v2/auth/admin-security/activity?page=${page}&size=${size}`);
  },

  signOutAdminDevice(deviceKey: string) {
    return apiRequest<{ sessionsEnded: number }>(
      `/v2/auth/admin-security/devices/${encodeURIComponent(deviceKey)}/sign-out`,
      { method: "POST", body: "{}" },
    );
  },

  adminSecuritySettings() {
    return apiRequest<{ newDeviceEmail: boolean }>("/v2/auth/admin-security/settings");
  },

  setAdminSecuritySettings(newDeviceEmail: boolean) {
    return apiRequest<{ newDeviceEmail: boolean }>("/v2/auth/admin-security/settings", {
      method: "PUT",
      body: JSON.stringify({ newDeviceEmail }),
    });
  },

  generateApiToken(expiryDays?: number) {
    return apiRequest<ApiTokenResponse>("/v1/webpanel/api-token", {
      method: "POST",
      body: JSON.stringify({ expiryDays: expiryDays ?? 30 }),
    });
  },

  revokeApiToken(jti: string) {
    return apiRequest<null>(`/v1/webpanel/api-token/${encodeURIComponent(jti)}`, {
      method: "DELETE",
    });
  },

  /**
   * @param buildType "release" or "debug" to narrow to one kind of build; omit for both.
   * @param appVersionCode narrow to one build number; omit for every version.
   * @param from ISO instant, inclusive. @param to ISO instant, exclusive.
   *
   * Every one of these is sent to the server rather than applied to the result, because the result
   * is already capped at `limit`. Filtering after that cap is what produced a header reading
   * "3 live" above "No matching active users" — the count and the list answering different
   * questions.
   */
  getActiveUsers(
    limit = 200,
    buildType?: string,
    appVersionCode?: number,
    from?: string,
    to?: string,
  ) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (buildType && buildType !== "all") params.set("buildType", buildType);
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return apiRequest<ActiveUsersPage>(`/v1/webpanel/analytics/active-users?${params.toString()}`);
  },

  /**
   * Every event name this build sent in range, with volume and reach.
   *
   * The live feed shows one person's stream, which cannot separate "this user did not do it" from
   * "this event never ships at all". This can, and it is the check to run before trusting any
   * funnel built on top of an event.
   */
  getEventSummary(from?: string, to?: string, appVersionCode?: number, buildType?: string) {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    if (buildType && buildType !== "all") params.set("buildType", buildType);
    return apiRequest<EventSummaryPage>(`/v1/webpanel/analytics/event-summary?${params.toString()}`);
  },

  /**
   * One event broken down by every parameter it carries — the dialog behind a table row.
   *
   * Keys come from the data, not from a list anyone maintains: a maintained list goes stale the
   * first time somebody adds a parameter and forgets this file.
   *
   * `maxValues: 200` is the server's own ceiling (`maxValues.coerceIn(5, 200)`), and this call was
   * not sending the parameter at all — so it took the default of 25 and the dialog showed the top
   * 25 of a list nobody had counted. Beyond the cap the server sets `distinctValues = -1`, meaning
   * the true number is not merely hidden, it is never computed; asking for the ceiling is the only
   * lever the client has. On `sync_failed` that is 25 reasons against as many as 200.
   */
  getEventDetail(
    eventName: string,
    from?: string,
    to?: string,
    appVersionCode?: number,
    buildType?: string,
  ) {
    const params = new URLSearchParams({ eventName, maxValues: "200" });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    if (buildType && buildType !== "all") params.set("buildType", buildType);
    return apiRequest<EventDetail>(`/v1/webpanel/analytics/event-detail?${params.toString()}`);
  },

  /**
   * Where first-time users stop on the way to a first invoice.
   *
   * Grouped on the server. The same answer built from the per-user feed took 218 requests, hit a
   * 500-event cap on four of them, and had to be corrected three times.
   */
  getFirstInvoiceJourney(from?: string, to?: string, appVersionCode?: number, buildType?: string, uiMode?: string) {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    if (buildType && buildType !== "all") params.set("buildType", buildType);
    // The mode the screen was actually in (dark/light) — stamped on every event from the release
    // after 1.4.2; older builds carry nothing, so filtering them returns an empty journey, honestly.
    if (uiMode && uiMode !== "all") params.set("uiMode", uiMode);
    return apiRequest<JourneyReport>(`/v1/webpanel/analytics/first-invoice-journey?${params.toString()}`);
  },

  /**
   * Versions seen reporting inside the same range the list is showing, newest first.
   *
   * The same range, not a window of its own. These were separate — options from the last 24 hours,
   * list over 30 days — so a version with rows in the list was missing from the picker, which reads
   * as "no such version" rather than "not asked for".
   */
  getAppVersions(from: string, to: string) {
    const params = new URLSearchParams({ from, to });
    return apiRequest<AppVersion[]>(`/v1/webpanel/analytics/app-versions?${params.toString()}`);
  },

  /**
   * Hold everything fixed, vary one thing (backend decision 0116): the first-invoice ladder of cohorts
   * that differ only in `by`, every user read over the same window from their own first open.
   */
  getJourneyCompare(opts: {
    by: CompareBy;
    values?: string[];
    baseline?: string;
    windowHours: number;
    from: string;
    to: string;
    buildType?: string;
    version?: number;
    country?: string;
    excludeCountry?: boolean;
    tier?: string;
    source?: string;
    campaign?: string;
    platform?: string;
  }) {
    const params = new URLSearchParams({
      by: opts.by,
      windowHours: String(opts.windowHours),
      from: opts.from,
      to: opts.to,
    });
    params.set("buildType", opts.buildType ?? "release");
    if (opts.values && opts.values.length > 0) params.set("values", opts.values.join(","));
    if (opts.baseline) params.set("baseline", opts.baseline);
    if (opts.version != null) params.set("version", String(opts.version));
    if (opts.country) {
      params.set("country", opts.country);
      if (opts.excludeCountry) params.set("excludeCountry", "true");
    }
    if (opts.tier) params.set("tier", opts.tier);
    if (opts.source) params.set("source", opts.source);
    if (opts.campaign) params.set("campaign", opts.campaign);
    if (opts.platform) params.set("platform", opts.platform);
    return apiRequest<JourneyCompare>(`/v1/webpanel/analytics/journey-compare?${params.toString()}`);
  },

  /**
   * @param appVersionCode narrow the stream to one build; omit for the user's whole journey.
   *
   * Filtering the user list alone was not enough: the list decides who can be opened, this decides
   * what is then seen. Asking for 1.4.1 and opening somebody returned months of their old build.
   */
  getLiveEvents(userId: string, since?: string, limit = 100, appVersionCode?: number) {
    const params = new URLSearchParams({ userId, limit: String(limit) });
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    if (since) params.set("since", since);
    return apiRequest<LiveEvent[]>(`/v1/webpanel/analytics/live-events?${params.toString()}`);
  },

  // PERMANENTLY deletes a user's stream events (they won't reappear). Returns the deleted count.
  /**
   * @param appVersionCode delete only this build's events; omit to delete the whole stream.
   *
   * A destructive action has to remove what the screen is showing. Filtered to one version this
   * deleted the user's entire history while twenty rows were displayed.
   */
  clearLiveEvents(userId: string, appVersionCode?: number) {
    const params = new URLSearchParams({ userId });
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    return apiRequest<number>(
      `/v1/webpanel/analytics/live-events?${params.toString()}`,
      { method: "DELETE" },
    );
  },

  getAllUsersWithStats() {
    return apiRequest<WebpanelUserWithStatsResponse[]>("/v1/webpanel/getAllUsersWithStats");
  },

  getAllUsersWithStatAndAnalytics() {
    return apiRequest<WebpanelUserWithStatsAndAnalyticsResponse[]>(
      "/v1/webpanel/getAllUsersWithStatAndAnalytics",
    );
  },

  /**
   * Every user with the compact analytics the Users list draws.
   *
   * The same list as above with each user's analytics reduced, on the server, to the sets the
   * filters use. Measured 2026-09-28 for 20,251 users: 207 MB of JSON (13.9 MB compressed, 8.8–19.2 s
   * through the proxy) against 72 MB (6 MB compressed) — and the full shape made the backend rebuild
   * it from every analytics row every 20 minutes.
   */
  async getUsersList(): Promise<WebpanelUserListResult> {
    // Read by hand rather than through apiRequest: the answer's header says when the backend built the
    // list (it keeps one for up to 20 minutes), and the page shows "as of" that moment.
    const path = "/v1/webpanel/getAllUsersWithStatAndAnalytics?analytics=compact";
    const response = await requestWithAuth(path);
    const body = await parseResponseBody<WebpanelUserListItem[]>(response);
    if (!response.ok || !body || !body.success) {
      throw new ApiError(body?.message || `Request failed with status ${response.status}`, {
        status: response.status,
        data: body?.data,
        url: path,
      });
    }
    return { users: body.data ?? [], asOf: response.headers.get("X-Data-As-Of") };
  },

  /** Lifetime revenue of up to 200 accounts (decision 0182); an account with no row earned nothing. */
  getRevenueLookup(ids: string[]) {
    const params = new URLSearchParams();
    ids.slice(0, 200).forEach((id) => params.append("ids", id));
    return apiRequest<Record<string, RevenueLifetime>>(`/v1/webpanel/revenue/lookup?${params.toString()}`);
  },

  /** Accounts by lifetime revenue, highest first, paged in SQL (size ≤ 200). */
  getRevenueRanked(page: number, size: number) {
    return apiRequest<RevenueLifetime[]>(`/v1/webpanel/revenue/users?page=${page}&size=${size}`);
  },

  getRevenueDetail(userId: string) {
    return apiRequest<RevenueDetail>(`/v1/webpanel/revenue/users/${encodeURIComponent(userId)}`);
  },

  getRevenueSummary() {
    return apiRequest<RevenueSummary>("/v1/webpanel/revenue/summary");
  },

  getUserStatsAndAnalytics(userId: string) {
    return apiRequest<WebpanelUserStatsAndAnalyticsByUserIdResponse>(
      `/v1/webpanel/statsAndAnalyticsByUserId?userId=${encodeURIComponent(userId)}`,
    );
  },

  getTestingDevices() {
    return apiRequest<WebpanelTestingDeviceResponse[]>("/v1/webpanel/testing-devices");
  },

  createTestingDevice(deviceId: string) {
    return apiRequest<WebpanelTestingDeviceResponse>("/v1/webpanel/testing-devices", {
      method: "POST",
      body: JSON.stringify({ deviceId }),
    });
  },

  updateTestingDevice(currentDeviceId: string, nextDeviceId: string) {
    return apiRequest<WebpanelTestingDeviceResponse>(
      `/v1/webpanel/testing-devices/${encodeURIComponent(currentDeviceId)}`,
      {
        method: "PUT",
        body: JSON.stringify({ deviceId: nextDeviceId }),
      },
    );
  },

  deleteTestingDevice(deviceId: string) {
    return apiRequest<null>(`/v1/webpanel/testing-devices/${encodeURIComponent(deviceId)}`, {
      method: "DELETE",
    });
  },

  lookupTestingDevice(deviceId: string) {
    return apiRequest<WebpanelTestingDeviceLookupResponse>(
      `/v1/webpanel/testing-devices/lookup?deviceId=${encodeURIComponent(deviceId)}`,
    );
  },

  /**
   * Every health check, worst first.
   *
   * @param force skip the per-check cache — for the Re-check button. A check with a twelve-hour
   * interval is otherwise unhelpful to someone who has just fixed what it reported.
   */
  getHealthCentre(force = false) {
    return apiRequest<HealthCentreOverview>(`/v1/webpanel/health-centre?force=${force}`);
  },

  /** The drill-down behind the "Errors users saw" card: every group, with why it is flagged. */
  getErrorsUsersSaw() {
    return apiRequest<ErrorsUsersSaw>("/v1/webpanel/errors-users-saw");
  },

  /** The rates service's status, already judged into an `issues` list — see ExchangeRatesAdminService. */
  getExchangeRatesHealth() {
    return apiRequest<ExchangeRatesHealth>("/v1/webpanel/exchange-rates/health");
  },

  addExchangeRateKey(body: { providerName: string; apiKey: string; monthlyQuota: number; status?: string }) {
    return apiRequest<unknown>("/v1/webpanel/exchange-rates/api-keys", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getContactDataStats() {
    return apiRequest<ContactDataStats>("/v1/webpanel/contact-data/stats");
  },

  getHeldContacts(options?: { filter?: string; sort?: string; search?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (options?.filter) params.set("filter", options.filter);
    if (options?.sort) params.set("sort", options.sort);
    if (options?.search) params.set("search", options.search);
    if (options?.limit !== undefined) params.set("limit", String(options.limit));
    const query = params.toString();
    return apiRequest<ContactPage>(`/v1/webpanel/contact-data/contacts${query ? `?${query}` : ""}`);
  },

  /** @param includeTest put test purchases back into every count (decision 0156); left out by default. */
  getBillingHealth(sharingThreshold = 2, includeTest = false) {
    return apiRequest<BillingHealthSummary>(
      `/v1/webpanel/billing-health/summary?sharingThreshold=${sharingThreshold}&includeTest=${includeTest}`,
    );
  },

  /**
   * Why the paywall showed no price (decision 0270), by reason and by country. Bare `YYYY-MM-DD` days (UTC), at most 92.
   * Omitted: the 30 days to today.
   */
  getPaywallPriceReasons(from?: string, to?: string) {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const query = params.toString();
    return apiRequest<PaywallPriceReasons>(`/v1/webpanel/billing-health/price-reasons${query ? `?${query}` : ""}`);
  },

  /**
   * @param appVersionCode one build. Preferred wherever there is one, because two builds can share a
   *        name — the internal 91 and the released 92 are both "1.4.1".
   * @param appVersion every build of one name, or `"unknown"` for the rows that reported none.
   *
   * Send one of the two: given both, the backend keeps only the rows that match both.
   */
  getSyncHealthSignatures(options?: {
    unresolvedOnly?: boolean;
    days?: number;
    appVersion?: string;
    appVersionCode?: number;
  }) {
    const params = new URLSearchParams();
    if (options?.unresolvedOnly !== undefined) params.set("unresolvedOnly", String(options.unresolvedOnly));
    if (options?.days !== undefined) params.set("days", String(options.days));
    if (options?.appVersion) params.set("appVersion", options.appVersion);
    if (options?.appVersionCode != null) params.set("appVersionCode", String(options.appVersionCode));
    const query = params.toString();
    return apiRequest<SyncHealthSignature[]>(
      `/v1/webpanel/sync-health/signatures${query ? `?${query}` : ""}`,
    );
  },

  /** The builds that have reported a sync defect in the window, most recently heard from first. */
  getSyncHealthVersions(options?: { unresolvedOnly?: boolean; days?: number }) {
    const params = new URLSearchParams();
    if (options?.unresolvedOnly !== undefined) params.set("unresolvedOnly", String(options.unresolvedOnly));
    if (options?.days !== undefined) params.set("days", String(options.days));
    const query = params.toString();
    return apiRequest<SyncHealthVersion[]>(
      `/v1/webpanel/sync-health/app-versions${query ? `?${query}` : ""}`,
    );
  },

  getSyncHealthOccurrences(signature: string) {
    return apiRequest<SyncHealthOccurrence[]>(
      `/v1/webpanel/sync-health/occurrences?signature=${encodeURIComponent(signature)}`,
    );
  },

  /**
   * The server's own log lines for one request id, read from Loki by the backend (decision 0050).
   *
   * A 404 is this endpoint's "nothing logged under that id" — an answer, so it stays out of the
   * failure log; a 503 is the log store not answering, and is recorded like any other outage.
   *
   * The contract gives the bare object, while every other webpanel endpoint wraps its answer in
   * `{ success, data }`. Both are read, so the panel does not depend on which one the backend ships.
   */
  async getSyncHealthTrace(requestId: string): Promise<SyncHealthTrace> {
    const path = `/v1/webpanel/sync-health/trace/${encodeURIComponent(requestId)}`;
    const body = await apiRequestRaw<unknown>(path, { expectedStatuses: [404] });
    const isObject = (value: unknown): value is Record<string, unknown> =>
      typeof value === "object" && value !== null;

    if (isObject(body) && body.success === false) {
      throw new ApiError(typeof body.message === "string" ? body.message : "Request failed.", {
        status: 200,
        url: path,
      });
    }
    const trace = isObject(body) && !Array.isArray(body.lines) && isObject(body.data) ? body.data : body;
    if (!isObject(trace) || !Array.isArray(trace.lines)) {
      throw new ApiError("Invalid server response.", { status: 200, url: path });
    }
    return {
      requestId: typeof trace.requestId === "string" ? trace.requestId : requestId,
      lines: trace.lines as SyncHealthTraceLine[],
      truncated: trace.truncated === true,
    };
  },

  resolveSyncHealthSignature(signature: string, resolved: boolean) {
    return apiRequest<number>(
      `/v1/webpanel/sync-health/resolve?signature=${encodeURIComponent(signature)}&resolved=${resolved}`,
      { method: "POST" },
    );
  },

  getScreenFlow(filters?: {
    from?: string;
    to?: string;
    appVersion?: string;
    platform?: string;
  }) {
    const params = new URLSearchParams();

    if (filters?.from) {
      params.set("from", filters.from);
    }
    if (filters?.to) {
      params.set("to", filters.to);
    }
    if (filters?.appVersion) {
      params.set("appVersion", filters.appVersion);
    }
    if (filters?.platform) {
      params.set("platform", filters.platform);
    }

    const query = params.toString();
    return apiRequestRaw<unknown>(`/v2/admin/analytics/screen-flow${query ? `?${query}` : ""}`);
  },

  getAppFlowTimeline(filters: {
    deviceId?: string;
    userId?: string;
    appVersion?: string;
    from?: string;
    to?: string;
  }) {
    const params = new URLSearchParams();

    if (filters.deviceId) {
      params.set("deviceId", filters.deviceId);
    }
    if (filters.userId) {
      params.set("userId", filters.userId);
    }
    if (filters.appVersion) {
      params.set("appVersion", filters.appVersion);
    }
    if (filters.from) {
      params.set("from", filters.from);
    }
    if (filters.to) {
      params.set("to", filters.to);
    }

    const query = params.toString();
    return apiRequestRaw<AppFlowTimelineResponse>(
      `/v2/admin/analytics/timeline${query ? `?${query}` : ""}`,
    );
  },

  async getUserStats(userId: string) {
    try {
      return await apiRequest<WebpanelUserStatsResponse>(
        `/v1/webpanel/statsByUserId?userId=${encodeURIComponent(userId)}`,
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return apiRequest<WebpanelUserStatsResponse>(
          `/v1/webpanel/statsbyuserId?userId=${encodeURIComponent(userId)}`,
        );
      }

      throw error;
    }
  },

  getInvoices(userId?: string) {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    return apiRequest<WebpanelInvoiceSummaryResponse[]>(`/v1/webpanel/invoices${query}`);
  },

  getInvoiceById(invoiceId: string) {
    return apiRequest<WebpanelInvoiceFullResponse>(
      `/v1/webpanel/invoices/${encodeURIComponent(invoiceId)}`,
    );
  },


  getInventoryItems(userId?: string) {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    return apiRequest<WebpanelInventoryItemResponse[]>(`/v1/webpanel/inventory-items${query}`);
  },

  getIpStats(threshold: number = 10) {
    return apiRequest<IpStatsResponse>(`/v1/ip/stats?threshold=${threshold}`);
  },

  getIpRecord(ip: string) {
    return apiRequest<IpRecordResponse>(`/v1/ip/${encodeURIComponent(ip)}`);
  },

  getSuspiciousIps(threshold: number = 10) {
    return apiRequest<SuspiciousIpFullResponse[]>(
      `/v1/ip/suspicious/full?threshold=${threshold}`,
    );
  },

  getUsersForMap() {
    return apiRequest<UserMapLocation[]>("/v1/webpanel/getUsersForMap");
  },

  getFunnelNames(params?: { type?: FunnelBy; search?: string }) {
    const query = new URLSearchParams();
    if (params?.type) query.set("type", params.type);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return apiRequest<string[]>(`/v2/admin/analytics/funnel/names${qs ? `?${qs}` : ""}`);
  },

  /**
   * The version and country values present in a window, for the funnel's filter dropdowns.
   *
   * Same window the funnel itself will use — a list built over all time can offer a release that
   * shipped and died before the selected range, and a funnel returning zero for it reads as a
   * product failure rather than an empty filter.
   */
  getFunnelDimensions(params?: { from?: string; to?: string }) {
    const query = new URLSearchParams();
    if (params?.from) query.set("from", params.from);
    if (params?.to) query.set("to", params.to);
    const qs = query.toString();
    return apiRequest<FunnelDimensions>(
      `/v2/admin/analytics/funnel/dimensions${qs ? `?${qs}` : ""}`,
    );
  },

  queryFunnel(request: FunnelQueryRequest) {
    return apiRequest<FunnelQueryResponse>("/v2/admin/analytics/funnel/query", {
      method: "POST",
      body: JSON.stringify(request),
    });
  },

  // Live Event Discovery — the live feed of events/UI-actions the debug app emits.
  /** Devices on debug builds seen recently — the list a test round is picked from. */
  getDebugDevices(withinMinutes = 720, limit = 50) {
    return apiRequest<DebugDevice[]>(
      `/v2/admin/analytics/debug-devices?withinMinutes=${withinMinutes}&limit=${limit}`,
    );
  },

  /**
   * Accept an event as correct, recording the shape it had — or withdraw that.
   *
   * The baseline is sent from the page because only the page has both halves: the firing count comes
   * from the discovery feed and the parameter keys from the live stream.
   */
  setEventTested(eventName: string, tested: boolean, baseline?: { firings?: number; paramKeys?: string[]; screen?: string }) {
    return apiRequest<unknown>(
      `/v2/admin/analytics/event-config/${encodeURIComponent(eventName)}/tested?tested=${tested}`,
      { method: "POST", body: JSON.stringify(baseline ?? {}) },
    );
  },

  /**
   * The rename has shipped — move this row to the identity the code now uses.
   *
   * Renaming an event in the app creates a NEW identity, and the config table is keyed by event
   * name, so without this everything recorded against the old one is orphaned.
   *
   * No longer reachable from the page, and deliberately kept. Renaming identities one row at a time
   * was the wrong shape: a person typed the new name, and then had to remember to press a second
   * button after the release actually shipped it — 550 chances to forget, each one silently losing a
   * row's name, layer and tested mark. The operation belongs in a bulk migration that rewrites the
   * ids in code and calls this for every key in the same run, with `to` passed explicitly.
   */
  applyEventRename(eventName: string, to?: string) {
    const q = to ? `?to=${encodeURIComponent(to)}` : "";
    return apiRequest<unknown>(
      `/v2/admin/analytics/event-config/${encodeURIComponent(eventName)}/rename-applied${q}`,
      { method: "POST" },
    );
  },

  /**
   * What each configured event is called, whether it is hidden, on the default list, or ticked
   * tested — read from the config alone.
   *
   * Live Events used to read these off Event Discovery, twice a minute: each call aggregated seven
   * days of events (4–5 s apiece on production, 2026-09-28) for four fields a person typed.
   */
  getEventLabels() {
    return apiRequest<EventLabel[]>("/v2/admin/analytics/event-labels");
  },

  getEventDiscovery(debugOnly = true, showIgnored = false, userId?: string, appVersionCode?: number) {
    const params = new URLSearchParams({ debugOnly: String(debugOnly), showIgnored: String(showIgnored) });
    // Same narrowing as the stream these counts are compared against — counted over every version
    // they disagreed with it, and the disagreement read as a bug in whichever was trusted less.
    if (appVersionCode != null) params.set("appVersionCode", String(appVersionCode));
    // Scoping to a user is what makes the firing count comparable to that user's live stream.
    // Unscoped it counts the whole install base, which for a presence ping is tens of thousands.
    if (userId) params.set("userId", userId);
    return apiRequest<EventDiscoveryItem[]>(`/v2/admin/analytics/event-discovery?${params.toString()}`);
  },

  // The full bundled default allowlist the app should ship (every tracked event).
  getDefaultList() {
    return apiRequest<DefaultListTask[]>("/v2/admin/analytics/default-list");
  },

  // Reset the default list: untrack all events so a fresh list can be built.
  resetDefaultList() {
    return apiRequest<number>("/v2/admin/analytics/default-list/reset", { method: "POST" });
  },

  // Remove a planned event. The server refuses this for events that have actually fired — those
  // are evidence, and hiding them is what Ignore is for.
  deletePlannedEvent(eventName: string) {
    return apiRequest<string>(
      `/v2/admin/analytics/event-config/${encodeURIComponent(eventName)}`,
      { method: "DELETE" },
    );
  },

  // Ask the app to stop emitting this event. Queues a source change for a developer — unlike
  // ignoreEvent, which only hides the row and leaves the app sending it forever.
  suppressEvent(eventName: string, suppress: boolean) {
    return apiRequest<DefaultListTask>(
      `/v2/admin/analytics/event-config/${encodeURIComponent(eventName)}/suppress?suppress=${suppress}`,
      { method: "POST" },
    );
  },

  // Ignore ("never show again") an event, or restore it.
  ignoreEvent(eventName: string, ignored: boolean) {
    return apiRequest<DefaultListTask>(
      `/v2/admin/analytics/event-config/${encodeURIComponent(eventName)}/ignore?ignored=${ignored}`,
      { method: "POST" },
    );
  },

  // Save a Track toggle: adds to the backend override allowlist + maps a name + queues a
  // "bake into the app's bundled default list" task for a developer.
  saveEventConfig(body: EventConfigUpsert) {
    return apiRequest<DefaultListTask>("/v2/admin/analytics/event-config", {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },

  // ── Support view (decision 0075) ──────────────────────────────────────────
  // Read-only. Every call below is recorded on the server (who looked at which account, and when), and
  // each admin is held to a limit, so a 429 here means "slow down", not "broken".

  /**
   * At most ten masked accounts for an Invotick ID, a user or device id, a guest address, an email or a
   * phone number.
   *
   * A POST, though it writes nothing: the text can be an email or a phone number, and a query string is
   * written into access logs on its way through the proxy and nginx.
   */
  supportLookup(q: string) {
    return apiRequest<SupportLookupResult>("/v1/webpanel/support/lookup", {
      method: "POST",
      body: JSON.stringify({ q }),
    });
  },

  getSupportSummary(userId: string) {
    return apiRequest<SupportSummary>(`/v1/webpanel/support/users/${encodeURIComponent(userId)}/summary`);
  },

  getSupportDevices(userId: string) {
    return apiRequest<SupportDevices>(`/v1/webpanel/support/users/${encodeURIComponent(userId)}/devices`);
  },

  /** @param days 1 to 90, 30 by default. @param size at most 50. */
  getSupportSyncFailures(userId: string, options?: { days?: number; page?: number; size?: number }) {
    const params = new URLSearchParams();
    if (options?.days != null) params.set("days", String(options.days));
    if (options?.page != null) params.set("page", String(options.page));
    if (options?.size != null) params.set("size", String(options.size));
    const query = params.toString();
    return apiRequest<SupportSyncFailures>(
      `/v1/webpanel/support/users/${encodeURIComponent(userId)}/sync-failures${query ? `?${query}` : ""}`,
    );
  },

  getSupportPremium(userId: string) {
    return apiRequest<SupportPremium>(`/v1/webpanel/support/users/${encodeURIComponent(userId)}/premium`);
  },

  /** Who looked at this account in the support view, newest first. Reading it is recorded too. */
  getSupportViews(userId: string, options?: { page?: number; size?: number }) {
    const params = new URLSearchParams();
    if (options?.page != null) params.set("page", String(options.page));
    if (options?.size != null) params.set("size", String(options.size));
    const query = params.toString();
    return apiRequest<SupportViewLogPage>(
      `/v1/webpanel/support/users/${encodeURIComponent(userId)}/views${query ? `?${query}` : ""}`,
    );
  },

  /**
   * One whole value: the account's email or phone number. Every reveal is recorded by field (who, which
   * field, when), never by value.
   *
   * A POST, so the one retry this client gives a GET that got no answer can never turn one click into
   * two reveals.
   */
  revealSupportField(userId: string, field: SupportRevealField) {
    return apiRequest<SupportReveal>(`/v1/webpanel/support/users/${encodeURIComponent(userId)}/reveal`, {
      method: "POST",
      body: JSON.stringify({ field }),
    });
  },
};

export type DefaultListStatus = "NONE" | "PENDING" | "APPLIED";

/**
 * One device sending debug builds. Version is deliberately absent: a debug build of 1.4.0 reports
 * the same `1.4.0` every real user reports, so it would distinguish nothing.
 */
export interface DebugDevice {
  userId: string;
  invotickId: string | null;
  email: string | null;
  lastEventAt: string;
  recentEventCount: number;
}

export interface EventDiscoveryItem {
  eventName: string;
  /**
   * Client-side only: this row is showing what was just saved, and the discovery feed has not
   * returned that value yet. The server never sends it.
   *
   * It exists because a disagreement between the write and the read used to be invisible. The
   * editor read straight from the 4-second poll, so a saved value was replaced by whatever
   * discovery returned — and when discovery returned nothing, the field simply went blank, which
   * reads as "the save did nothing" rather than "the read is not finding what the write stored".
   */
  unconfirmed?: boolean;
  screenName: string | null;
  lastSeen: string | null;
  tracked: boolean;
  /**
   * Somebody deliberately switched this event off, so release builds no longer send it.
   *
   * Not the inverse of `tracked`: most rows are neither, which means sending. A row is created the
   * first time anyone touches an event, and `tracked` is false on a fresh one — so reading the
   * inverse would mean that naming an event switches it off.
   */
  denied: boolean;
  ignored: boolean;
  inList: boolean;
  /**
   * True for the auto-captured tap firehose, false for a deliberately-coded event.
   *
   * Decides which lever the row may offer. An auto tap is gated by the send-allowlist, so it reaches
   * production only if somebody adds it — there is nothing to remove from source. A coded event
   * bypasses the allowlist and always sends, so deleting the call is the only thing that stops it.
   */
  autoCaptured?: boolean;
  /**
   * Times this event fired, as opposed to the one row it occupies here.
   *
   * This page groups by identity; the live stream has a row per firing. Comparing the two meant
   * subtracting one list from the other by eye and guessing which rows had been folded together.
   */
  firings?: number;
  /** When this event was accepted as correct. Null means never tested. */
  testedAt?: string | null;
  /**
   * What it looked like then. Compared against the current run so "tested" can mean "and still
   * behaving" rather than "and no longer being looked at".
   */
  baseline?: { firings?: number; paramKeys?: string[]; screen?: string } | null;
  displayName: string | null;
  replaceName: string | null;
  /**
   * No longer edited anywhere. The column and the API field stay — dropping a column is not
   * reversible under Flyway, and nothing is served by removing storage that costs nothing — but the
   * page stopped offering it: nothing in the product ever read a description back, while the
   * display name travels to Live Events and is what every other page shows.
   */
  description?: string | null;
  defaultListStatus: DefaultListStatus;
  /** Authored here; the app has never emitted it. Cleared by the server once it fires. */
  planned: boolean;
  /** "action" | "screen" — stated by the author on a planned row. */
  identityType: string | null;
  /** Which layer caused it. Null = nobody has categorised it yet. */
  layer: string | null;
  /** NONE / PENDING / APPLIED — whether the app should stop emitting this at all. */
  suppressStatus: "NONE" | "PENDING" | "APPLIED";
  /** Marked removed in code and still arriving: the removal did not work. */
  stillFiringAfterRemoval: boolean;
}

export interface EventConfigUpsert {
  eventName: string;
  tracked: boolean;
  /** Null leaves it unchanged, so editing a name cannot switch an event on or off by accident. */
  denied?: boolean | null;
  displayName: string | null;
  /**
   * The identity a future release should send instead. No longer edited on the page — see
   * `applyEventRename` for why renaming belongs in a bulk migration rather than a per-row field.
   */
  replaceName?: string | null;
  /**
   * No longer edited anywhere. The column and the field stay — dropping a column is not reversible
   * under Flyway, and storage that costs nothing is not worth a migration — but the page stopped
   * offering it: nothing in the product ever read a description back, while the display name
   * travels to Live Events and is what every other page shows.
   */
  description?: string | null;
  screenName?: string | null;
  planned?: boolean;
  identityType?: string | null;
  layer?: string | null;
}

export interface DefaultListTask {
  eventName: string;
  displayName: string | null;
  replaceName: string | null;
  description: string | null;
  screenName: string | null;
  status: DefaultListStatus;
  updatedAt: string;
}

/**
 * The answer of `GET /v1/webpanel/release-impact` (backend `ReleaseImpactReport.Response`, decision 0228 round one,
 * 0229). Codes and numbers only; every sentence is in `words.ts`.
 */

export type RowStatus = "better" | "worse" | "plain" | "amber" | "red" | "thin" | "pending" | "none";
export type ReleaseStatus = "clear" | "watch" | "broken" | "thin";
export type Unavailable = "computing" | "busy" | "too_slow" | "error";

export interface Rollout {
  at: string;
  percent: number | null;
}

export interface Release {
  platform: string;
  name: string;
  code: number;
  codes: number[];
  productionAt: string | null;
  dateUncertain: boolean;
  rollout: Rollout[];
  comparison: "staged" | "before_after" | "planned";
  previous: number | null;
  current: boolean;
  shareToday: number | null;
  /** The hand-typed one-line "what changed"; null/absent = "note nahi likha". */
  note?: string | null;
  /** True when nobody typed this release: the backend found its build in the data (version name from the app). */
  auto?: boolean;
}

export interface TimelineSeries {
  key: string;
  codes: number[];
  byDay: number[];
}

export interface Timeline {
  days: string[];
  series: TimelineSeries[];
  totals: number[];
}

export interface IosRow {
  name: string;
  productionAt: string | null;
  firstOpens: number;
}

/** One arm's value: a percent, a rate per 1,000, days, or US dollars, by the row's `unit`. */
export interface Cell {
  value: number | null;
  lo: number | null;
  hi: number | null;
  x: number | null;
  n: number | null;
  extra: Record<string, number>;
}

export interface Kpi {
  id: string;
  group: string;
  kind: "prop" | "rate" | "mean" | "money" | "pending" | "median";
  dir: number;
  tol: number | null;
  diffUnit: "pp" | "pct" | "days" | "count";
  unit: "percent" | "per1000" | "days" | "usd" | "count" | "minutes";
  a: Cell | null;
  b: Cell | null;
  diff: number | null;
  lo: number | null;
  hi: number | null;
  min: number | null;
  status: RowStatus;
  pending: string | null;
  onBreach: string | null;
  daysToMin: number | null;
  cap: number | null;
}

export interface ScoreColumn {
  code: number;
  name: string;
  /** `own_days` (decision 0261): each side on its own first days, the same length. */
  kind: "before_after" | "same_days" | "own_days";
  from: string;
  to: string;
}

export interface ScoreRow {
  id: string;
  group: "guardrail" | "goal";
  unit: Kpi["unit"];
  cells: Record<string, Cell | null>;
  compare: Kpi;
}

export interface Scorecard {
  columns: ScoreColumn[];
  rows: ScoreRow[];
  status: ReleaseStatus;
  counts: Record<string, number>;
}

export interface BalanceDay {
  day: string;
  a: number;
  b: number;
}

export interface Balance {
  days: BalanceDay[];
  a: number;
  b: number;
  share: number | null;
  lo: number | null;
  hi: number | null;
  rolloutPercent: number | null;
  /** `own_days` (0261): two different windows, no share to check; a and b are each side's new installs. */
  state: "ok" | "failed" | "thin" | "no_rollout" | "own_days";
}

export interface LadderStep {
  key: "first_open" | "started" | "saved" | "g1";
  a: number;
  b: number;
}

export interface Ladder {
  firstOpensA: number;
  firstOpensB: number;
  steps: LadderStep[];
}

export interface DailyPoint {
  day: string;
  aUsd: number | null;
  aPhoneDays: number;
  bUsd: number | null;
  bPhoneDays: number;
}

export interface CurvePoint {
  day: number;
  a: Cell;
  b: Cell;
}

export interface SegmentRow {
  key: string;
  a: Cell;
  b: Cell;
}

export interface ReadDate {
  label: "24h" | "7d" | "14d" | "30d";
  at: string;
  state: "done" | "now" | "next";
}

export interface Recommendation {
  code: "KEEP" | "ITERATE" | "ROLL_BACK" | "WAIT";
  at: ReadDate["label"];
  rows: string[];
  switches: string[];
  days: number | null;
}

export interface Excluded {
  cohortPhones: number;
  activePhones: number;
  testingDevicesTable: number;
  ourOwnListSize: number;
}

export interface Section {
  current: number;
  previous: number;
  currentName: string;
  previousName: string;
  comparison: "staged" | "before_after";
  /** The first opens each side reads: one window twice when staged, each build's own first days otherwise (0261). */
  windowA: { from: string; to: string };
  windowB: { from: string; to: string };
  ownDays: boolean;
  balance: Balance;
  ladder: Ladder;
  kpis: Kpi[];
  status: ReleaseStatus;
  readDates: ReadDate[];
  recommendation: Recommendation | null;
  g1DaysToDetect: number | null;
  newPerDay: Record<"a" | "b", number>;
  daily: DailyPoint[];
  retentionCurve: CurvePoint[];
  countries: SegmentRow[];
  unknownCountry: Record<"a" | "b", number>;
  excluded: Excluded;
}

export interface ReleaseImpactResponse {
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  releases: Release[];
  planned: Release;
  timeline: Timeline;
  ios: IosRow[];
  scorecard: Scorecard;
  section: Section;
}

/** The range asked for: since the current release, or the last N days. */
export type RangeChoice = "since" | 7 | 14 | 30;

/** Which G1 reading the scorecard and the "Nateeja" line use. */
export type Win = "24h" | "7d";

// ── round 2: the "Doosri invoice" section (decision 0227; backend SecondInvoiceReport.Response) ──

export interface SecondInvoiceStep {
  key: "first_invoice" | "first_share_24h" | "second_24h" | "second_7d";
  on: number;
  off: number;
}

export interface SecondInvoiceCurvePoint {
  day: number;
  on: Cell;
  off: Cell;
}

export interface MechanismStep {
  key: string;
  x: number;
  n: number;
}

export interface Hours {
  median: number | null;
  p75: number | null;
  n: number;
}

export interface SecondInvoiceResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  holdout: { on: number; off: number; percentSources: Record<string, number>; holdoutPercents: Record<string, number>; firstDealAt: string | null };
  population: { firstInvoices: number; assigned: number; unassigned: number; ours: number; pending7: number };
  verdict: { badge: "not_started" | "thin" | "better" | "worse" | "plain"; breached: string[]; switches: string[] };
  recommendation: Recommendation | null;
  readDates: ReadDate[];
  plan: { neededPerArm: number | null; perWeekOn: number; perWeekOff: number; weeksMore: number | null };
  kpis: Kpi[];
  funnel: { firstInvoiceOn: number; firstInvoiceOff: number; steps: SecondInvoiceStep[] };
  curve: SecondInvoiceCurvePoint[];
  mechanism: MechanismStep[];
  offArmNudgePhones: number;
  shareToSecond: Record<"on" | "off", Hours>;
  repeatAmountsUnchanged: MechanismStep;
}

// ── round 3: the "Signup at exit" section (decision 0232; backend SignupInviteReport.Response) ──

export interface SignupInviteResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  population: { dealt: number; invited: number; holdout: number; paying: number; ours: number; olderBuild: number; dealtTwice: number; pending14: number };
  verdict: { badge: "not_started" | "thin" | "better" | "worse" | "plain"; breached: string[]; switches: string[] };
  recommendation: Recommendation | null;
  readDates: ReadDate[];
  plan: { neededHoldout: number | null; neededInvited: number | null; perWeekInvited: number; perWeekHoldout: number; weeksMore: number | null };
  kpis: Kpi[];
  mechanism: MechanismStep[];
  shownByLevel: Record<string, number>;
  capViolations: MechanismStep;
  holdoutShownPhones: number;
  paying: MechanismStep;
  signupsGone7: MechanismStep;
}

// ── round 4: the "First invoice gate" section (decision 0233; backend FirstGateReport.Response) ──

export interface FirstGatePrice {
  horizonDays: number;
  phonesMove: number;
  phonesShow: number;
  adPhonesMove: number;
  adPhonesShow: number;
  usdPer1000Move: number | null;
  usdPer1000Show: number | null;
  usdDiffPer1000: number | null;
  usdDiffLo: number | null;
  usdDiffHi: number | null;
  capUsd: number | null;
  sharesPer1000Move: number | null;
  sharesPer1000Show: number | null;
  extraSharesPer1000: number | null;
  extraSharesLo: number | null;
  extraSharesHi: number | null;
  movedSeen: number;
  movedOwed: number;
  thin: boolean;
}

export interface FirstGateDialogRow {
  arm: "move" | "show";
  position: "before_save" | "after_save_dashboard" | "none";
  shown: number;
  watchAd: number;
  premium: number;
  dismissed: number;
}

export interface FirstGateResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  population: { newPhones: number; dealt: number; move: number; show: number; unassigned: number; ours: number; olderBuild: number; pending24: number };
  integrity: {
    badArm: number;
    badArmValues: string[];
    armChanged: number;
    dealtTwice: number;
    savedBeforeDeal: number;
    gateArmMismatch: number;
    gateArmRows: number;
    movedOnShow: number;
    afterSaveOnShow: number;
    dealtNotNew: number;
    percentNotRemote: number;
  };
  balance: { expectedPercent: number | null; move: number; total: number; lo: number | null; hi: number | null; status: "ok" | "off" | "thin" | "unknown" };
  verdict: { badge: "not_started" | "thin" | "better" | "worse" | "plain"; breached: string[]; switches: string[] };
  recommendation: Recommendation | null;
  readDates: ReadDate[];
  plan: { neededMove: number | null; perWeekMove: number; perWeekShow: number; weeksMore: number | null };
  kpis: Kpi[];
  price: FirstGatePrice;
  dialog: FirstGateDialogRow[];
  movedResults: Record<string, number>;
  notReachedReasons: Record<string, number>;
}

// ── round 5: the "First invoice forms" section (decision 0234; backend FirstFormsReport.Response) ──

export interface FormsComparison {
  key: "order_a" | "order_b" | "order_c" | "inline" | "preview_first";
  control: "control" | "today";
  switch: string;
  windowFrom: string | null;
  windowTo: string | null;
  variantPhones: number;
  controlPhones: number;
  verdict: { badge: "thin" | "better" | "worse" | "plain"; breached: string[]; switches: string[] };
  recommendation: Recommendation | null;
  readDates: ReadDate[];
  plan: { neededPerArm: number | null; perWeekVariant: number; perWeekControl: number; weeksMore: number | null };
  kpis: Kpi[];
  adUsdPer1000Variant: number | null;
  adUsdPer1000Control: number | null;
  adUsdDiffPer1000: number | null;
  adUsdDiffLo: number | null;
  adUsdDiffHi: number | null;
}

export interface FormsStep {
  key: string;
  tab: string | null;
  phones: number;
}

export interface FirstFormsResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  population: {
    newPhones: number;
    forms: Record<string, number>;
    post: Record<string, number>;
    formsUnassigned: number;
    postUnassigned: number;
    ours: number;
    olderBuild: number;
    pending24: number;
  };
  integrity: { badFormsArm: number; badPostArm: number; badValues: string[]; switchNotOk: number; percentNotRemote: number; dealtTwice: number; stampMismatch: number; stampRows: number };
  comparisons: FormsComparison[];
  funnels: { arm: string; dealt24: number; steps: FormsStep[] }[];
  tabs: { arm: string; step: number; tab: string; reached: number; passed: number; medianMs: number | null; timedPhones: number }[];
  refusals: { arm: string; tab: string; field: string; rows: number; phones: number }[];
  closes: { arm: string; tab: string; method: string; phones: number; withInput: number }[];
  msInFormsMedian: Record<string, number>;
  preview: {
    dealt24: number;
    shownPhones: number;
    openings: Record<string, number>;
    savePhones: number;
    addItemPhones: number;
    editPhones: number;
    closeSwipePhones: number;
    closeScrimPhones: number;
    savedInvoicePhones: number;
    msSinceCompleteP50: number | null;
    msSinceCompleteN: number;
    speed: "ok" | "slow" | "thin";
    openToPreviewMedianMs: number | null;
  };
  crossTab: { forms: string; post: string; phones: number; g1: number }[];
}


// ── round 6: the "Ledgers" section (decisions 0243, 0254; backend LedgerReport.Response) ──

export interface LedgerReading {
  key: string;
  x: number;
  n: number;
  value: number | null;
  lo: number | null;
  hi: number | null;
  low: number | null;
  high: number | null;
  alarm: number | null;
  flag: "thin" | "alarm" | "above" | "below" | "inside" | "open";
}

export interface LedgerResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  population: {
    ledgerPhones: number;
    newPhones: number;
    oldPhones: number;
    mixed: number;
    unknown: number;
    ours: number;
    listPhonesNew: number;
    listPhonesOld: number;
    pagePhonesNew: number;
    pagePhonesOld: number;
  };
  integrity: {
    badValues: string[];
    badRows: number;
    rowsBeforeStamp: number;
    assignedTwice: number;
    declaredPercent: number | null;
    observedNewShare: number | null;
    ratioOff: boolean;
  };
  verdict: { badge: "thin" | "better" | "worse" | "plain" | "amber" | "red"; breached: string[]; switches: string[] };
  recommendation: Recommendation | null;
  readDates: ReadDate[];
  plan: { neededPerArm: number | null; perWeekNew: number; perWeekOld: number; weeksMore: number | null };
  kpis: Kpi[];
  readings: LedgerReading[];
  funnelNew: MechanismStep[];
  funnelOld: MechanismStep[];
  builds: { arm: "new" | "v1"; versionCode: number; phones: number }[];
  leftOut: string[];
}

// ── 1.5.7: the three sections of the release (backend OnboardingArmsReport, AdsSdkReport, SplashInstantReport) ──

export interface StepCell {
  key: string;
  x: number;
  n: number;
  share: number | null;
  lo: number | null;
  hi: number | null;
  fromPrev: number | null;
}

export interface StepDiff {
  key: string;
  comparable: boolean;
  a: StepCell | null;
  b: StepCell | null;
  diff: number | null;
  lo: number | null;
  hi: number | null;
  status: "better" | "worse" | "plain" | "thin" | "none";
}

export interface SectionRecommendation {
  code: string;
  at: string;
  rows: string[];
  switches: string[];
  days: number | null;
}

export interface CohortPopulation {
  dealt: number;
  /** Splash only (0255): dealt not_eligible, counted and never read. */
  notEligible?: number;
  ours: number;
  armChanged: number;
  badArm: number;
  dealtTwice: number;
  pending24: number;
  perArm: Record<string, number>;
}

export interface OnboardingArmRoad {
  arm: string;
  phones: number;
  ladder: StepCell[];
  road: StepCell[];
}

export interface OnboardingComparison {
  arm: string;
  control: string;
  rows: StepDiff[];
  badge: StepDiff["status"];
  recommendation: SectionRecommendation;
  neededPerArm: number | null;
}

export interface OnboardingResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  minPerArm: number;
  population: CohortPopulation;
  builds: { versionCode: number; arms: OnboardingArmRoad[]; comparisons: OnboardingComparison[] }[];
  recommendation: SectionRecommendation | null;
  breached: boolean;
  badValues: string[];
  leftOut: string[];
}

export interface SplashMoney {
  key: string;
  a: number | null;
  b: number | null;
  phonesA: number;
  phonesB: number;
  diff: number | null;
  lo: number | null;
  hi: number | null;
}

export interface SplashArmBlock {
  arm: string;
  phones24: number;
  ladder: StepCell[];
  usdPer1000d1: number | null;
  usdPer1000d7: number | null;
  phones7: number;
  returnDay1: StepCell;
  returnDay7: StepCell;
  g1Day7: StepCell;
  crashOrAnr7: StepCell;
}

export interface SplashResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  minPerArm: number;
  population: CohortPopulation;
  builds: {
    versionCode: number;
    arms: SplashArmBlock[];
    comparison: { rows: StepDiff[]; money: SplashMoney[]; guards: StepDiff[]; badge: StepDiff["status"]; recommendation: SectionRecommendation } | null;
  }[];
  recommendation: SectionRecommendation | null;
  breached: boolean;
  badValues: string[];
  leftOut: string[];
}

export interface AdsFormatRow {
  format: "app_open" | "interstitial" | "banner";
  arm: "legacy" | "nextgen";
  requests: number;
  requestsOwn: number;
  requestsBySdk: number;
  loaded: number;
  loadedOwn: number;
  failed: number;
  fill: number | null;
  fillLoadedOrFailed: number | null;
  shown: number;
  showRate: number | null;
  clicks: number;
  paidRows: number;
  usd: number;
  sinceP50: number | null;
  sinceP90: number | null;
  sinceN: number;
  failedSinceP50: number | null;
  failedSinceP90: number | null;
  sdkWaitP50: number | null;
  sdkWaitP90: number | null;
  sdkWaitN: number;
  reasons: Record<string, number>;
  jsEngine: number;
}

export interface AdsMoney {
  arm: string;
  phoneDays: number;
  impressionRows: number;
  usd: number;
  impressionsPerPhoneDay: number | null;
  usdPer1000PhoneDays: number | null;
  coldStarts: number;
  badExitPhoneDays: number;
}

export interface AdsRule {
  id: string;
  state: "ok" | "breach" | "thin" | "manual";
  windows: number;
  at: string | null;
  value: number | null;
  baseline: number | null;
  limit: number | null;
  detail: string | null;
}

export interface AdsHour {
  at: string;
  requestsNextGen: number;
  requestsLegacy: number;
  appOpenFillNextGen: number | null;
  appOpenFillLegacy: number | null;
  impressionsNextGen: number;
  impressionsLegacy: number;
  usdNextGen: number;
  usdLegacy: number;
  phonesNextGen: number;
  phonesLegacy: number;
}

export interface AdsSdkResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  baselineCode: number;
  firstNextGenCode: number;
  firstNextGenAt: string | null;
  lastNextGenAt: string | null;
  verdict: "HALT" | "KEEP" | "WAIT";
  verdictWhy: string;
  switches: string[];
  formats: AdsFormatRow[];
  money: AdsMoney[];
  splashTimeout: Record<string, number | null>;
  decisions: { arm: string; path: string; outcome: string; rows: number }[];
  rules: AdsRule[];
  hours: AdsHour[];
  integrity: { unstampedRows: number; otherSdkRows: number; unknownFormatRows: number; olderLegacyRows: number };
  researchBaseline: Record<string, number>;
  leftOut: string[];
}

// ── 1.5.7: the "Splash guide" section (decision 0258; backend SplashGuideReport.Response) ──

export interface GuideQuartiles {
  n: number;
  p25: number | null;
  p50: number | null;
  p75: number | null;
}

export interface GuideResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  minPerArm: number;
  population: {
    dealt: number;
    perArm: Record<string, number>;
    notInTest: Record<string, number>;
    ours: number;
    armChanged: number;
    badArm: number;
    pending24: number;
    builds: Record<string, number>;
    ringWithGuideRows: number;
  };
  rows: StepDiff[];
  guards: StepDiff[];
  money: SplashMoney[];
  armGuards: {
    arm: string;
    phones: number;
    splashImpressionsPerPhone: number | null;
    splashTimeoutShare: number | null;
    splashDecisions: number;
    timeOnSplash: GuideQuartiles;
  }[];
  road: {
    dealt: number;
    steps: StepCell[];
    endings: Record<string, number>;
    leaves: { step: string; fromSummary: number; fromStamp: number }[];
    leavePhases: Record<string, number>;
    replayRowsByStep: Record<string, number>;
    replayPhones: number;
    replaysPerShown: number | null;
    demoTapsPerShown: number | null;
    startRate: StepCell;
    watchMs: GuideQuartiles;
    activeMs: GuideQuartiles;
    adStateAtStart: Record<string, number>;
    noRoom: number;
  } | null;
  badge: StepDiff["status"];
  recommendation: SectionRecommendation | null;
  breached: boolean;
  better: string[];
  worse: string[];
  badValues: string[];
  leftOut: string[];
}

// ── 1.5.8: the two splash tests (decision 0259; backend SplashTestsReport.Response, GET /release-impact/splash-tests) ──

export interface SplashTestCell {
  howtoArm: string;
  testArm: string;
  phones: number;
  coldStarts: number;
  invoice24: StepCell;
  g1d1: StepCell;
  leftOnSplash: StepCell;
  startPress: StepCell | null;
  endButtonStarts: number;
  stepsPlayedMean: number | null;
  nextTapsPerShown: number | null;
  watchAgainPerShown: number | null;
  timeToStart: GuideQuartiles;
  timeOnSplash: GuideQuartiles;
  adRequests: number;
  adLoaded: number;
  adShown: number;
  adHeld: number;
  appOpenImpressions: number;
  usd24: number;
  usdPer1000Starts: number | null;
  usdPer1000Phones: number | null;
}

export interface SplashTest {
  key: "ad" | "mode";
  param: string;
  armA: string;
  armB: string;
  switch: string;
  state: "not_started" | "running";
  unassigned: number;
  twoArms: number;
  badValues: string[];
  balance: { a: number; b: number; sharePercentA: number | null; plannedAPercent: number; unbalanced: boolean };
  cells: SplashTestCell[];
  compares: { howtoArm: string; rows: StepDiff[]; money: SplashMoney; verdict: SectionRecommendation }[];
  verdict: "NOT_STARTED" | "BALANCE_BROKEN" | "INTEGRITY_BROKEN" | "ROLL_BACK" | "ITERATE" | "QUESTION" | "KEEP" | "CONTROL" | "WAIT";
  integrity: { heldInHold: number; heldInShow: number; splashShownInHold: number; broken: boolean } | null;
  ringWithArm: number;
  grid: { mode: string; ad: string; phones: number; invoice24: StepCell; startPress: StepCell; usdPer1000Phones: number | null }[];
}

export interface SplashFlow {
  key: "control" | "auto" | "manual";
  phones: number;
  plannedPercent: number;
  sharePercent: number | null;
  invoice24: StepCell;
  g1d1: StepCell;
  startPress: StepCell | null;
  skip: StepCell | null;
  leftOnSplash: StepCell;
  returnDay1: StepCell;
  usdPer1000Phones: number | null;
  timeToFirstInvoice: GuideQuartiles;
}

export interface SplashFlows {
  flows: SplashFlow[];
  compares: { key: "auto" | "manual"; rows: StepDiff[]; money: SplashMoney; verdict: SectionRecommendation | null; switch: string }[];
  chiSquare: number | null;
  balanceBroken: boolean;
  guideNoMode: number;
  guideTwoModes: number;
}

export interface SplashTestsResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  minPerArm: number;
  guidePhones: number;
  tests: SplashTest[];
  leftOut: string[];
  flows: SplashFlows | null;
}

// ── the feature sections (decision 0265): one card per feature ──

export interface FeatureRow {
  id: string;
  group: "number" | "road" | "detail" | "guard";
  unit: "percent" | "seconds";
  a: Cell | null;
  b: Cell | null;
  diff: number | null;
  lo: number | null;
  hi: number | null;
  status: RowStatus;
  atMost: number | null;
  atLeast: number | null;
  tolerance: number | null;
  primary: boolean;
}

export interface FeatureCard {
  id: string;
  firstCode: number;
  switchKey: string | null;
  state: "no_data" | "running";
  base: number;
  baseOld: number | null;
  badge: "no_data" | "thin" | "plain" | "better" | "worse" | "amber" | "red";
  breached: string[];
  recommendation: "KEEP" | "ITERATE" | "ROLL_BACK" | "WAIT";
  rows: FeatureRow[];
}

export interface FeatureResponse {
  state: "not_started" | "running";
  platform: string;
  range: { from: string; to: string };
  computedAt: string;
  stale: boolean;
  truncated: boolean;
  ourPhones: number;
  cards: FeatureCard[];
  readDates: ReadDate[];
  leftOut: string[];
}

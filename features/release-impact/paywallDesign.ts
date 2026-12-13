import type { RowStatus, Unavailable } from "./types";

/**
 * "Paywall: v1 vs v2" (decision 0272, registry 180): the backend's answer of
 * `GET /v1/webpanel/release-impact/paywall-design` and every sentence the owner reads about it. The backend sends codes and
 * numbers only; the words are written here (Roman Urdu, short). Units are PHONES, never rows.
 */

export type Design = "v1" | "v2";

export interface PwRate {
  num: number;
  den: number;
  pct: number | null;
}

export interface PwArm {
  design: Design;
  viewers: number;
  tappers: number;
  pressers: number;
  results: Record<string, number>;
  buyers: number;
  failedPhones: number;
  pricesUnloaded: PwRate;
  netUsdMicros: number;
  netUsd: number;
  netPerViewerUsd: number | null;
  continueRate: PwRate;
  buyRate: PwRate;
  failedShare: PwRate;
}

export interface PwDifference {
  interval: { diff: number; lo: number; hi: number } | null;
  status: RowStatus;
}

export interface PwCountryArm {
  viewers: number;
  tappers: number;
  buyers: number;
  netUsd: number;
}

export interface PaywallDesignResponse {
  state: "not_started" | "running" | "truncated";
  platform: string;
  from: string;
  to: string;
  generatedAt: string;
  stale: boolean;
  truncated: boolean;
  switchKey: string;
  arms: PwArm[];
  comparison: {
    continueRate: PwDifference;
    buyRate: PwDifference;
    netPerViewer: PwDifference;
    failedShare: PwDifference;
    pricesUnloaded: PwDifference;
  } | null;
  sampleRatio: { v1: number; v2: number; v2Share: number | null; expected: number; z: number | null; state: "too_few" | "ok" | "off" };
  verdict: { code: "better" | "worse" | "no_clear" | "data_kam"; basis: string; buyers: number; needBuyers: number };
  flags: string[];
  countries: { country: string; v1: PwCountryArm; v2: PwCountryArm }[];
  unknownViewers: number;
  dataRows: { id: string; count: number }[];
  ourPhones: number;
  minBuyers: number;
}

export const PW_FAIL_TEXT = "Paywall v1 vs v2 ka hisaab load nahi hua.";

export const PW_KIND = {
  label: "Random batwara",
  hint: "Har phone ko uske device bucket se v1 ya v2 mila (50/50). Doono taraf barabar ke phones hain, is liye ye pehle/baad nahi, seedha muqabla hai.",
} as const;

export const PW_EXPECTATION =
  "Ummeed: v2 se net kamai har paywall dekhne wale phone par v1 se kam na ho. Izafe ka koi number release se pehle nahi likha gaya, is liye izafe ka daawa nahi; ye ummeed baad mein likhi gayi hai. 10 kharidar se pehle koi faisla nahi.";

const pct1 = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(1)} %`);
export const pctText = pct1;
export const usd = (v: number | null | undefined, d = 2) => (v == null ? "—" : `$${v.toFixed(d)}`);

/** A signed number with a real minus sign. */
export function signed(v: number, d = 1): string {
  const s = Math.abs(v).toFixed(d);
  return v > 0.0005 ? `+${s}` : v < -0.0005 ? `−${s}` : s;
}

export const ptText = (v: number) => `${signed(v)} pt`;
export const usdSigned = (v: number) => `${v < -0.00005 ? "−" : v > 0.00005 ? "+" : ""}$${Math.abs(v).toFixed(3)}`;

export interface PwChip {
  word: string;
  small: string;
  tone: "good" | "bad" | "neu" | "thin";
}

/** The decision chip (one word, one reason). */
export function verdictChip(r: PaywallDesignResponse): PwChip {
  const v = r.verdict;
  switch (v.code) {
    case "better":
      return { word: "v2 behtar", small: "net kamai per viewer v2 par zyada, poori 95 % hadd ke saath", tone: "good" };
    case "worse":
      return { word: "v2 bura", small: "net kamai per viewer v2 par kam, poori 95 % hadd ke saath", tone: "bad" };
    case "no_clear":
      return { word: "Koi saaf farq nahi", small: `${v.buyers} kharidar; v1 rakhein jab tak farq saaf na ho`, tone: "neu" };
    default:
      return { word: "Data kam", small: `${v.buyers} kharidar; faisle ke liye kam az kam ${v.needBuyers} chahiye`, tone: "thin" };
  }
}

/** The line that names the switch when v2 is worse (a revert of a test, not a weaker paywall). */
export function worseStrip(r: PaywallDesignResponse): string {
  return `v2 se kamai kam hai. Band karne ke liye: Remote Config ${r.switchKey} = false (aap ke haan ke baad). Isse purana paywall wapas aata hai; paywall kamzor nahi hota.`;
}

export const FLAG_WORDS: Record<string, string> = {
  continue_lower: "Continue dabane walay v2 par kam hain (poori 95 % hadd se).",
  buy_rate_lower: "Kharidar v2 par kam hain (poori 95 % hadd se).",
  failed_higher: "Store sheet ka fail hona v2 par 5 point se zyada badha.",
  prices_unloaded_higher: "v2 mein qeemat load na hone wale paywall 5 point se zyada hain.",
  sample_ratio_off: "Batwara 50/50 nahi: nateeje par bharosa mat karein, pehle batwara dekhein.",
};

export function ratioWords(r: PaywallDesignResponse): string {
  const s = r.sampleRatio;
  const n = s.v1 + s.v2;
  if (s.state === "too_few" || s.v2Share == null) return `Batwara: abhi ${n} viewers, 50 se kam, is liye jaancha nahi gaya.`;
  const base = `Batwara: v2 ka hissa ${pct1(s.v2Share * 100)} (v2 ${s.v2} aur v1 ${s.v1} phones, umeed ${pct1(s.expected * 100)}).`;
  return s.state === "off" ? `${base} Ye 50/50 se door hai (z ${s.z}).` : `${base} Theek hai.`;
}

export const ROW_NAMES: Record<string, { name: string; mean: string }> = {
  viewers: { name: "Paywall dekhne wale phones", mean: "Wo phones jin ne paywall khola (har phone ek baar)." },
  tappers: { name: "Continue dabaya", mean: "Dekhne walon mein se jinhon ne Continue dabaya." },
  buyers: { name: "Kharidar", mean: "Dekhne walon mein se jin ka store ka natija 'success' tha." },
  net: { name: "Net kamai per viewer", mean: "Store ki fees ke baad dollar, refund aur test nikal kar, dekhne walon par taqseem. Ye ASAL number hai." },
  unloaded: { name: "Qeemat load nahi hui", mean: "Paywall khula to store se qeematein nahi aayi thin." },
  failed: { name: "Store sheet fail hui", mean: "Continue dabane wale jin ka natija failed ya launch_failed tha." },
};

export const OUTCOME_WORDS: Record<string, string> = {
  success: "Kharid hui",
  user_cancelled: "Khud wapas aaye",
  failed: "Store ne fail kiya",
  pending: "Intezar",
  already_owned: "Pehle se premium",
  launch_failed: "Sheet khuli hi nahi",
};

export const DATA_ROW_WORDS: Record<string, string> = {
  mixed_designs: "Phones jinhon ne dono design dekhe (nikale gaye)",
  outside_range_v1: "v1: Continue ya natija hai, paywall dekhna range se pehle (nikale)",
  outside_range_v2: "v2: Continue ya natija hai, paywall dekhna range se pehle (nikale)",
  outside_range_unknown: "Design maloom nahi, Continue ya natija hai, dekhna range se pehle (nikale)",
  buyers_without_account: "Kharidar jin ka account nahi mila (unki kamai $0 gini gayi)",
};

export const PW_LEFT_OUT = [
  "Ads ki kamai: is section mein nahi; paywall ka design ads ko nahi chhoota. Ads apne sections mein dekhein.",
  "Refund aur cancel: net kamai mein refund shamil nahi (wo nikal diye jate hain); unki alag ginti yahan nahi.",
  "Plan ka mix (haftawar, salana): sirf dollar mein dikhta hai, plan ke naam se alag nahi.",
  "Renewals: kharidar ke baad ki tajdeed ka paisa agar isi range mein aaye to shamil ho sakta hai.",
  "iPhone: paywall ka ye test sirf Android par hai.",
  "Mulk ki lines sirf lead hain, nateeja nahi: har mulk mein phones thode hain.",
];

export function unavailableLine(r: Unavailable): string {
  switch (r) {
    case "computing":
      return "Hisaab ho raha hai… thodi der mein.";
    case "busy":
      return "Server doosra hisaab kar raha hai. Thodi der mein dobara dekhein.";
    case "too_slow":
      return "Hisaab 15 second mein poora nahi hua aur rok diya gaya. Koi adhura number nahi dikhaya.";
    case "error":
      return "Hisaab nahi ho saka. Dobara koshish karein.";
  }
}

/**
 * Every sentence and number format of the Release Impact page (decisions 0228, 0229; the approved mockup
 * kaam/research/release-impact-panel-mockup.html), in Roman Urdu, from the backend's codes. The backend sends codes and
 * numbers only, so wording never needs a backend deploy, and no backend string states an opinion about an ad.
 *
 * Pure: type-only imports, so `tools/release-impact-words-check.mjs` runs it under plain Node.
 */
import type { Cell, Kpi, ReleaseImpactResponse, ReleaseStatus, RowStatus, Unavailable } from "./types";

// ── numbers ──

export const fmt = (n: number | null | undefined): string => (n == null ? "—" : Math.round(n).toLocaleString("en-US"));

/** A signed number with a real minus sign: "+2.0", "−4.0", "0.0". */
export function sg(v: number | null | undefined, d = 1): string {
  if (v == null) return "—";
  const s = Math.abs(v).toFixed(d);
  return v > 0.0005 ? `+${s}` : v < -0.0005 ? `−${s}` : s;
}

export const pct = (v: number | null | undefined, d = 1): string => (v == null ? "—" : `${v.toFixed(d)} %`);

/** The value of one arm in its row's unit. */
export function cellValue(unit: Kpi["unit"], c: Cell | null | undefined): string {
  if (!c || c.value == null) return "—";
  switch (unit) {
    case "percent":
      return pct(c.value);
    case "per1000":
      return `${c.value.toFixed(1)} / 1,000`;
    case "days":
      return `${c.value.toFixed(2)} din`;
    case "usd":
      return usd(c.value);
    case "count":
      return c.value.toFixed(2);
    case "minutes":
      return `${c.value.toFixed(1)} min`;
  }
}

export function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v === 0) return "$0";
  return v < 0.1 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`;
}

/** The count under the value: "30 / 250" for a share, "6,820 phone-din" for money. */
export function cellCount(k: Pick<Kpi, "unit" | "kind" | "id">, c: Cell | null | undefined): string {
  if (!c) return "";
  if (k.kind === "money") {
    if (k.id === "invoices_per_phone") return `${fmt(c.n)} phones`;
    if (k.id === "premium_net_phone") return `${fmt(c.n)} phones · ${fmt(c.extra?.buyers ?? 0)} kharidar`;
    if (k.id === "paywall_net_viewer") return `${fmt(c.n)} viewers · ${fmt(c.extra?.buyers ?? 0)} kharidar`;
    if (k.id === "ltv_phone_7d") return `${fmt(c.n)} phones · ${fmt(c.extra?.buyers ?? 0)} kharidar`;
    const buyers = c.extra?.buyers;
    return `${fmt(c.n)} phone-din${buyers != null ? ` · ${fmt(buyers)} kharidar` : ""}`;
  }
  if (k.kind === "mean" || k.kind === "median") return `${fmt(c.n)} phones`;
  return `${fmt(c.x)} / ${fmt(c.n)}`;
}

export function diffText(k: Kpi): string {
  if (k.diff == null) return "—";
  const u = k.diffUnit === "pp" ? " pt" : k.diffUnit === "pct" ? " %" : k.diffUnit === "count" ? "" : " din";
  return `${sg(k.diff, k.diffUnit === "days" || k.diffUnit === "count" ? 2 : 1)}${u}`;
}

export function intervalText(k: Kpi): string {
  if (k.lo == null || k.hi == null) return "";
  const u = k.diffUnit === "pp" ? " pt" : k.diffUnit === "pct" ? " %" : k.diffUnit === "count" ? "" : " din";
  const d = k.diffUnit === "days" || k.diffUnit === "count" ? 2 : 1;
  return `${sg(k.lo, d)} se ${sg(k.hi, d)}${u}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "19 Oct" in UTC. */
export function day(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "26 Oct 09:20 UTC". */
export function dayTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day(iso)} ${hh}:${mm} UTC`;
}

// ── statuses ──

export const ROW_STATUS: Record<RowStatus, { word: string; icon: "eq" | "warn" | "x" | "clock" | "plug" | "info" | "check" }> = {
  plain: { word: "koi saaf farq nahi", icon: "eq" },
  amber: { word: "dekhte rahein", icon: "warn" },
  red: { word: "hifazat toot gayi", icon: "x" },
  thin: { word: "data kam", icon: "clock" },
  pending: { word: "source baqi", icon: "plug" },
  none: { word: "muqabla nahi", icon: "info" },
  better: { word: "behtar", icon: "check" },
  worse: { word: "bura", icon: "x" },
};

/** The release badge: no Better/Worse on a release (it has no single goal), its guardrails' state instead. */
export const RELEASE_STATUS: Record<ReleaseStatus, { word: string; small: string; cls: string; icon: "check" | "warn" | "x" | "clock" }> = {
  clear: { word: "SAAF", small: "hifazat ki halat · koi toota nahi", cls: "status-clear", icon: "check" },
  watch: { word: "DEKHTE RAHEIN", small: "hifazat ki halat · koi toota nahi", cls: "status-watch", icon: "warn" },
  broken: { word: "HIFAZAT TOOT GAYI", small: "hifazat ki halat", cls: "worse", icon: "x" },
  thin: { word: "DATA KAM HAI", small: "hifazat ki halat · abhi rang nahi", cls: "thin", icon: "clock" },
};

// ── the rows, in words ──

export interface RowWords {
  name: string;
  mean: string;
}

export const ROW_WORDS: Record<string, RowWords> = {
  second_7d: { name: "7 din mein doosri invoice", mean: "pehli invoice banane wale sab phone, poori 7 din ki khidki (primary, 0228)" },
  second_7d_sharers: { name: "7 din mein doosri invoice: sirf share karne wale", mean: "jinhon ne pehli invoice 24 ghante mein share ki (mockup ka number)" },
  second_24h: { name: "24 ghante mein doosri invoice", mean: "72 % doosri invoice pehle hi din banti hain" },
  first_share_24h: { name: "Pehla share, 24 ghante", mean: "card share ke baad aata hai: ye nudge wale guroh mein kam nahi hona chahiye" },
  duplicate_number: { name: "Do invoice ka ek hi number", mean: "ci_save_validation_failed field=invoice_number; target 0" },
  g1_24h: { name: "ASLI invoice, 24 ghante mein", mean: "naye installs: share ya payment (G1)" },
  g1_7d: { name: "ASLI invoice, 7 din mein", mean: "sirf wo phone jin ke 7 din poore hue" },
  pdf_24h: { name: "PDF bheja, 24 ghante mein", mean: "G1 ki alag line (0228): invoice ka PDF save hua" },
  active_days: { name: "Hafte mein kitne din app khola", mean: "naye installs ke pehle 7 din, fi phone (engagement)" },
  real_action_7d: { name: "Asli kaam kiya, 7 din mein", mean: "invoice, share ya payment wale phones (engagement)" },
  uninstall_play: { name: "Uninstall (Play)", mean: "Play ke version-wise uninstall" },
  gone_14d: { name: "Aaye aur 14 din mein phir nahi aaye", mean: "uninstall ka andaza (proxy), Play ka number nahi; kam behtar" },
  return_2_7: { name: "Din 2 se 7 mein wapas aaye", mean: "naye installs, sirf wo jin ke 7 din poore" },
  return_d7: { name: "Din 7 par wapas aaye", mean: "naye installs, saatwen din app khola" },
  return_d30: { name: "Din 30 par wapas aaye", mean: "naye installs, tees din poore hone wale" },
  ltv_phone_day: { name: "LTV: kamai fi phone-din", mean: "ad + premium (store fee ke baad), USD; kharidar saath" },
  ad_phone_day: { name: "Ad ki kamai fi phone-din", mean: "sab formats milakar, USD; ek phone-din 99.5 % par kati" },
  paywall_net_viewer: { name: "Paywall: net kamai fi dekhne wala", mean: "dekhne walon par, USD" },
  anr: { name: "ANR jo user ko dikhe (Play)", mean: "app atakne par 'wait' wala dabba" },
  crash: { name: "Crash (Play)", mean: "app achanak band" },
  errors_seen: { name: "Galti jo user ne dekhi", mean: "phones fi 1,000 active; hamare apne phones nikle" },
  sync_defects: { name: "Sync mein kharabi wale phones", mean: "phones fi 1,000 active; had tay nahi" },
  splash_pass: { name: "Splash se aage nikle", mean: "har cold start par" },
};

export function rowWords(id: string): RowWords {
  return ROW_WORDS[id] ?? SIGNUP_ROW_WORDS[id] ?? { name: id, mean: "" };
}

/** The KPI table's groups, in the order the section shows them (0229: the four goals beside the G1 rows). */
export const GROUPS: { key: string; title: string; sub: string }[] = [
  { key: "primary", title: "Primary", sub: "random: 'is ne kiya' likh sakte hain" },
  { key: "g1", title: "Pehli invoice (G1)", sub: "naye installs" },
  { key: "ledger_guard", title: "Hifazat · Statement aur galti (Ledgers)", sub: "statement ka kaam kam na ho, na bigre; galti na barhe" },
  { key: "stay", title: "Hifazat · App mein rehna", sub: "exit ki tasdeeq gire to log tang hue" },
  { key: "engagement", title: "Maqsad 1 · Engagement", sub: "app kitna istemal hua" },
  { key: "uninstall", title: "Maqsad 2 · Uninstall", sub: "kam behtar" },
  { key: "retention", title: "Maqsad 3 · Retention", sub: "din 2-7 hifazati number bhi hai" },
  { key: "ltv", title: "Maqsad 4 · LTV", sub: "ad aur paywall: hifazati number bhi, dono taraf hamesha" },
  { key: "premium", title: "Hifazat · Premium", sub: "paywall aur kharidar" },
  { key: "trust", title: "Hifazat · Bharosa (G3)", sub: "crash, ANR, galti, sync" },
  { key: "speed", title: "Hifazat · Raftaar", sub: "" },
];

export function minText(k: Kpi): string {
  if (k.status === "pending") return k.pending === "play_source" ? "Play version-wise" : "";
  if (k.min == null) return "—";
  const unit =
    k.kind === "rate"
      ? "phones har taraf"
      : k.id === "splash_pass"
        ? "cold starts har taraf"
        : k.id === "paywall_net_viewer" || k.id === "premium_net_phone"
          ? "kharidar har taraf"
          : k.id === "invoices_per_phone" || k.id === "ltv_phone_7d"
            ? "phones har taraf"
          : k.kind === "money"
            ? "phone-din + 50 phones"
            : "phones har taraf";
  return `kam az kam ${fmt(k.min)} ${unit}`;
}

/** What a row says when it is pending: never a number. */
export function pendingNote(k: Kpi): string {
  return k.pending === "play_source" ? "Play ka source baqi" : "abhi nahi";
}

/** The switch named under a red row. Never "remove an ad or a paywall" (monetisation rule). */
export function breachWords(key: string | null): string {
  switch (key) {
    case null:
      return "";
    case "signup_exit_invite_enabled":
      return "Band karne ke liye: Remote Config signup_exit_invite_enabled = false (exit dialog purana ho jata hai).";
    case "nudges_holdout_percent":
      return "Band karne ke liye: Remote Config nudges_holdout_percent = 100 (sab phone control mein, teeno nudge band).";
    case "first_forms_order":
      return "Band karne ke liye: Remote Config first_forms_order = control (jo phone abhi pehli invoice tak nahi pahunche, aaj ki sheets par wapas).";
    case "first_invoice_post_arm":
      return "Band karne ke liye: Remote Config first_invoice_post_arm = today (preview khud nahi khulta, aaj jaisa).";
    case "first_invoice_gate_move_percent":
      return "Wapas karne ke liye: Remote Config first_invoice_gate_move_percent = 0 (dialog phir save se pehle; ad wahi rehta hai, band nahi hota).";
    case "ledger_design_v2_enabled":
      return "Band karne ke liye: Remote Config ledger_design_v2_enabled = false (sab purane Ledgers par), ya ledger_design_v2_percent = 0 (koi naye look mein nahi). Dono chahiye the, is liye ek bhi band kare to purana look.";
    case "halt_staged_rollout":
      return "Aap ka kaam: Play Console mein staged rollout rok dein (koi Remote Config switch nahi).";
    case "question_owner":
      return "Kamai giri: ye faisla aap ka hai, sawal ki shakal mein. Kamai aur nuqsan dono number saath; koi 'ad hata dein' ka mashwara nahi.";
    default:
      return `Band karne ke liye: Remote Config ${key} = false.`;
  }
}

// ── the section's sentences ──

export function comparisonWords(c: "staged" | "before_after"): string {
  return c === "staged" ? "Staged rollout · naye installs · Play ne chuna" : 'Pehle / baad · "jura hua", "is ne kiya" nahi';
}

export function balanceWords(r: ReleaseImpactResponse): string | null {
  const b = r.section.balance;
  if (b.state === "failed") {
    return `Muqabla badla: "pehle / baad, jura hua". ${r.section.currentName} ka pehli baar khulne mein hissa ${pct(b.share)} hai jab rollout ${b.rolloutPercent} % likha hai. Play naye installs ko us hisaab se nahi baant raha, is liye "saath saath" muqabla jaiz nahi. Label badal gaya.`;
  }
  return null;
}

/** The "Nateeja" line: what happened, with the G1 row the chip picked. */
export function resultLine(r: ReleaseImpactResponse, g1Id: "g1_24h" | "g1_7d"): string {
  const s = r.section;
  const red = s.kpis.filter((k) => k.status === "red");
  const amber = s.kpis.filter((k) => k.status === "amber");
  const pending = s.kpis.filter((k) => k.status === "pending").length;
  const g = s.kpis.find((k) => k.id === g1Id);
  const parts: string[] = [];
  parts.push(red.length ? `${red.length} hifazati number toota` : "koi toota nahi");
  if (g) {
    if (g.status === "thin") parts.push(`${rowWords(g.id).name}: data kam (n ${fmt(g.a?.n)} · ${fmt(g.b?.n)})`);
    else if (g.diff != null) parts.push(`${rowWords(g.id).name} ${diffText(g)} (hadd ${intervalText(g)}): ${ROW_STATUS[g.status].word}`);
  }
  if (amber.length) parts.push(`${amber.length} par dekhte rahein`);
  if (pending) parts.push(`${pending} ka source baqi (Play)`);
  return parts.join(". ") + ".";
}

export function recommendationWords(r: ReleaseImpactResponse): { title: string; body: string; tone: "neu" | "bad" | "warn" } | null {
  const rec = r.section.recommendation;
  if (!rec) return null;
  const at = rec.at === "24h" ? "24 ghante" : rec.at === "7d" ? "din 7" : "din 30";
  const names = rec.rows.map((id) => rowWords(id).name).join(", ");
  switch (rec.code) {
    case "KEEP":
      return { title: `Sifarish (${at}): KEEP.`, body: "Hifazati number saaf; koi switch band karne ki zaroorat nahi.", tone: "neu" };
    case "WAIT":
      return {
        title: `Sifarish (${at}): WAIT.`,
        body: `${names}: ginti abhi kam${rec.days != null ? (rec.days > 365 ? ", aaj ki raftaar par ek saal se zyada" : `, takreeban ${rec.days} din aur`) : ""}. Koi hifazati number toota nahi, koi switch band karne ki zaroorat nahi.`,
        tone: "neu",
      };
    case "ITERATE":
      return {
        title: `Sifarish (${at}): ITERATE, aap se sawal.`,
        body: `${names} neeche gaya, koi hifazati had nahi tooti. Kya ye qeemat qubool hai, ya agli release mein is qadam ko theek karein? Koi ad ya paywall hataane ka mashwara nahi.`,
        tone: "warn",
      };
    case "ROLL_BACK":
      return {
        title: `Sifarish (${at}): ROLL BACK.`,
        body: `${names}: poori 95 % hadd hifazati had ke buri taraf. ${rec.switches.map(breachWords).join(" ")}`,
        tone: "bad",
      };
  }
}

export function unavailableText(r: Unavailable): string {
  switch (r) {
    case "computing":
      return "Hisaab ho raha hai… Ye bhaari hisaab hai: server 15 second tak le sakta hai. Adhura number kabhi nahi dikhaya jata.";
    case "busy":
      return "Server abhi doosra hisaab kar raha hai. Thodi der mein dobara dekhein.";
    case "too_slow":
      return "Hisaab 15 second mein poora nahi hua aur rok diya gaya. Koi adhura number nahi dikhaya. Chhota waqt chunein ya 2 minute baad dobara.";
    case "error":
      return "Hisaab nahi ho saka. Koi adhura ya purana number nahi dikhaya gaya. Dobara koshish karein; phir bhi na ho to Health Centre dekhein.";
  }
}

export const HOW_COUNTED: string[] = [
  "Naye installs: jin ka pehli baar khulna (first open) is waqt mein hua, release build, Android; ek phone ek baar, pehle build par (update karne wala apne pehle build mein rehta hai).",
  "24 ghante / 7 din / 14 / 30 din ke number sirf un phones par jin ki khidki poori ho gayi; baqi 'intezar' mein, kisi hisaab mein nahi.",
  "Active phone: jis ne us din app khola (cold start ya foreground). Phone-din: ek phone ka ek din.",
  "Hamare apne phones aur test devices (do list) har ginti se bahar; kitne nikale wo upar likha hai.",
  "Rang sirf tab jab har taraf kam az kam ginti poori: 200 phones aur 10 natije; phones fi 1,000 par 2,000; kamai par 500 phone-din aur 50 phones; paywall par 10 kharidar.",
  "Hifazati number tab toota jab poori 95 % hadd had ke buri taraf: galtiyan +50 %, din 2-7 wapsi −2 pt, ad ki kamai −3 %, ASLI invoice −1.5 pt, splash −2 pt.",
  "Ad ki kamai hamare apne ad_impression_value se (USD); AdMob ki apni kamai: source baqi. Play ke ANR, crash aur uninstall: source baqi.",
];

// ── round 2: the "Doosri invoice" section (decision 0227) ──

/** The same goal rows, read from the first invoice instead of the first open. */
export const SECOND_INVOICE_ROW_WORDS: Record<string, RowWords> = {
  active_days: { name: "Hafte mein kitne din app khola", mean: "pehli invoice ke baad 7 din, fi phone (engagement)" },
  gone_14d: { name: "Pehli invoice ke baad 14 din mein phir nahi aaye", mean: "uninstall ka andaza (proxy), Play ka number nahi; kam behtar" },
  return_2_7: { name: "Din 2 se 7 mein wapas aaye", mean: "pehli invoice ke baad, sirf poori khidki wale" },
  return_d7: { name: "Din 7 par wapas aaye", mean: "pehli invoice ke saatwen din" },
  return_d30: { name: "Din 30 par wapas aaye", mean: "pehli invoice ke tees din baad" },
  ltv_phone_day: { name: "LTV: kamai fi phone-din", mean: "pehli invoice ke 7 din: ad + premium, USD; kharidar saath" },
  ad_phone_day: { name: "Ad ki kamai fi phone-din", mean: "pehli invoice ke 7 din, dono guroh (koi gate nahi badla)" },
};

export function secondInvoiceRowWords(id: string): RowWords {
  return SECOND_INVOICE_ROW_WORDS[id] ?? rowWords(id);
}

export const MECHANISM_WORDS: Record<string, { nudge: string; name: string }> = {
  card_shown: { nudge: "A", name: "card dikha (pehle share ke baad)" },
  card_pressed: { nudge: "A", name: "card dabaya" },
  card_copy_saved: { nudge: "A", name: "card se copy save hui (origin=repeat)" },
  repeat_opened: { nudge: "B", name: "list par Repeat dabaya (khula)" },
  repeat_failed: { nudge: "B", name: "Repeat nakaam (fi Repeat dabana)" },
  optin_shown: { nudge: "C", name: "reminder ka sawal dikha" },
  optin_on: { nudge: "C", name: "Remind me" },
  permission_denied: { nudge: "C", name: "notification ki ijazat nahi mili" },
  reminder_shared: { nudge: "C", name: "reminder bheja (purpose=reminder)" },
  reminder_stopped: { nudge: "C", name: "reminders band kiye" },
  second_repeat_origin: { nudge: "A+B", name: "doosri invoice copy se bani" },
};

export const SECOND_INVOICE_BADGE: Record<string, { word: string; small: string; cls: string; icon: "check" | "warn" | "x" | "clock" | "eq" }> = {
  not_started: { word: "ABHI SHURU NAHI", small: "is waqt mein koi guroh nahi", cls: "thin", icon: "clock" },
  thin: { word: "DATA KAM HAI", small: "Not enough data", cls: "thin", icon: "clock" },
  better: { word: "BEHTAR", small: "Better", cls: "better", icon: "check" },
  worse: { word: "BURA", small: "Worse", cls: "worse", icon: "x" },
  plain: { word: "KOI SAAF FARQ NAHI", small: "No clear difference", cls: "status-clear", icon: "eq" },
};

/** The "Nateeja" line of the section, from codes. */
export function secondInvoiceResult(r: import("./types").SecondInvoiceResponse): string {
  if (r.state === "not_started") return "Abhi koi phone nudge ke kisi guroh mein nahi aaya: koi number nahi.";
  const k = r.kpis.find((x) => x.id === "second_7d");
  if (!k || k.a?.n == null) return "Abhi koi number nahi.";
  if (!k.a.n && !k.b?.n) return "Abhi kisi phone ke 7 din poore nahi hue: koi number nahi.";
  const head = `${pct(k.a.value)} bamuqabla ${pct(k.b?.value)} (n ${fmt(k.a.n)} · ${fmt(k.b?.n)})`;
  if (k.status === "thin") return `${head}: ginti kam, dhundla. Faisla nahi.`;
  return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: ${ROW_STATUS[k.status].word}.`;
}

// ── round 3: the "Signup at exit" section (decision 0232) ──

export const SIGNUP_ROW_WORDS: Record<string, RowWords> = {
  signup_14d: { name: "14 din mein account banaya ya sign in kiya", mean: "eligible guest phones, poori 14 din ki khidki (primary, 0232)" },
  signup_7d: { name: "7 din mein account", mean: "parhne ki tareekh, faisla nahi" },
  signup_1d: { name: "24 ghante mein account", mean: "parhne ki tareekh, faisla nahi" },
  exit_confirmed: { name: "Exit ki tasdeeq (exit dialog par)", mean: "app_exit_confirmed bamuqabla app_exit_cancelled; −3 pt se zyada girna = tang karna" },
  invoices_per_phone: { name: "Invoices fi phone, 14 din", mean: "eligible hone ke baad; −5 % had (G1)" },
  shared_14d: { name: "Share karne wale phones, 14 din", mean: "confirmed share (reminder ka nahi); −5 % had (G1)" },
  paywall_seen: { name: "Paywall dekhne wale phones, 14 din", mean: "premium_scr; −3 % had" },
  premium_net_phone: { name: "Premium net kamai fi phone, 14 din", mean: "USD, store fee ke baad; 10 kharidar se kam: kabhi laal nahi" },
  merge_failed: { name: "Guest ka kaam account mein na juda", mean: "sign-in galti ya merge nakaam; target 0, koi bhi izafa = bura" },
  errors_seen_phones: { name: "Galti dekhne wale phones, 14 din", mean: "error_shown; +50 % had" },
  gone_14d: { name: "Eligible hone ke baad 14 din mein phir nahi aaye", mean: "uninstall ka andaza (proxy); +2 pt had; kam behtar" },
  active_days: { name: "14 din mein kitne din app khola", mean: "eligible hone ke baad, fi phone (engagement)" },
  return_d7_signed: { name: "Din 7 par wapas: account wale bamuqabla bina account", mean: "sirf bayan, faisla nahi (dono guroh milakar)" },
  return_d30_signed: { name: "Din 30 par wapas: account wale bamuqabla bina account", mean: "sirf bayan, faisla nahi" },
  ltv_phone_day: { name: "LTV: kamai fi phone-din, 14 din", mean: "ad + premium, USD; kharidar saath" },
  ad_phone_day: { name: "Ad ki kamai fi phone-din, 14 din", mean: "sab formats, dono guroh; −3 % had" },
};

export function signupRowWords(id: string): RowWords {
  return SIGNUP_ROW_WORDS[id] ?? rowWords(id);
}

export const SIGNUP_MECHANISM_WORDS: Record<string, string> = {
  invite_shown: "Exit par dawat dikhi",
  signin_pressed: "Google ya email dabaya",
  signin_done: "Sign-in poora (email: baad mein account bana)",
  work_joined: "Guest ka kaam account mein juda (guest_data_merged)",
  stay_pressed: "Stay dabaya",
  exit_pressed: "Exit dabaya",
  cancelled: "Google sign-in beech mein chhoda",
  error: "Google sign-in mein galti",
};

export const SIGNUP_LEVEL_WORDS: Record<string, string> = { at_risk: "At risk", better: "Better", safe: "Safe", unknown: "maloom nahi" };

export function signupResult(r: import("./types").SignupInviteResponse): string {
  if (r.state === "not_started") return "Is waqt mein kisi guest phone ko dawat ka guroh nahi mila: koi number nahi.";
  const k = r.kpis.find((x) => x.id === "signup_14d");
  if (!k || k.a?.n == null) return "Abhi koi number nahi.";
  if (!k.a.n && !k.b?.n) return "Abhi kisi phone ke 14 din poore nahi hue: koi number nahi.";
  const head = `${pct(k.a.value)} bamuqabla ${pct(k.b?.value)} (n ${fmt(k.a.n)} · ${fmt(k.b?.n)})`;
  if (k.status === "thin") return `${head}: ginti kam, dhundla. Faisla nahi.`;
  return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: ${ROW_STATUS[k.status].word}.`;
}

/** "takreeban N hafte aur", or plainly more than a year at today's pace. */
export function weeksText(weeks: number, what: string): string {
  return weeks > 52 ? `${what}: aaj ki raftaar par ek saal se zyada` : `${what} mein takreeban ${weeks} hafte aur`;
}

// ── round 4: the "First invoice gate" section (decision 0233) ──

export const GATE_ROW_WORDS: Record<string, RowWords> = {
  g1_24h: { name: "ASLI invoice, 24 ghante mein", mean: "pehli baar khulne se: share (reminder nahi) ya payment (primary, 0233)" },
  created_24h: { name: "Invoice bani, 24 ghante mein", mean: "pehli baar khulne se; plan isi par (18 % se +4 pt)" },
  g1_7d: { name: "ASLI invoice, 7 din mein", mean: "parhne ki tareekh, faisla nahi" },
  created_7d: { name: "Invoice bani, 7 din mein", mean: "parhne ki tareekh, faisla nahi" },
  return_d2_7: { name: "Din 2 se 7 mein wapas aaye", mean: "−2 pt had" },
  return_d7: { name: "Din 7 par wapas aaye", mean: "−2 pt had" },
  errors_seen_phones: { name: "Galti dekhne wale phones, 7 din", mean: "error_shown; +50 % had" },
  paywall_seen_7d: { name: "Paywall dekhne wale phones, 7 din", mean: "har darwaze se; 0233 mein had tay nahi: zyada se zyada peela" },
  premium_door_7d: { name: "Dialog se \"Go premium\" dabane wale, 7 din", mean: "dono jagah (save se pehle ya dashboard par); had tay nahi" },
  buyers_7d: { name: "Kharidar, 7 din", mean: "10 kharidar se kam: kabhi laal nahi; had tay nahi" },
  active_days: { name: "Pehle 7 din mein kitne din app khola", mean: "naye phones, fi phone (engagement)" },
  gone_14d: { name: "Aaye aur 14 din mein phir nahi aaye", mean: "uninstall ka andaza (proxy); kam behtar" },
  return_d30: { name: "Din 30 par wapas aaye", mean: "naye phones, tees din poore hone wale" },
  ltv_phone_7d: { name: "LTV: kamai fi naya phone, 7 din", mean: "ad + premium, USD; qeemat ka number: rang nahi, faisla aap ka" },
};

export function gateRowWords(id: string): RowWords {
  return GATE_ROW_WORDS[id] ?? rowWords(id);
}

export const GATE_OUTCOME_WORDS: Record<string, string> = {
  shown: "Dikha, koi chunao nahi pahuncha",
  ad_watched: "\"Ad dekhein\" dabaya (ad ka flow khatam; ad dikhna zaroori nahi)",
  premium_tapped: "\"Go premium\" dabaya",
  dismissed: "Band kiya (cross, back ya bahar)",
  not_reached: "Kabhi nahi dikha",
  other: "Na-maloom outcome (data ki galti)",
};

export const GATE_REASON_WORDS: Record<string, string> = {
  left_app: "save ke baad app band (dashboard tak nahi aaye)",
  premium: "tab tak premium",
  gate_off: "saved_invoice_inter_enable band",
};

export const GATE_POSITION_WORDS: Record<string, string> = {
  before_save: "Save se pehle",
  after_save_dashboard: "Save ke baad, dashboard par",
  none: "Jagah nahi likhi (estimate / share gate)",
};

/** The "Nateeja" line of the section, from codes. */
export function gateResult(r: import("./types").FirstGateResponse): string {
  if (r.state === "not_started") return "Is waqt mein kisi naye phone ko gate ka guroh nahi mila: koi number nahi.";
  const k = r.kpis.find((x) => x.id === "g1_24h");
  if (!k || k.a?.n == null) return "Abhi koi number nahi.";
  if (!k.a.n && !k.b?.n) return "Abhi kisi phone ke 24 ghante poore nahi hue: koi number nahi.";
  const head = `${pct(k.a.value)} bamuqabla ${pct(k.b?.value)} (n ${fmt(k.a.n)} · ${fmt(k.b?.n)})`;
  if (k.status === "thin") return `${head}: ginti kam, dhundla. Faisla nahi.`;
  return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: ${ROW_STATUS[k.status].word}.`;
}

/** Signed dollars: "+$1.20", "−$10.00". */
export function usdSigned(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${v > 0.0005 ? "+" : v < -0.0005 ? "−" : ""}$${Math.abs(v).toFixed(2)}`;
}

/**
 * The price as the owner reads it (0233): ad money and first shares per 1,000 new phones, side by side, and a question.
 * Never a verdict, never "remove the gate".
 */
export function gatePriceSentence(p: import("./types").FirstGatePrice): string {
  if (p.thin || p.usdDiffPer1000 == null || p.extraSharesPer1000 == null) {
    return `Qeemat abhi dhundli: ${fmt(p.phonesMove)} · ${fmt(p.phonesShow)} phones jin ke 7 din poore, ${fmt(p.adPhonesMove)} · ${fmt(p.adPhonesShow)} ad wale. Dono taraf 200 phone aur 50 ad wale phone hon to jumla banega.`;
  }
  const money = p.usdDiffPer1000 < 0 ? `$${Math.abs(p.usdDiffPer1000).toFixed(2)} kam` : `$${p.usdDiffPer1000.toFixed(2)} zyada`;
  const shares = p.extraSharesPer1000 < 0 ? `${Math.abs(p.extraSharesPer1000).toFixed(1)} pehle share kam` : `${p.extraSharesPer1000.toFixed(1)} pehle share zyada`;
  return (
    `Move wale guroh ne har 1,000 naye phones par pehle ${p.horizonDays} din mein ad se ${money} kamaya (hadd ${usdSigned(p.usdDiffLo)} se ${usdSigned(p.usdDiffHi)}) ` +
    `aur ${shares} paaye (hadd ${sg(p.extraSharesLo)} se ${sg(p.extraSharesHi)}). Kya ye sauda aap ko qubool hai? Faisla aap ka.`
  );
}

/** The section's recommendation: ITERATE here is the price question to the owner (0233 "Verdict handling"), never KEEP. */
export function gateRecommendationWords(r: import("./types").FirstGateResponse): { title: string; body: string; tone: "neu" | "bad" | "warn" } | null {
  const rec = r.recommendation;
  if (!rec) return null;
  const at = rec.at === "24h" ? "24 ghante" : rec.at === "7d" ? "din 7" : rec.at === "14d" ? "din 14" : "din 30";
  const names = rec.rows.map((id) => gateRowWords(id).name).join(", ");
  switch (rec.code) {
    case "WAIT":
      return {
        title: `Sifarish (${at}): WAIT.`,
        body: `${names}: ginti abhi kam${rec.days != null ? (rec.days > 365 ? ", aaj ki raftaar par ek saal se zyada" : `, takreeban ${rec.days} din aur`) : ""}. Koi hifazati number toota nahi.`,
        tone: "neu",
      };
    case "ROLL_BACK":
      return {
        title: `Sifarish (${at}): ROLL BACK.`,
        body: `${rec.rows.map((id) => gateRowWords(id).name).join(", ")}: poori 95 % hadd hifazati had ke buri taraf. ${rec.switches.map(breachWords).join(" ")}`,
        tone: "bad",
      };
    default:
      return {
        title: `Sifarish (${at}): ITERATE, aap se sawal.`,
        body: `${names} ka nateeja aur qeemat upar saath saath hain. Koi hifazati had nahi tooti. Gate ki jagah ka faisla aap ka: koi ad ya paywall hataane ka mashwara nahi.`,
        tone: "warn",
      };
  }
}

// ── round 5: the "First invoice forms" section (decision 0234) ──

export const FORMS_ARM_WORDS: Record<string, string> = {
  control: "Control (aaj ki teen sheets)",
  order_a: "Order A: item, business, client",
  order_b: "Order B: business, item, client",
  order_c: "Order C: business, client, item",
  inline: "Inline: card hi field (0252)",
  today: "Aaj jaisa",
  preview_first: "Preview pehle",
  none: "guroh nahi",
};

export const FORMS_TAB_WORDS: Record<string, string> = { item: "Item", business: "Business", client: "Client" };

export const FORMS_STEP_WORDS: Record<string, string> = {
  typed: "Kuch likha (pehla harf)",
  create_pressed: "Create invoice dabaya",
  completed: "Teeno likhe gaye (completed)",
  save_pressed: "Save dabaya",
  invoice_created: "Invoice bani, 24 ghante",
  g1: "ASLI invoice (share ya payment), 24 ghante",
};

export const FORMS_ROW_WORDS: Record<string, RowWords> = {
  g1_24h: { name: "ASLI invoice, 24 ghante mein", mean: "pehli baar khulne se: share (reminder nahi) ya payment (primary, 0234); −2 pt se zyada girna = toot" },
  created_24h: { name: "Invoice bani, 24 ghante mein", mean: "pehli baar khulne se (plan: 18 % se +4 pt)" },
  g1_7d: { name: "ASLI invoice, 7 din mein", mean: "parhne ki tareekh, faisla nahi" },
  created_7d: { name: "Invoice bani, 7 din mein", mean: "parhne ki tareekh, faisla nahi" },
  time_to_invoice: { name: "Pehli baar khulne se invoice tak (median)", mean: "+20 % had; median ki hadd nahi, is liye zyada se zyada peela" },
  return_d2_7: { name: "Din 2 se 7 mein wapas aaye", mean: "uninstall ka andaza; −2 pt had" },
  errors_seen_phones: { name: "Galti dekhne wale phones, 7 din", mean: "error_shown; +50 % had" },
  paywall_seen_7d: { name: "Paywall dekhne wale phones, 7 din", mean: "0234 mein had tay nahi: zyada se zyada peela" },
  buyers_7d: { name: "Kharidar, 7 din", mean: "10 kharidar se kam: kabhi laal nahi" },
  active_days: { name: "Pehle 7 din mein kitne din app khola", mean: "naye phones, fi phone (engagement)" },
  gone_14d: { name: "Aaye aur 14 din mein phir nahi aaye", mean: "uninstall ka andaza (proxy); kam behtar" },
  return_d30: { name: "Din 30 par wapas aaye", mean: "naye phones, tees din poore hone wale" },
  ltv_phone_7d: { name: "LTV: kamai fi naya phone, 7 din", mean: "ad + premium, USD; sirf bayan, rang nahi" },
};

export function formsRowWords(id: string): RowWords {
  return FORMS_ROW_WORDS[id] ?? rowWords(id);
}

/** One comparison's "Nateeja" line, from codes; G1 only. */
export function formsResult(c: import("./types").FormsComparison): string {
  const k = c.kpis.find((x) => x.id === "g1_24h");
  if (!k || k.a?.n == null) return "Abhi koi number nahi.";
  if (!k.a.n && !k.b?.n) return "Abhi kisi phone ke 24 ghante poore nahi hue: koi number nahi.";
  const head = `${pct(k.a.value)} bamuqabla ${pct(k.b?.value)} (n ${fmt(k.a.n)} · ${fmt(k.b?.n)})`;
  if (k.status === "thin") return `${head}: ginti kam, dhundla. Faisla nahi.`;
  if (k.status === "red") return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: G1 −2 pt se zyada gira, toot.`;
  return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: ${ROW_STATUS[k.status].word}.`;
}

export function formsRecommendationWords(c: import("./types").FormsComparison): { title: string; body: string; tone: "neu" | "bad" | "warn" } | null {
  const rec = c.recommendation;
  if (!rec) return null;
  const at = rec.at === "24h" ? "24 ghante" : rec.at === "7d" ? "din 7" : rec.at === "14d" ? "din 14" : "din 30";
  const names = rec.rows.map((id) => formsRowWords(id).name).join(", ");
  switch (rec.code) {
    case "KEEP":
      return { title: `Sifarish (${at}): KEEP.`, body: "Koi hifazati number nahi toota. Agla order ya poora rollout aap ka faisla hai.", tone: "neu" };
    case "WAIT":
      return {
        title: `Sifarish (${at}): WAIT.`,
        body: `${names}: ginti abhi kam${rec.days != null ? (rec.days > 365 ? ", aaj ki raftaar par ek saal se zyada" : `, takreeban ${rec.days} din aur`) : ""}. Koi hifazati number toota nahi.`,
        tone: "neu",
      };
    case "ITERATE":
      return { title: `Sifarish (${at}): ITERATE, aap se sawal.`, body: `${names} neeche gaya, koi hifazati had nahi tooti. Kya ye qeemat qubool hai? Koi ad ya paywall hataane ka mashwara nahi.`, tone: "warn" };
    case "ROLL_BACK":
      return { title: `Sifarish (${at}): ROLL BACK.`, body: `${names}: poori 95 % hadd had ke buri taraf. ${rec.switches.map(breachWords).join(" ")}`, tone: "bad" };
  }
}

/** "1.2 s", "45 s", "3.5 min". */
export function msText(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)} s`;
  if (ms < 120_000) return `${Math.round(ms / 1000)} s`;
  return `${(ms / 60_000).toFixed(1)} min`;
}

// ── the glance layer (owner, 2026-12-01: "ye bohat ziyada texty ho gaya hy, isko presentational form main hona chahye") ──
// The visible part of every section is a verdict chip and a few big numbers; every sentence above stays on the page,
// behind the "Ye numbers kaise gine gaye" fold of the same section.

/** Short names for the big-number tiles. The long name and its meaning stay in the tile's tooltip and in the fold's table. */
export const SHORT_LABEL: Record<string, string> = {
  g1_24h: "ASLI invoice, 24 ghante",
  g1_7d: "ASLI invoice, 7 din",
  created_24h: "Invoice bani, 24 ghante",
  created_7d: "Invoice bani, 7 din",
  pdf_24h: "PDF bheja, 24 ghante",
  second_7d: "Doosri invoice, 7 din",
  second_7d_sharers: "Doosri invoice: share karne walon mein",
  second_24h: "Doosri invoice, 24 ghante",
  first_share_24h: "Pehla share, 24 ghante",
  duplicate_number: "Do invoice, ek number",
  signup_14d: "Account, 14 din",
  signup_7d: "Account, 7 din",
  signup_1d: "Account, 24 ghante",
  exit_confirmed: "Exit ki tasdeeq",
  shared_14d: "Share karne wale, 14 din",
  invoices_per_phone: "Invoices fi phone",
  paywall_seen: "Paywall dekha, 14 din",
  paywall_seen_7d: "Paywall dekha, 7 din",
  buyers_7d: "Kharidar, 7 din",
  merge_failed: "Guest ka kaam na juda",
  active_days: "App ke din, hafte mein",
  real_action_7d: "Asli kaam, 7 din",
  gone_14d: "14 din mein phir nahi aaye",
  return_2_7: "Din 2-7 wapas",
  return_d2_7: "Din 2-7 wapas",
  return_d7: "Din 7 wapas",
  return_d30: "Din 30 wapas",
  ltv_phone_day: "Kamai fi phone-din",
  ltv_phone_7d: "Kamai fi naya phone",
  ad_phone_day: "Ad ki kamai fi phone-din",
  errors_seen: "Galtiyan fi 1,000",
  errors_seen_phones: "Galti dekhne wale",
  sync_defects: "Sync ki kharabi fi 1,000",
  splash_pass: "Splash se aage nikle",
  time_to_invoice: "Invoice tak (median)",
  page_phone_share: "Client page khola",
  pages_per_phone: "Client page fi phone",
  statement_open_share: "Statement khola",
  statement_phone_share: "Share/Print/Download",
  statement_taps_per_open: "Statement tap fi 1,000 page",
  statement_failed: "Statement fail",
  errors_ledger: "Ledger galtiyan fi 1,000",
};

export function shortLabel(id: string, wordsFor: (id: string) => RowWords = rowWords): string {
  return SHORT_LABEL[id] ?? wordsFor(id).name;
}

/** "din 7", "24 ghante": the read date a recommendation was made at. */
export function atWord(at: string): string {
  return at === "24h" ? "24 ghante" : at === "7d" ? "din 7" : at === "14d" ? "din 14" : "din 30";
}

export type ChipTone = "good" | "neu" | "warn" | "bad" | "thin";
export interface VerdictChipData {
  word: string;
  en: string;
  tone: ChipTone;
  icon: "check" | "clock" | "warn" | "x" | "info";
  small: string;
}

/**
 * The one decision chip of a section, in plain Urdu: KEEP = RAKHEIN, ITERATE = SUDHAAREIN, ROLL_BACK = WAPAS LEIN, WAIT =
 * INTEZAR. A broken guardrail always reads WAPAS LEIN, whatever else is said (release-impact agent: a breach overrides).
 * No recommendation yet is said as such, never as a colour.
 */
export function verdictChip(rec: { code: string; at: string; days: number | null } | null, breached: boolean): VerdictChipData {
  if (breached || rec?.code === "ROLL_BACK") {
    return { word: "WAPAS LEIN", en: "ROLL BACK", tone: "bad", icon: "x", small: "hifazati number toota: switch neeche likha hai" };
  }
  if (!rec) return { word: "ABHI NAHI", en: "no advice yet", tone: "thin", icon: "clock", small: "sifarish parhne ki tareekh par" };
  const at = atWord(rec.at);
  switch (rec.code) {
    case "KEEP":
      return { word: "RAKHEIN", en: "KEEP", tone: "good", icon: "check", small: `${at} ki parhai · hifazat saaf` };
    case "ITERATE":
      return { word: "SUDHAAREIN", en: "ITERATE", tone: "warn", icon: "warn", small: `${at} ki parhai · aap se sawal` };
    default:
      return {
        word: "INTEZAR",
        en: "WAIT",
        tone: "neu",
        icon: "clock",
        small: `${at} ki parhai · ${rec.days == null ? "ginti kam" : rec.days > 365 ? "ek saal se zyada lagega" : `takreeban ${rec.days} din aur`}`,
      };
  }
}

/** The tone a tile's difference is drawn in: only the backend's own status colours it, a thin or plain row stays neutral. */
export function deltaTone(s: RowStatus): "good" | "bad" | "warn" | "neu" {
  return s === "better" ? "good" : s === "worse" || s === "red" ? "bad" : s === "amber" ? "warn" : "neu";
}

/** "kam az kam 200 phones har taraf" etc. for a tooltip: the long name, what it means, the interval, the minimum. */
export function tileTooltip(k: Kpi, w: RowWords): string {
  const parts = [w.name, w.mean, k.lo != null && k.hi != null ? `95 % hadd: ${intervalText(k)}` : "", minText(k) ? `Ginti ki hadd: ${minText(k)}` : ""];
  return parts.filter(Boolean).join(" · ");
}

/** The chip a section shows: not started says so, otherwise the recommendation in plain Urdu. */
export function sectionChip(state: "not_started" | "running", rec: { code: string; at: string; days: number | null } | null, breached: boolean): VerdictChipData {
  if (state === "not_started") return { word: "ABHI SHURU NAHI", en: "not started", tone: "thin", icon: "clock", small: "is waqt mein koi guroh nahi" };
  return verdictChip(rec, breached);
}


// ── round 6: the "Ledgers" section (decisions 0243, 0254; registry 161) ──

export const LEDGER_ROW_WORDS: Record<string, RowWords> = {
  page_phone_share: { name: "Client page kholne wale phones", mean: "jin phones ne Ledgers ki list kholi, un mein se kitnon ne kam az kam ek client ka page khola (primary); 10 pt se zyada girna = toot" },
  pages_per_phone: { name: "Client page fi list-wala phone", mean: "har list-wale phone ke client page kholne ki ginti ka ausat" },
  statement_open_share: { name: "Statement screen kholi", mean: "client page kholne wale phones mein se jinhon ne statement (Share, Print, Download wali screen) kholi; kam nahi hona chahiye" },
  statement_phone_share: { name: "Share, Print ya Download dabaya", mean: "client page kholne wale phones mein se jinhon ne statement par in teeno mein se koi dabaya; kam nahi hona chahiye (hifazati number)" },
  statement_taps_per_open: { name: "Statement ke tap fi 1,000 client page", mean: "sirf dikhaya jata hai, rang nahi: ek phone kai page kholta hai, is liye is par hadd bharosemand nahi" },
  statement_failed: { name: "Statement bana nahi (ya print/save fail)", mean: "saved + sent + failed nateejon mein se failed; naye look ki hadd 2 %, usse oopar bharosa toot raha hai (G3)" },
  errors_ledger: { name: "Ledger par galti dekhne wale phones", mean: "error_shown subject=ledger, har 1,000 phones par; +50 % se zyada barhna = toot" },
};

export function ledgerRowWords(id: string): RowWords {
  return LEDGER_ROW_WORDS[id] ?? rowWords(id);
}

export const LEDGER_FUNNEL_WORDS: Record<string, string> = {
  list_opened: "Ledgers list kholi",
  page_opened: "Client ka page khola",
  statement_opened: "Statement screen kholi",
  statement_tapped: "Share, Print ya Download dabaya",
};

/** The new look's own controls: name, the declared band (decision 0243) and what an alarm means. */
export const LEDGER_READING_WORDS: Record<string, { name: string; band: string; alarm: string; of: "list" | "page" | "filter" | "rows" }> = {
  filter_used: { name: "Filter istemal kiya", band: "10 se 25 %", alarm: "40 % se zyada: default tarteeb galat hai", of: "list" },
  sort_used: { name: "Tarteeb (sort) badli", band: "koi hadd nahi", alarm: "", of: "list" },
  search_cleared: { name: "Search ka x dabaya", band: "koi hadd nahi", alarm: "", of: "list" },
  filter_cleared: { name: "Filter ka x dabaya (filter lagane walon mein)", band: "10 % se kam", alarm: "10 % se zyada: filter wo chhupa raha hai jo log dekhna chahte hain", of: "filter" },
  period_opened: { name: "Period bar kholi", band: "koi hadd nahi", alarm: "", of: "page" },
  period_preset: { name: "All time ke ilawa period chuna", band: "5 se 15 %", alarm: "40 % se zyada: All time galat default hai", of: "page" },
  period_custom: { name: "Custom tareekhein chunin", band: "koi hadd nahi", alarm: "", of: "page" },
  rows_switch: { name: "Picture se Rows par gaye", band: "chhota (15 % tak)", alarm: "40 % se zyada: picture default ke taur par kaam nahi kar rahi, rows wapas default karein ya zoom barhayein", of: "page" },
  back_to_picture: { name: "Rows se wapas Picture par (usi visit mein)", band: "kam", alarm: "", of: "rows" },
  zoom_in: { name: "Picture zoom ki (sirf button; pinch aur double tap ginti mein nahi)", band: "15 se 40 %", alarm: "60 % se zyada: picture zoom kar ke parhi ja rahi hai, default size chhota hai", of: "page" },
  statement_button: { name: "Kaghaz ka icon dabaya (statement)", band: "kam par asli", alarm: "", of: "page" },
};

export const LEDGER_FLAG_WORDS: Record<string, { word: string; tone: "good" | "bad" | "warn" | "neu" }> = {
  thin: { word: "data kam", tone: "neu" },
  alarm: { word: "hadd paar", tone: "bad" },
  above: { word: "band se oopar", tone: "warn" },
  below: { word: "band se neeche", tone: "warn" },
  inside: { word: "band ke andar", tone: "good" },
  open: { word: "koi hadd nahi", tone: "neu" },
};

export const LEDGER_LEFT_OUT: Record<string, string> = {
  crash_anr: "Crash aur ANR: Play ka source baqi (version-wise); look ke guroh se alag karna Play se mumkin nahi.",
  uninstall: "Uninstall: Play ka figure baqi; guroh ke hisaab se uninstall nahi parha ja sakta (guroh sirf wo phones hain jinhon ne Ledgers khola).",
  retention: "Din 1 / din 7 wapsi: Ledgers khulne wale guroh ke hisaab se nahi banayi; pura Release Impact scorecard build ke hisaab se hai.",
  ad_money: "Ad ki kamai fi user-din: Ledgers ke andar banner hai; guroh ke hisaab se ad rows jodna abhi nahi bana. Naya look chalane se pehle ye dono taraf dekhna baqi hai.",
  g1: "Pehli asli invoice (G1): Ledgers purane users ka hissa hai, naye install ka nahi; G1 is section ka sawal nahi.",
  statement_shared_result: "Statement share hua ya nahi: system chooser sirf chunav batata hai, nateeja nahi; Download aur Print ke nateeje (pdf_*_result) parhe jate hain.",
};

/** The "Nateeja" line of the section, from codes. */
export function ledgerResult(r: import("./types").LedgerResponse): string {
  if (r.state === "not_started") return "Abhi kisi phone ke Ledgers par design (v1 ya v2) ka nishan nahi aaya: koi number nahi.";
  const k = r.kpis.find((x) => x.id === "page_phone_share");
  if (!k || k.a?.n == null) return "Abhi koi number nahi.";
  const head = `${pct(k.a.value)} bamuqabla ${pct(k.b?.value)} (n ${fmt(k.a.n)} · ${fmt(k.b?.n)})`;
  if (k.status === "thin") return `${head}: ginti kam, dhundla. Faisla nahi.`;
  if (k.status === "red") return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: client dhoondna 10 pt se zyada kam hua, toot.`;
  return `${head}: farq ${diffText(k)}, hadd ${intervalText(k)}: ${ROW_STATUS[k.status].word}.`;
}

export function ledgerRecommendationWords(r: import("./types").LedgerResponse): { title: string; body: string; tone: "neu" | "bad" | "warn" } | null {
  const rec = r.recommendation;
  if (!rec) return null;
  const at = atWord(rec.at);
  const name = (id: string) => LEDGER_ROW_WORDS[id]?.name ?? LEDGER_READING_WORDS[id]?.name ?? id;
  const names = rec.rows.map(name).join(", ");
  switch (rec.code) {
    case "KEEP":
      return { title: `Sifarish (${at}): KEEP.`, body: "Naya look behtar hai aur koi hifazati number nahi toota. Poora rollout aap ka faisla hai.", tone: "neu" };
    case "WAIT":
      return { title: `Sifarish (${at}): WAIT.`, body: `${names}: ginti abhi kam${r.plan.weeksMore != null ? `, takreeban ${r.plan.weeksMore} hafte aur` : ""}. Koi hifazati number toota nahi.`, tone: "neu" };
    case "ITERATE":
      if (rec.rows.length === 1 && rec.rows[0] === "page_phone_share") {
        return {
          title: `Sifarish (${at}): koi saaf farq nahi.`,
          body: "Naya look client dhoondne mein na behtar hai na bura. Jab tak behtar na dikhe purana look rakhein, jab tak aap naya look uski saaf-suthrai ki wajah se na chunen. Koi hifazati number nahi toota.",
          tone: "warn",
        };
      }
      return { title: `Sifarish (${at}): ITERATE, aap se sawal.`, body: `${names}: hadd ya hifazati number ke kareeb. Neeche dekhein ke kaun sa control apni hadd se bahar hai. Koi ad ya paywall hataane ka mashwara nahi.`, tone: "warn" };
    case "ROLL_BACK":
      return { title: `Sifarish (${at}): ROLL BACK.`, body: `${names}: poori 95 % hadd had ke buri taraf. ${rec.switches.map(breachWords).join(" ")}`, tone: "bad" };
  }
}


// ── 1.5.7: Onboarding by arm, Ads SDK, Splash instant start (registry 162-164) ──

export const ARM_157_WORDS: Record<string, string> = {
  inline: "Inline (card hi field)",
  control: "Control (aaj ki 3 sheets)",
  order_a: "Tabs A (item pehle)",
  order_b: "Tabs B (business pehle)",
  order_c: "Tabs C (business, client)",
  instant: "Foran shuru",
  not_eligible: "Test se bahar",
};

export const armWord = (arm: string): string => ARM_157_WORDS[arm] ?? arm;

export const STEP_157_WORDS: Record<string, string> = {
  dealt: "Create screen par pahuncha (arm yahin mila)",
  opened: "App khola (step 1)",
  first_screen: "Splash se aage nikla (step 2)",
  invoice_screen: "Invoice screen tak pahuncha (step 3)",
  business_form: "Business form tak (step 4)",
  business_saved: "Business save hua (step 5)",
  client: "Client add hua (step 6)",
  item: "Item add hua (step 7)",
  invoice: "Invoice save dabaya / bani (step 8)",
  invoice_saved: "Pehli invoice save hui (24 ghante): asal number",
  press_1: "Qadam 1 par aage badha",
  press_2: "Qadam 2 par aage badha",
  press_3: "Qadam 3 par aage badha",
  press_4: "Qadam 4 (price) par Add item",
  forms_completed: "Form poora hua (first_forms_completed)",
  return_day1: "Agle din wapas aaya (deal ke din + 1, UTC)",
  return_day7: "7wein din wapas aaya (deal ke din + 7, UTC)",
  g1_24h: "G1: pakka share ya payment (24 ghante)",
  g1_7d: "G1: pakka share ya payment (7 din)",
  crash_anr_7d: "Crash ya ANR (7 din, apna signal)",
  usd_24h: "Ad kamai fi 1,000 naye phone, 24 ghante",
  usd_7d: "Ad kamai fi 1,000 naye phone, 7 din",
};

export const stepWord = (k: string): string => STEP_157_WORDS[k] ?? k;

/** The state of one difference: a colour only with n, "data kam" below the floor, "milta nahi" when the step differs by arm. */
export function diffStatus(s: string): { word: string; cls: string } {
  switch (s) {
    case "better":
      return { word: "behtar", cls: "plain" };
    case "worse":
      return { word: "bura", cls: "red" };
    case "plain":
      return { word: "saaf farq nahi", cls: "plain" };
    case "none":
      return { word: "arms mein milta nahi", cls: "thin" };
    default:
      return { word: "data kam", cls: "thin" };
  }
}

export const LEFT_OUT_157: Record<string, string> = {
  business_not_comparable:
    "Business ke qadam (4, 5) arms mein milaye nahi jate: inline business ka naam pehle puchta hai aur foran save karta hai, tabs Create par, aaj ki sheets tab jab user wo sheet khole. Har arm mein dikhaye jate hain, farq nahi nikala jata.",
  steps_1_to_3_given:
    "Step 1-3 (app khola, splash se aage, create screen) har arm wale phone ne kiye hain: arm create screen khulte hi milta hai, is liye inka farq nahi.",
  invoice_rung_counts_press:
    "Step 8 journey ki apni definition hai (ci_save_clicked dabana bhi gina jata hai). Asal number invoice_created_success hai (pehli invoice save hui).",
  ads_money_elsewhere: "Is test ki ad kamai yahan nahi: First invoice forms section mein 7 din ki kamai fi 1,000 phone hai.",
  ios_not_dealt: "iPhone ko ye test nahi milta; Android aur iOS kabhi milaye nahi jate.",
  play_vitals_manual: "Play ke crash aur ANR rate (vitals) API se nahi aate: Play Console mein khud dekhein. Yahan sirf hamara apna prev_exit signal hai.",
  splash_seconds_not_exposed: "Splash par kitne second ruka, ye abhi har phone ke liye nahi parha jata (firstScreenMs journey mein band hai).",
  not_eligible_not_compared: "'Test se bahar' (not_eligible: har update hone wala phone returning_open, premium, consent) test mein nahi: sirf gine jate hain, unka rasta nahi parha jata (0255).",
  uninstall_play_only: "Uninstall har arm ke hisaab se nahi milta: sirf Play Console mein, haath se (0255).",
  money_by_format_elsewhere: "Ad kamai format ke hisaab se (App Open / interstitial / banner) aur clicks fi phone: Ads SDK section mein build ke hisaab se; arm ke hisaab se abhi sirf kul kamai.",
  decision_pending: "App agent ka decision (0248 ke baad wala number) abhi nahi likha gaya: ye section kaam ke hukam (spec) par bana hai; decision aane par lafz aur hadd mila lein.",
  admob_money_truth: "Asal kamai AdMob API batata hai; ad_impression_value app ka apna andaza hai (precision 3).",
  meta_tROAS: "Meta ke tROAS par asar yahan nahi dikhta.",
  latency_rule_whole_range: "Halt rule 6 ka latency hissa (App Open median) poore waqt par parha jata hai, ghante ke hisaab se nahi: ek ghante mein rows kam hoti hain.",
  ios_not_in_it: "iOS ka SDK alag hai: is section mein nahi.",
};

export const ADS_RULE_WORDS: Record<string, { name: string; limit: string }> = {
  paid_rows: { name: "Har dikhaye ad ki kamai row + sdk ka nishan", limit: "30+ dikhaye ad par 0 kamai row, ya naye build ki row bina sdk = toot" },
  fill_app_open: { name: "App Open fill (hamari requests)", limit: "54 % se kam = toot (legacy 64.4 %)" },
  fill_interstitial: { name: "Interstitial fill (hamari requests)", limit: "65 % se kam = toot (legacy 76.8 %)" },
  fill_banner: { name: "Banner loaded / (loaded + failed)", limit: "25 % se kam = toot (legacy 32.6 %)" },
  impressions_per_phone_day: { name: "Impressions fi phone-din", limit: "1.5.6 (120) ke 80 % se kam = toot (wahi ghante)" },
  money_per_phone_day: { name: "Ad kamai fi 1,000 phone-din", limit: "1.5.6 (120) ke 85 % se kam, 12 ghante = toot" },
  play_vitals: { name: "Play vitals: crash aur ANR", limit: "crash 1.09 %, ANR 0.47 % se oopar = toot (Play Console)" },
  splash_timeout: { name: "Splash par ad ka intezar khatam (load_timeout)", limit: "58 % se zyada = toot (legacy 48 %)" },
  app_open_latency: { name: "App Open load ka median waqt", limit: "1.5.6 (120) ke 1.5 guna se zyada = toot" },
};

export function adsRuleState(s: string): { word: string; cls: string } {
  switch (s) {
    case "ok":
      return { word: "theek", cls: "plain" };
    case "breach":
      return { word: "TOOTA", cls: "red" };
    case "manual":
      return { word: "khud dekhein", cls: "amber" };
    default:
      return { word: "data kam", cls: "thin" };
  }
}

export function adsVerdictChip(state: string, verdict: string, why: string): VerdictChipData {
  if (state === "not_started") return { word: "ABHI SHURU NAHI", en: "not started", tone: "thin", icon: "clock", small: "Next-Gen (sdk=nextgen) ki koi row nahi aayi" };
  if (verdict === "HALT") return { word: "ROKEIN", en: "HALT", tone: "bad", icon: "x", small: "Play Console mein rollout rokein: neeche toota rule" };
  if (verdict === "KEEP") return { word: "RAKHEIN", en: "KEEP", tone: "good", icon: "check", small: "72 ghante, chhe ke chhe rule saaf" };
  const small =
    why === "no_qualifying_window"
      ? "6 ghante mein 300 requests abhi nahi aayin"
      : why === "under_72h"
        ? "72 ghante poore hone tak hourly parhein"
        : "data kam";
  return { word: "INTEZAR", en: "WAIT", tone: "neu", icon: "clock", small };
}

export const FORMAT_WORDS: Record<string, string> = { app_open: "App Open", interstitial: "Interstitial (save)", banner: "Banner" };
export const SDK_WORDS: Record<string, string> = { legacy: "Purana SDK (1.5.6 (120))", nextgen: "Next-Gen (sdk=nextgen)" };

/** "1.2 s" for a duration in milliseconds. */
export const secs = (ms: number | null | undefined): string => (ms == null ? "—" : `${(ms / 1000).toFixed(1)} s`);

/** The splash test's arms: its control is today's splash, not today's sheets. */
export const splashArmWord = (arm: string): string => (arm === "control" ? "Control (aaj ka splash)" : armWord(arm));

// ── 1.5.7: the "Splash guide" section (decision 0258; registry 165) ──

export const GUIDE_WORDS: Record<string, string> = {
  invoice_24h: "Pehli invoice (24 ghante): asal number",
  invoice_7d: "Pehli invoice (7 din)",
  g1_24h: "G1: pakka share ya payment (24 ghante)",
  g1_7d: "G1: pakka share ya payment (7 din)",
  left_on_splash: "Splash par hi chhor gaye (24 ghante mein pehli screen nahi)",
  return_day1: "Agle din wapas aaya (deal ke din + 1, UTC)",
  return_day7: "7wein din wapas aaya (deal ke din + 7, UTC)",
  crash_anr_7d: "Crash ya ANR (7 din, apna signal)",
  paywall_7d: "Premium screen dekhi (7 din)",
  dealt: "Guide mila (dealt)",
  shown: "Guide dikha",
  step_business: "Qadam: Business tak chala",
  step_client: "Qadam: Client tak chala",
  step_item: "Qadam: Item tak chala",
  step_invoice: "Qadam: Invoice tak chala",
  start_tapped: "Start dabaya",
  start_tapped_end: "Start dabaya",
  left_app: "App chhor di (summary aayi)",
  killed: "App band (summary nahi, sirf leave ka nishan)",
  stood_down: "Link ne rasta le liya",
  unknown: "Maloom nahi (na summary, na nishan)",
};

export const guideWord = (k: string): string => GUIDE_WORDS[k] ?? k;

export const GUIDE_LEFT_OUT: Record<string, string> = {
  killed_app_from_stamp: "App band ho jaye to howto_ended nahi aata: us phone ka qadam aakhri app_background / session_break / exit dialog ke nishan (howto_step) se liya jata hai.",
  app_paused_left_out: "app_paused nahi gina jata: howto_phase=ad ke saath wo home button bhi ho sakta hai; asal chhorna app_background hai.",
  play_vitals_manual: "Play ke crash aur ANR rate API se nahi aate: Play Console mein khud dekhein; yahan apna prev_exit signal hai.",
  uninstall_play_only: "Uninstall har arm ke hisaab se nahi milta: sirf Play Console mein, haath se.",
  ring_has_no_road: "Ring (aaj ka splash) wale phones ka guide ka rasta hota hi nahi: un ke liye sirf nateeje aur hifazati number.",
  first_open_build_switch: "Pehli baar khulne wale phone ke paas Remote Config ki fetched value nahi hoti: un ke liye asal switch build hai (code mein 50 %).",
};

// ── 1.5.8: the two splash tests (decision 0259) ──

/** The arm words the owner reads; the codes stay in the table headers. */
export const SPLASH_TEST_ARM: Record<string, string> = {
  hold: "Ad roka (hold)",
  show: "Ad dikha (show)",
  manual: "Manual (khud dabaein)",
  auto: "Auto (khud chale)",
};

export const SPLASH_TEST_LEFT_OUT: Record<string, string> = {
  interactions_not_computed: "Dono tests ka aapas ka asar (interaction) abhi nahi gina: phones kam hain, sirf 4 khane dikhaye hain",
  landing_resume_impressions_by_path: "Landing / resume par ad (roka hua ad baad mein aaya?) path ke hisaab se abhi alag nahi",
  ad_clicks: "Ad clicks fi impression abhi nahi",
  uninstall_proxy: "Uninstall ka andaza (din 1-7 koi event nahi) abhi nahi; Play ke uninstall per arm milte hi nahi",
  sync_failed: "sync_failed fi phone abhi nahi",
  premium_views: "Premium screen views per arm abhi nahi",
  time_to_first_tap_any: "Pehla tap (kisi bhi button ka) abhi nahi; Start tak waqt dikhaya hai",
  seven_day_rows: "7 din wali qataren (pehli invoice, kamai, din 7 wapsi) abhi sirf 24 ghante",
  pill_no_before: "Peela 'Create my invoice' pill: dono arms mein hai, is ka asar alag nahi napa ja sakta",
  play_vitals_manual: "Play vitals per arm nahi milte (haath se)",
  first_open_build_switch: "Pehli baar khulne wale phone ke paas fetched value nahi hoti: un ke liye asal switch build hai",
};

/**
 * One sentence per test, from its verdict code and its numbers. The ad test is always the owner's QUESTION: this panel never
 * says "remove the ad" (or anything like it); a held ad that costs first invoices says "stop holding" (everyone sees the ad).
 */
export function splashTestSentence(t: {
  key: string;
  verdict: string;
  switch: string;
  compares: { rows: { key: string; a: { share: number | null } | null; b: { share: number | null } | null; diff: number | null; lo: number | null; hi: number | null }[]; money: { diff: number | null; lo: number | null; hi: number | null } }[];
}): string {
  const c = t.compares[0];
  const r = c?.rows.find((x) => x.key === "invoice_24h");
  const a = r?.a?.share == null ? "—" : `${r.a.share.toFixed(1)} %`;
  const b = r?.b?.share == null ? "—" : `${r.b.share.toFixed(1)} %`;
  const farq = r?.diff == null ? "—" : `${sg(r.diff)} pt`;
  const range = r?.lo == null || r?.hi == null ? "" : `, range ${sg(r.lo)} se ${sg(r.hi)}`;
  const m = c?.money;
  const money = m?.diff == null ? "—" : `${sg(m.diff, 2)} $`;
  const isAd = t.key === "ad";
  const [na, nb] = isAd ? ["hold", "show"] : ["manual", "auto"];
  switch (t.verdict) {
    case "NOT_STARTED":
      return "Abhi data nahi: kisi guide wale phone par ye param nahi aaya.";
    case "BALANCE_BROKEN":
      return "Baant kharab hai (arms ka hissa plan se bahut door), nateeja na parhein. App ka deal check karein.";
    case "INTEGRITY_BROKEN":
      return "Roka hua ad sahi nahi ruka (show phone par held_by_test, ya hold phone par splash ad dikha): nateeja na parhein.";
    case "WAIT":
      return `Data kam: har arm mein kam az kam 100 phones chahiye. Abhi ${na} ${a} vs ${nb} ${b}.`;
    case "ROLL_BACK":
      return isAd
        ? `Ad rokne se nuqsan: hold ${a} vs show ${b} (farq ${farq}${range}). Hold band karein: ${t.switch} = 0 (sab ko ad pehle ki tarah).`
        : `Manual se nuqsan: manual ${a} vs auto ${b} (farq ${farq}${range}). Manual band karein: ${t.switch} = 0 (sab auto).`;
    case "ITERATE":
    case "QUESTION":
      return isAd
        ? `Hold wale phones mein pehli invoice ${a} vs show ${b} (farq ${farq}${range}). Is ki qeemat: ad kamai ${money} fi 1,000 phones (24 ghante). Kya aap ye qeemat dena chahte hain? Faisla aap ka hai.`
        : `Manual mein pehli invoice ${a} vs auto ${b} (farq ${farq}${range}), lekin ad kamai ${money} fi 1,000 phones. Kya ye qeemat theek hai? Faisla aap ka hai.`;
    case "KEEP":
      return `Manual behtar: pehli invoice ${a} vs auto ${b} (farq ${farq}${range}), kamai kam nahi hui. Manual rakhein.`;
    case "CONTROL":
      return isAd
        ? `Ad dikhane ya rokne se pehli invoice mein saaf farq nahi mila (${a} vs ${b}). Show (aaj wala) hi rakhein.`
        : `Manual aur auto mein saaf farq nahi mila (${a} vs ${b}). Auto (aaj wala) hi rakhein.`;
    default:
      return "—";
  }
}

/** The chip of one splash test (0259): the money trade is SUDHAAREIN with "aap se sawal", never a colour of its own. */
export function splashTestChip(key: string, verdict: string): VerdictChipData {
  const t = key === "ad" ? "Test 1 (ad)" : "Test 2 (tareeqa)";
  const control = key === "ad" ? "show (aaj wala)" : "auto (aaj wala)";
  switch (verdict) {
    case "NOT_STARTED":
      return { word: "ABHI SHURU NAHI", en: "not started", tone: "thin", icon: "clock", small: `${t}: koi phone nahi` };
    case "BALANCE_BROKEN":
    case "INTEGRITY_BROKEN":
      return { word: "ABHI NAHI", en: "do not read", tone: "bad", icon: "x", small: `${t}: ${verdict === "BALANCE_BROKEN" ? "baant kharab" : "roka hua ad sahi nahi ruka"}, nateeja na parhein` };
    case "ROLL_BACK":
      return { word: "WAPAS LEIN", en: "ROLL BACK", tone: "bad", icon: "x", small: `${t}: switch neeche likha hai` };
    case "ITERATE":
    case "QUESTION":
      return { word: "SUDHAAREIN", en: "QUESTION", tone: "warn", icon: "warn", small: `${t}: aap se sawal (kamai vs pehli invoice)` };
    case "KEEP":
      return { word: "RAKHEIN", en: "KEEP", tone: "good", icon: "check", small: `${t}: manual rakhein` };
    case "CONTROL":
      return { word: "AAJ WALA RAKHEIN", en: "KEEP CONTROL", tone: "thin", icon: "info", small: `${t}: saaf farq nahi, ${control}` };
    default:
      return { word: "INTEZAR", en: "WAIT", tone: "thin", icon: "clock", small: `${t}: data kam (100 fi arm)` };
  }
}

/** The three flows (owner 2026-12-04): no guide 50 % (control), auto guide 25 %, manual guide 25 %. */
export const SPLASH_FLOW_WORDS: Record<string, string> = {
  control: "Guide nahi (control)",
  auto: "Auto guide",
  manual: "Manual guide",
};

/** One flow against the control: the guide's own verdict rules (0258), the switch named; a money trade is the owner's question. */
export function splashFlowChip(key: string, code: string | null, broken: boolean): VerdictChipData {
  const t = SPLASH_FLOW_WORDS[key] ?? key;
  if (broken) return { word: "ABHI NAHI", en: "do not read", tone: "bad", icon: "x", small: `${t}: baant kharab (50/25/25 se door), nateeja na parhein` };
  switch (code) {
    case "ROLL_BACK":
      return { word: "WAPAS LEIN", en: "ROLL BACK", tone: "bad", icon: "x", small: `${t} vs control: switch neeche likha hai` };
    case "ITERATE":
      return { word: "SUDHAAREIN", en: "QUESTION", tone: "warn", icon: "warn", small: `${t} vs control: aap se sawal (kamai vs pehli invoice)` };
    case "KEEP":
      return { word: "RAKHEIN", en: "KEEP", tone: "good", icon: "check", small: `${t} vs control: pehli invoice behtar` };
    case null:
      return { word: "ABHI NAHI", en: "no advice yet", tone: "thin", icon: "clock", small: `${t}: koi phone nahi` };
    default:
      return { word: "INTEZAR", en: "WAIT", tone: "thin", icon: "clock", small: `${t} vs control: saaf farq nahi / data kam` };
  }
}

export function splashFlowSentence(key: string, code: string | null, sw: string, row: { a: { share: number | null } | null; b: { share: number | null } | null; diff: number | null; lo: number | null; hi: number | null } | undefined, moneyDiff: number | null): string {
  const t = SPLASH_FLOW_WORDS[key] ?? key;
  const a = row?.a?.share == null ? "—" : `${row.a.share.toFixed(1)} %`;
  const b = row?.b?.share == null ? "—" : `${row.b.share.toFixed(1)} %`;
  const range = row?.lo == null || row?.hi == null ? "" : `, range ${sg(row.lo)} se ${sg(row.hi)}`;
  const base = `${t}: pehli invoice ${a} vs control ${b} (farq ${row?.diff == null ? "—" : `${sg(row.diff)} pt`}${range})`;
  switch (code) {
    case "ROLL_BACK":
      return `${base}. Hifazati number toota: ${sw} = 0.`;
    case "ITERATE":
      return `${base}, lekin ad kamai ${moneyDiff == null ? "—" : `${sg(moneyDiff, 2)} $`} fi 1,000 phones. Kya ye qeemat theek hai? Faisla aap ka hai.`;
    case "KEEP":
      return `${base}. Kamai kam nahi hui: rakhein.`;
    default:
      return `${base}. Abhi faisla nahi.`;
  }
}

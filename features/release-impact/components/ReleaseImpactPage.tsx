"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Navbar from "@/components/Navbar";
import { isUnauthorizedError } from "@/lib/api";
import { clearAccessToken } from "@/lib/auth";
import { releaseImpactApi } from "../api";
import type { RangeChoice, ReleaseImpactResponse, ScoreRow, Win } from "../types";
import {
  HOW_COUNTED,
  RELEASE_STATUS,
  balanceWords,
  breachWords,
  cellCount,
  cellValue,
  comparisonWords,
  day,
  dayTime,
  fmt,
  pct,
  recommendationWords,
  resultLine,
  rowWords,
  sectionChip,
  unavailableText,
} from "../words";
import { BalanceChart, CohortChart, DailyChart, FunnelChart, TimelineChart, seriesColour } from "./Charts";
import { KpiTable } from "./KpiTable";
import LoadStatsStrip from "./LoadStatsStrip";
import { UpdatingNote, useSectionRead } from "./Cohort157";
import { loadStats } from "../loadStats";
import FirstInvoiceFormsSection from "./FirstInvoiceFormsSection";
import FirstInvoiceGateSection from "./FirstInvoiceGateSection";
import AdsSdkSection from "./AdsSdkSection";
import FeatureSection from "./FeatureSection";
import LedgersSection from "./LedgersSection";
import OnboardingArmsSection from "./OnboardingArmsSection";
import PaywallDesignSection from "./PaywallDesignSection";
import SplashGuideSection from "./SplashGuideSection";
import SplashTestsSection from "./SplashTestsSection";
import SplashInstantSection from "./SplashInstantSection";
import SecondInvoiceSection from "./SecondInvoiceSection";
import SignupAtExitSection from "./SignupAtExitSection";
import { WinContext } from "./WinContext";
import { Icon, StatusPill, cx } from "./shared";
import { ArmKey, CountChip, Fold, KpiTile, SectionTop, TileGrid, VerdictChip } from "./Visual";

const RANGES: { r: RangeChoice; label: string }[] = [
  { r: "since", label: "Release shuru se" },
  { r: 7, label: "Pichhle 7 din" },
  { r: 14, label: "Pichhle 14 din" },
  { r: 30, label: "Pichhle 30 din" },
];


/**
 * The Release Impact page (decisions 0228 round one and 0229; the approved mockup of 2026-10-19). Read only: the
 * timeline of releases, the scorecard of the same guardrails and four goals for every release, and the current release
 * against the one before it. One request per range; the 24 ghante / 7 din chips only choose which G1 reading is shown.
 */
export default function ReleaseImpactPage() {
  const router = useRouter();
  const [range, setRange] = useState<RangeChoice>("since");
  const [win, setWin] = useState<Win>("24h");
  // The main section's release (decision 0261): null = the newest live release, which the page opens on.
  const [release, setRelease] = useState<number | null>(null);
  // A new run of load statistics when the page opens (before the sections' own requests start).
  useState(() => {
    loadStats.start();
    return 0;
  });
  const [silence, setSilence] = useState<{ status: string; summary: string } | null>(null);

  const onFail = useCallback(
    (e: unknown): boolean => {
      if (isUnauthorizedError(e)) {
        clearAccessToken({ sessionExpired: true });
        router.replace("/login");
        return true;
      }
      return false;
    },
    [router],
  );

  // The main report reads like every section (owner, 2026-12-05): the last answer from this browser at once, short bounded
  // retries, never a spinner that waits for ever.
  const readMain = useCallback((r: RangeChoice) => releaseImpactApi.get(r, release), [release]);
  const { current, retry } = useSectionRead<ReleaseImpactResponse>(
    readMain,
    range,
    onFail,
    "Release Impact load nahi hua.",
    release == null ? "main report" : `main report ${release}`,
    release == null ? "" : String(release),
  );

  // The silence check lives in the Health Centre; this page shows only one strip and the way there (mockup frame 5).
  useEffect(() => {
    let cancelled = false;
    loadStats
      .track("health strip", () => releaseImpactApi.silence())
      .then((s) => !cancelled && setSilence(s))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const data = current?.kind === "ok" ? current.data : null;

  return (
    <main className="app-shell">
      <Sidebar />
      <div className="app-main">
        <Navbar title="Release Impact" />
        <section className="content-wrap">
          <WinContext.Provider value={win}>
          <div className={cx("root")}>
            <LoadStatsStrip />
            <header className={cx("top")}>
              <h1>Release Impact</h1>
              <p className={cx("lead")}>Har release: behtar ya bura, kitna, aur ab kya karein.</p>
              <Meta data={data} />
            </header>

            <div className={cx("filters")} role="toolbar" aria-label="Filters">
              {/* Not buttons: nothing here can be switched (owner, 2026-12-06: a button that changes nothing is a toy). */}
              <div className={cx("fgrp")} aria-label="Platform">
                <span className={cx("chip")} title="Ye page abhi sirf Android ke phones padhta hai. iPhone ki apni qatar neeche timeline mein hai, kyunke naye iPhone bohat kam hain.">
                  <Icon name="phone" />
                  Sirf Android
                </span>
              </div>
              <div className={cx("fgrp")} role="group" aria-label="Waqt: ASLI invoice ki kaunsi reading">
                {(["24h", "7d"] as Win[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={cx("chip")}
                    aria-pressed={win === w}
                    title={w === "24h" ? "Pehle 24 ghante ki reading: isi par faisla hota hai" : "Pehle 7 din ki reading: sirf parhne ke liye, faisla nahi"}
                    onClick={() => setWin(w)}
                  >
                    {w === "24h" ? "24 ghante" : "7 din"}
                  </button>
                ))}
              </div>
              <div className={cx("fgrp")}>
                <label className={cx("chip")} title="Kis dauran ke phones">
                  <Icon name="cal" />
                  {data ? `${day(data.range.from)} – ${day(data.range.to)}` : "Tarikh"}
                  <select
                    className={cx("rangesel")}
                    aria-label="Kis dauran ke phones"
                    value={String(range)}
                    onChange={(e) => {
                      loadStats.start();
                      setRange(e.target.value === "since" ? "since" : (Number(e.target.value) as RangeChoice));
                    }}
                  >
                    {RANGES.map((r) => (
                      <option key={String(r.r)} value={String(r.r)}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {silence && (silence.status === "WARNING" || silence.status === "CRITICAL") && (
              <div className={cx("strip", silence.status === "CRITICAL" ? "bad" : "warn")}>
                <Icon name="warn" />
                <span>
                  <b className={cx("t")}>Kisi feature ka event nahi aa raha: {silence.summary}</b>
                  Ye check Health Centre ki hai (<code>feature-events-arriving</code>); yahan sirf wahan ka rasta.{" "}
                  <Link href="/health">Health Centre dekhein</Link>. 0 rows ka matlab &quot;data nahi&quot;, &quot;theek&quot; nahi.
                </span>
              </div>
            )}

            {!current && <Waiting />}
            {current?.kind === "error" && (
              <div className={cx("card", "statebox")}>
                <span className={cx("badge", "worse")}>
                  <Icon name="x" />
                  <span>
                    HISAAB NAHI HO SAKA<small>{current.message}</small>
                  </span>
                </span>
                <p>
                  Server ne waqt par jawab nahi diya. <b>Koi adhura ya purana number nahi dikhaya gaya.</b> Dobara koshish karein; phir bhi na ho to Health
                  Centre dekhein.
                </p>
                <button type="button" className={cx("btn", "fill")} onClick={retry}>
                  <Icon name="refresh" />
                  Dobara koshish
                </button>
              </div>
            )}
            {current?.kind === "unavailable" && (
              <>
                <div className={cx("strip", current.reason === "computing" || current.reason === "busy" ? "info" : "warn")} role="status" aria-live="polite">
                  {current.reason === "computing" ? <span className={cx("spin")} aria-hidden="true" /> : <Icon name="warn" />}
                  <span>{unavailableText(current.reason)}</span>
                  <button type="button" className={cx("btn")} onClick={retry}>
                    Dobara dekhein
                  </button>
                </div>
                {current.reason === "computing" && <Skeleton />}
              </>
            )}
            {data && <UpdatingNote on={current?.kind === "ok" && current.fromMemory === true} />}
            {data && <Answer data={data} win={win} onRetry={retry} onPick={(code) => { loadStats.start(); setRelease(code); }} />}
            {/* Every section reads on its own, from the first paint: none waits for the main report or for another section. */}
            <SecondInvoiceSection range={range} onFail={onFail} />
            <SignupAtExitSection range={range} onFail={onFail} />
            <FirstInvoiceGateSection range={range} onFail={onFail} />
            <FirstInvoiceFormsSection range={range} onFail={onFail} />
            <LedgersSection range={range} onFail={onFail} />
            <AdsSdkSection range={range} onFail={onFail} />
            <OnboardingArmsSection range={range} onFail={onFail} />
            <SplashInstantSection range={range} onFail={onFail} />
            <SplashGuideSection range={range} onFail={onFail} />
            <SplashTestsSection range={range} onFail={onFail} />
            <FeatureSection section="receipts" range={range} onFail={onFail} />
            <FeatureSection section="itemsRemarks" range={range} onFail={onFail} />
            <PaywallDesignSection range={range} onFail={onFail} />
            {data && <OtherSections />}

            <Fold hint="poore page ke liye">
              <ul>
                {data && (
                  <li>{`${fmt(data.section.excluded.cohortPhones)} naye aur ${fmt(data.section.excluded.activePhones)} active hamare apne phones nikale (list: ${fmt(data.section.excluded.ourOwnListSize)}, test devices: ${fmt(data.section.excluded.testingDevicesTable)}). Hisaab 20 min ke cache se.`}</li>
                )}
                {HOW_COUNTED.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Fold>
          </div>
          </WinContext.Provider>
        </section>
      </div>
    </main>
  );
}

function Waiting() {
  return (
    <>
      <div className={cx("strip", "info")} role="status">
        <span className={cx("spin")} aria-hidden="true" />
        <span>
          <b className={cx("t")}>Hisaab aa raha hai…</b> Aam taur par 1-2 second; server ne naya hisaab shuru kiya ho to 15 second tak. Har hissa apne aap aata hai, ek doosre ka intezar nahi karta. Adhura number kabhi nahi dikhaya jata.
        </span>
      </div>
      <Skeleton />
    </>
  );
}

function Skeleton() {
  return (
    <div className={cx("skel")} aria-hidden="true">
      <div className={cx("sk", "skTile")} />
      <div className={cx("sk", "skLine")} style={{ width: "60%" }} />
      <div className={cx("sk", "skLine")} style={{ width: "90%" }} />
      <div className={cx("sk", "skBlock")} />
    </div>
  );
}

function Meta({ data }: { data: ReleaseImpactResponse | null }) {
  if (!data) return <div className={cx("meta")}>Android · naye installs · release</div>;
  const ex = data.section.excluded;
  return (
    <div className={cx("meta")}>
      <span>
        <Icon name="phone" />
        Android
      </span>
      <span>Naye installs</span>
      <span className={cx("num")}>Hisaab {dayTime(data.computedAt)}</span>
      <span title={`${fmt(ex.cohortPhones)} naye aur ${fmt(ex.activePhones)} active hamare apne phones nikale (list: ${fmt(ex.ourOwnListSize)}, test devices: ${fmt(ex.testingDevicesTable)})`}>Apne phones nikale</span>
    </div>
  );
}

const label = (name: string, code: number) => `${name} (${code})`;

function Answer({ data, win, onRetry, onPick }: { data: ReleaseImpactResponse; win: Win; onRetry: () => void; onPick: (code: number | null) => void }) {
  if (data.truncated) {
    return (
      <div className={cx("strip", "warn")} role="alert">
        <Icon name="warn" />
        <span>Is waqt mein rows itni zyada hain ke server ne gin-na rok diya. Adhoore numbers nahi dikhaye ja rahe: chhota waqt chunein.</span>
      </div>
    );
  }
  return (
    <>
      {data.stale && (
        <div className={cx("strip", "warn")} role="status">
          <Icon name="clock" />
          <span>
            <b className={cx("t")}>Ye pichhla hisaab hai ({dayTime(data.computedAt)}).</b> Naya hisaab chal raha hai.
          </span>
          <button type="button" className={cx("btn")} onClick={onRetry}>
            Dobara dekhein
          </button>
        </div>
      )}
      <TimelineCard data={data} onPick={onPick} />
      <ScorecardCard data={data} win={win} />
      <SectionCard data={data} win={win} />
    </>
  );
}

// ── the timeline ──

function TimelineCard({ data, onPick }: { data: ReleaseImpactResponse; onPick: (code: number | null) => void }) {
  const tl = data.timeline;
  const last = tl.days.length - 1;
  const total = tl.totals[last] ?? 0;
  // Newest first (owner, 2026-12-06: the latest release first); the planned card leads as the next one.
  const chips = [data.planned, ...[...data.releases].reverse()];
  const latest = data.releases[data.releases.length - 1]?.code;
  const codes = new Set(data.releases.map((r) => r.code));
  return (
    <section className={cx("card")} aria-labelledby="ri-tl">
      <div className={cx("hd")}>
        <h2 id="ri-tl">Releases ki timeline</h2>
        <span className={cx("small", "mut")}>{`Roz kitne phone ne app khola, kis version par · aaj ${fmt(total)} phones`}</span>
      </div>
      <div className={cx("tlwrap")}>
        <div className={cx("tlWide")}>
          <TimelineChart tl={tl} releases={data.releases} />
        </div>
        <div className={cx("tlList")}>
          {[...tl.series].reverse().map((se) => {
            const rel = data.releases.find((r) => r.name === se.key);
            const share = total ? (se.byDay[last] / total) * 100 : 0;
            return (
              <div key={se.key} className={cx("tlistRow")}>
                <span className={cx("bar")} style={{ background: seriesColour(se.key) }} />
                <div>
                  <b>{rel ? label(rel.name, rel.code) : se.key === "older" ? "Pichli (1.4.9 aur pehle)" : se.key === "other" ? "Naye build (list mein abhi nahi)" : se.key}</b>
                  {rel && <div className={cx("small", "mut")}>{`${day(rel.productionAt)}${rel.dateUncertain ? " ?" : ""} · ${rolloutText(rel)}`}</div>}
                  {rel && <div className={cx("small", "mut")}>{noteText(rel)}</div>}
                </div>
                <span className={cx("num", "small")}>
                  <b>{`${share.toFixed(0)} %`}</b>
                  <div className={cx("mut")}>aaj ke phones</div>
                </span>
              </div>
            );
          })}
        </div>
        <div className={cx("rels")}>
          {chips.map((r) => {
            const staged = r.comparison === "staged";
            const planned = r.comparison === "planned";
            const isLatest = r.code === latest;
            // A card opens its own section when the release before it is listed too (1.5.0's 113 is not).
            const pickable = !planned && r.previous != null && codes.has(r.previous);
            const body = (
              <>
                <span className={cx("rn")}>
                  {r.current && <Icon name="flag" />}
                  {r.name} <small>({planned ? `${r.code}+` : r.code})</small>
                  {isLatest && <span className={cx("latest")}>latest</span>}
                </span>
                <span className={cx("rd")}>{planned ? "abhi nahi nikla" : `${day(r.productionAt)}${r.dateUncertain ? " ?" : ""}`}</span>
                <span className={cx("rd")}>
                  <Icon name="pencil" />
                  {planned ? "taiyari" : rolloutText(r)}{" "}
                  {r.auto ? (
                    <span title="Kisi ne is release ki line nahi likhi: build data mein dikha, isliye khud list mein aaya. Tareekh pehle din ki hai.">(data se)</span>
                  ) : (
                    <span title="haath se likha, jab tak Play se parhna nahi banta">(haath se)</span>
                  )}
                </span>
                {!planned && <span className={cx("rd")}>{noteText(r)}</span>}
                <span className={cx("rc", staged || planned ? "ok" : "hmm")}>
                  <Icon name={staged || planned ? "check" : "warn"} />
                  {planned ? "pehle din ka hisaab, release ke baad" : staged ? `saath saath: ${r.code} bamuqabla ${r.previous}` : `apne pehle din bamuqabla ${r.previous} ke apne pehle din`}
                </span>
              </>
            );
            return pickable ? (
              <button
                key={r.code}
                type="button"
                className={cx("rel", r.current && "sel")}
                aria-pressed={r.current}
                title={`${r.name} ka section kholein`}
                onClick={() => onPick(isLatest ? null : r.code)}
              >
                {body}
              </button>
            ) : (
              <div key={r.code} className={cx("rel", r.current && "sel", planned && "plan")}>
                {body}
              </div>
            );
          })}
        </div>
        <div className={cx("iosRow")}>
          <b>iOS (alag qatar, Android ke saath kabhi nahi milta):</b>
          {data.ios.map((r) => (
            <span key={r.name}>
              {`${r.name} · App Store ${day(r.productionAt)} · ${fmt(r.firstOpens)} asli naye iPhone → `}
              <StatusPill s="thin" />
            </span>
          ))}
          <span>1.0.2 · sirf TestFlight</span>
        </div>
      </div>
      <details className={cx("how")}>
        <summary>Timeline kaise parhein</summary>
        <p className={cx("small", "mut")}>
          Roz kitne phone kis version par (list shakal). Pehle/baad wale releases mein version aur calendar alag nahi ho sakte: wahan har number &quot;jura hua&quot; likha
          jata hai. Sirf staged release (aaj 1.5.3) saath saath parhi ja sakti hai.
        </p>
      </details>
    </section>
  );
}

/** What the release changed, or the plain admission that nobody wrote it (a missing note never hides a version). */
function noteText(r: ReleaseImpactResponse["releases"][number]): string {
  return r.note && r.note.trim() ? r.note : "note nahi likha";
}

function rolloutText(r: ReleaseImpactResponse["releases"][number]): string {
  if (!r.rollout.length) return r.auto ? "Play % likha nahi" : "—";
  const parts = r.rollout.map((x) => (x.percent == null ? "pehla % maloom nahi" : `${x.percent} %`));
  if (r.rollout.length > 1) return `${parts[0]} → ${parts[parts.length - 1]} (${day(r.rollout[r.rollout.length - 1].at)})`;
  return `${parts[0]}${r.comparison === "staged" ? " staged" : ""}`;
}

// ── the scorecard ──

function ScorecardCard({ data, win }: { data: ReleaseImpactResponse; win: Win }) {
  const sc = data.scorecard;
  const hide = win === "24h" ? "g1_7d" : "g1_24h";
  const rows = sc.rows.filter((r) => r.id !== hide);
  const st = RELEASE_STATUS[sc.status];
  const n = (s: string) => rows.filter((r) => r.compare.status === s).length;
  const cur = sc.columns[sc.columns.length - 1];
  const prev = sc.columns[sc.columns.length - 2];
  return (
    <section className={cx("card")} aria-labelledby="ri-sc">
      <div className={cx("hd")}>
        <h2 id="ri-sc">Hifazati numbers: har release ke wahi aath, aur chaar maqsad</h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "center" }}>
        <span className={cx("badge", st.cls)}>
          <Icon name={st.icon} />
          <span>
            {st.word}
            <small>{`${cur?.name ?? ""} ki hifazat ki halat`}</small>
          </span>
        </span>
        <div className={cx("cnts")} title="Laal sirf tab jab poori 95 % hadd hifazati had ke buri taraf ho.">
          <CountChip n={n("red")} label="toota" tone={n("red") > 0 ? "bad" : "plain"} />
          <CountChip n={n("amber")} label="dekhte rahein" tone={n("amber") > 0 ? "warn" : "plain"} />
          <CountChip n={n("plain") + n("better")} label="koi saaf farq nahi" tone="plain" />
          <CountChip n={n("thin")} label="data kam" tone="thin" />
          <CountChip n={n("pending")} label="source baqi" tone="thin" />
        </div>
      </div>
      <Fold title="Poora jadwal" hint={`har release ke wahi aath · ${cur && prev ? `${cur.name} bamuqabla ${prev.name}` : ""}`}>
        <p className={cx("small")}>Laal sirf tab jab poori 95 % hadd hifazati had ke buri taraf ho.</p>
        <div className={cx("tblwrap")}>
          <table className={cx("tbl", "stack")}>
            <thead>
              <tr>
                <th>Number</th>
                {sc.columns.map((c, i) => (
                  <th key={c.code} className={cx(i === sc.columns.length - 1 && "cur")}>
                    {label(c.name, c.code)}
                  </th>
                ))}
                <th>{cur && prev ? `${cur.name} bamuqabla ${prev.name}` : "Muqabla"}</th>
              </tr>
            </thead>
            <tbody>
              <tr className={cx("grp")}>
                <th colSpan={sc.columns.length + 2}>
                  Hifazat: wahi aath<span>bharosa, paisa, pehli invoice, raftaar</span>
                </th>
              </tr>
              {rows.filter((r) => r.group === "guardrail").map((r) => (
                <ScoreLine key={r.id} r={r} data={data} />
              ))}
              <tr className={cx("grp")}>
                <th colSpan={sc.columns.length + 2}>
                  Chaar maqsad (0229)<span>engagement, uninstall, retention, LTV</span>
                </th>
              </tr>
              {rows.filter((r) => r.group === "goal").map((r) => (
                <ScoreLine key={r.id} r={r} data={data} />
              ))}
            </tbody>
          </table>
        </div>
        <p className={cx("small", "mut")}>
          Purane column ({sc.columns.filter((c) => c.kind === "before_after").map((c) => c.code).join(", ") || "—"}) apne pehle 7 din ke hain, pehle/baad,
          &quot;jura hua&quot;.
          {sc.columns.some((c) => c.kind === "own_days") && " Aakhri do column bhi apne apne pehle din ke, dono ek hi umar par (release 99 % par ek dum gayi)."} Dhaaridar qatar = jis ka source abhi nahi (Play ke ANR aur crash version-wise: chhota naya table aur aap ki ijazat chahiye).
        </p>
      </Fold>
    </section>
  );
}

function ScoreLine({ r, data }: { r: ScoreRow; data: ReleaseImpactResponse }) {
  const w = rowWords(r.id);
  const cols = data.scorecard.columns;
  const pending = r.compare.status === "pending";
  return (
    <tr className={cx(`k-${r.compare.status}`)}>
      <th scope="row">
        {w.name}
        <small>{w.mean}</small>
      </th>
      {cols.map((c, i) => {
        const cell = r.cells[String(c.code)];
        const isCur = i === cols.length - 1;
        return (
          <td key={c.code} className={cx(isCur ? "cur" : "old", c.kind === "before_after" && "oldcol")} data-l={label(c.name, c.code)}>
            {pending ? (
              <>
                <span className={cx("v", "mut")}>—</span>
                <span className={cx("nn")}>Play: source baqi</span>
              </>
            ) : (
              <>
                <span className={cx("v")}>{cellValue(r.unit, cell)}</span>
                <span className={cx("nn")}>{cell ? `n ${cellCount(r.compare, cell)}` : "—"}</span>
              </>
            )}
          </td>
        );
      })}
      <td data-l="Muqabla">
        <StatusPill s={r.compare.status} />
      </td>
    </tr>
  );
}

// ── the section ──

/**
 * What each release changed, for the section's "Badlav" line, with links to the sections that read each feature on its own
 * (decision 0261: the main section is the release as a whole; a feature's arms are read in its own section, never here).
 */
const CHANGES: Record<number, { what: string; links: { href: string; label: string }[] }> = {
  117: { what: "release overview (support icon, paywall ka sawal, sync, ANR…)", links: [] },
  118: { what: "doosri invoice ke nudges", links: [{ href: "#ri-second", label: "Doosri invoice" }] },
  119: {
    what: "exit par signup ki dawat, pehli invoice ka gate aur forms",
    links: [
      { href: "#ri-signup", label: "Signup at exit" },
      { href: "#ri-gate", label: "Pehli invoice gate" },
      { href: "#ri-forms", label: "Pehli invoice forms" },
    ],
  },
  120: { what: "Ledgers ka naya look (Remote Config ke peeche)", links: [{ href: "#ri-ledgers", label: "Ledgers" }] },
  121: {
    what: "Next-Gen ads SDK, inline pehli invoice, splash foran shuru, splash guide (ad roka ya dikhaya, khud ya haath se), premium save sheet",
    links: [
      { href: "#ri-ads", label: "Ads SDK" },
      { href: "#ri-onboarding", label: "Onboarding" },
      { href: "#ri-splash", label: "Splash foran shuru" },
      { href: "#ri-guide", label: "Splash guide" },
      { href: "#ri-splash-tests", label: "Guide ke do test" },
    ],
  },
};

function SectionCard({ data, win }: { data: ReleaseImpactResponse; win: Win }) {
  const s = data.section;
  const nameA = label(s.currentName, s.current);
  const nameB = label(s.previousName, s.previous);
  const cur = data.releases.find((r) => r.code === s.current);
  const st = RELEASE_STATUS[s.status];
  const rec = recommendationWords(data);
  const balance = balanceWords(data);
  const red = s.kpis.filter((k) => k.status === "red");
  const amber = s.kpis.filter((k) => k.status === "amber").length;
  const thin = s.kpis.filter((k) => k.status === "thin").length;
  const pending = s.kpis.filter((k) => k.status === "pending").length;
  const g1Id = win === "24h" ? "g1_24h" : "g1_7d";
  const kpi = (id: string) => s.kpis.find((k) => k.id === id);
  const errorsRow = kpi("errors_seen");
  const empty = s.balance.a === 0 && (errorsRow?.a?.n ?? 0) === 0;
  const chip = sectionChip("running", s.recommendation, red.length > 0);
  const isLatest = s.current === data.releases[data.releases.length - 1]?.code;
  const change = CHANGES[s.current];
  const read7 = s.readDates.find((d) => d.label === "7d");
  const hours = Math.round((new Date(s.windowA.to).getTime() - new Date(s.windowA.from).getTime()) / 3_600_000);
  return (
    <section className={cx("card", "sec", s.status === "broken" && "broken")} aria-labelledby="ri-sec">
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-sec"
          title={`${nameA} bamuqabla ${nameB}`}
          facts={
            <>
              {isLatest && <span className={cx("latest")}>latest</span>}
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>{day(cur?.productionAt)}</b>
              </span>
              <span title="haath se likha, jab tak Play se parhna nahi banta">
                <Icon name="pencil" />
                <b>{cur ? rolloutText(cur) : "—"}</b>
              </span>
            </>
          }
          kind={{
            label: s.comparison === "staged" ? "Staged rollout" : "Pehle / baad",
            tone: s.comparison === "staged" ? "stage" : "assoc",
            hint: `${comparisonWords(s.comparison)}. Release ka ek maqsad nahi, is liye Behtar/Bura nahi.`,
          }}
          chips={
            <>
              <VerdictChip chip={chip} />
              <span className={cx("st", st.cls === "worse" ? "worse" : st.cls === "thin" ? "thin" : st.cls === "status-watch" ? "amber" : "plain")} title={st.small}>
                <Icon name={st.icon} />
                {`Hifazat: ${st.word.charAt(0) + st.word.slice(1).toLowerCase()}`}
              </span>
            </>
          }
        />
        {s.ownDays && (
          <div className={cx("strip", "info")}>
            <Icon name="cal" />
            <span>
              <b className={cx("t")}>{`Dono release apne apne pehle ${hours >= 48 ? `${Math.floor(hours / 24)} din` : `${hours} ghante`} par.`}</b>
              {`${nameA}: ${dayTime(s.windowA.from)} se (jab pehle asli phone par khula). ${nameB}: apne pehle din, ${dayTime(s.windowB.from)} se, utna hi waqt. `}
              Release 99 % par ek dum gayi, is liye us ke baad naye phone ko purana build milta hi nahi: &quot;unhi dinon&quot; ka muqabla mumkin nahi. Is liye pehle / baad, &quot;jura hua&quot;; &quot;is ne kiya&quot; nahi. Upar tareekh ka chunav is section ko nahi, sirf timeline ko badalta hai.
            </span>
          </div>
        )}
        {s.ownDays && (
          <div className={cx("strip", "neu")}>
            <Icon name="info" />
            <span>
              {`Abhi poore: 24 ghante wale ${fmt(s.ladder.firstOpensA)} naye phone (${s.currentName}) aur ${fmt(s.ladder.firstOpensB)} (${s.previousName}); rang ke liye har taraf kam az kam 200. `}
              {read7 && read7.state === "next" ? `7 din wale number ${day(read7.at)} ke baad aana shuru honge; tab tak "data kam".` : "7 din wale number sirf un phones par jin ke 7 din poore hue."}
            </span>
          </div>
        )}
        {balance && (
          <div className={cx("strip", "warn")}>
            <Icon name="warn" />
            <span>{balance}</span>
          </div>
        )}
        {red.map((k) => (
          <div key={k.id} className={cx("strip", "bad")}>
            <Icon name="x" />
            <span>
              <b className={cx("t")}>{`Hifazati number toot gaya: ${rowWords(k.id).name} ${k.diff != null ? `${k.diff > 0 ? "+" : "−"}${Math.abs(k.diff).toFixed(1)}${k.diffUnit === "pp" ? " pt" : " %"}` : ""}.`}</b>
              {`Poori 95 % hadd (${k.lo} se ${k.hi}) had ke buri taraf; n ${fmt(k.a?.n)} · ${fmt(k.b?.n)}. Is liye pura section bura. `}
              {breachWords(k.onBreach)}
            </span>
          </div>
        ))}
        {rec && rec.tone !== "neu" && (
          <div className={cx("strip", rec.tone)}>
            <Icon name={rec.tone === "bad" ? "x" : "warn"} />
            <span>
              <b className={cx("t")}>{rec.title}</b>
              {rec.body}
            </span>
          </div>
        )}
      </div>
      <div className={cx("secBody")}>
        {empty ? (
          <div className={cx("statebox")}>
            <StatusPill s="thin" label="abhi data nahi" />
            <h3>{`${nameA} ki release-build ki koi row abhi nahi aayi`}</h3>
            <p>
              Hamare apne aur test phones ki rows gini nahi jaati. Pehle asli phone ki row aate hi section khud bhar jata hai. <b>Zero ko &quot;theek&quot; nahi likha jata.</b>
            </p>
          </div>
        ) : (
          <>
            <ArmKey a={nameA} b={nameB} />
            <div className={cx("cnts")}>
              <CountChip n={red.length} label="toota" tone={red.length ? "bad" : "plain"} />
              <CountChip n={amber} label="dekhte rahein" tone={amber ? "warn" : "plain"} />
              <CountChip n={thin} label="data kam" tone="thin" />
              <CountChip n={pending} label="source baqi (Play)" tone="thin" />
            </div>
            <TileGrid>
              {kpi(g1Id) && <KpiTile hero k={kpi(g1Id)!} target="Umeed: koi hifazati number na bigre" />}
              {kpi("return_2_7") && <KpiTile k={kpi("return_2_7")!} />}
              {kpi("ad_phone_day") && <KpiTile k={kpi("ad_phone_day")!} />}
              {kpi("errors_seen") && <KpiTile k={kpi("errors_seen")!} />}
              {kpi("splash_pass") && <KpiTile k={kpi("splash_pass")!} />}
            </TileGrid>
            <div className={cx("charts")}>
              <FunnelChart ladder={s.ladder} nameA={nameA} nameB={nameB} />
              <CohortChart points={s.retentionCurve} nameA={nameA} nameB={nameB} />
            </div>
          </>
        )}
        <div className={cx("reads")}>
          <span className={cx("lab")}>Parhne ki tareekhein</span>
          {s.readDates.map((d) => (
            <span key={d.label} className={cx("rdChip", d.state)}>
              <Icon name={d.state === "done" ? "check" : d.state === "now" ? "clock" : "cal"} />
              {`${d.label === "24h" ? "24 ghante" : d.label === "7d" ? "din 7" : "din 30"} · ${d.state === "now" ? "aaj" : day(d.at)}`}
            </span>
          ))}
        </div>
        <Fold hint="declared umeed, nateeja, har KPI, ginti, hudood">
          <div className={cx("facts")}>
            <span>
              Badlav: <b>{change ? change.what : "release overview"}</b>
              {change?.links.length ? (
                <>
                  {" · har feature apne section mein: "}
                  {change.links.map((l, i) => (
                    <span key={l.href}>
                      {i > 0 && ", "}
                      <a href={l.href}>{l.label}</a>
                    </span>
                  ))}
                </>
              ) : null}
            </span>
            <span>{comparisonWords(s.comparison)}</span>
            <span>Release ka ek maqsad nahi, is liye Behtar/Bura nahi</span>
            <span>{`${st.word} · ${st.small}`}</span>
          </div>
          <div className={cx("exp")}>
            <p>
              <span className={cx("k")}>Umeed</span>
              <span>
                <i className={cx("recon")}>(baad mein likhi, &quot;reconstructed&quot;: is se jeet ka daawa nahi ho sakta)</i> Hifazati aath number {s.previousName} se na
                bigren; chaar maqsad (engagement, uninstall, retention, LTV) neeche na jayen; har feature ka apna number apne section mein.
              </span>
            </p>
            <p>
              <span className={cx("k")}>Nateeja</span>
              <span>{resultLine(data, g1Id)}</span>
            </p>
          </div>
          {rec && rec.tone === "neu" && (
            <div className={cx("strip", "neu")}>
              <Icon name="info" />
              <span>
                <b className={cx("t")}>{rec.title}</b>
                {rec.body}
              </span>
            </div>
          )}
          {!rec && (
            <div className={cx("strip", "neu")}>
              <Icon name="info" />
              <span>
                <b className={cx("t")}>Sifarish abhi nahi.</b> Sifarish sirf parhne ki tareekhon par (24 ghante, din 7, din 30); beech mein sirf number.
              </span>
            </div>
          )}
          {!empty && (
            <>
              <div className={cx("charts")}>
                {!s.ownDays && <BalanceChart b={s.balance} nameA={nameA} nameB={nameB} />}
                <DailyChart points={s.daily} nameA={nameA} nameB={nameB} releaseDay={cur?.productionAt ?? null} />
              </div>
              <KpiTable kpis={s.kpis} nameA={nameA} nameB={nameB} />
              <Segments data={data} nameA={nameA} nameB={nameB} />
            </>
          )}
          <div className={cx("foot")}>
            <b>Hudood (jo naapa nahi ja sakta):</b>
            <ul>
              <li>Play ke ANR, crash aur uninstall version-wise: source baqi (chhota naya table aur aap ki ijazat). Uninstall ki jagah andaza: &quot;aaye aur 14 din mein phir nahi aaye&quot;.</li>
              <li>Ad ki kamai hamare apne ad_impression_value se; AdMob ki apni kamai abhi nahi milai.</li>
              <li>Premium ke kharidar bohat kam: paywall aur LTV ka premium hissa mahino &quot;data kam&quot; rahega.</li>
              <li>Staged rollout mein Play chunta hai kis ko naya build mile: &quot;jura hua (mazboot)&quot;, &quot;is ne kiya&quot; nahi.</li>
              {s.ownDays && (
                <li>
                  Pehle / baad: dono release alag hafton ke naye installs. Mausam, mulk ka mix, ad ki mandi aur hamare apne ishtehar badal sakte hain, is liye farq &quot;jura hua&quot; hai. {s.previousName} ke phone bhi usi umar par gine jate hain jo {s.currentName} ki aaj hai.
                </li>
              )}
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

function Segments({ data, nameA, nameB }: { data: ReleaseImpactResponse; nameA: string; nameB: string }) {
  const s = data.section;
  return (
    <details className={cx("fold")}>
      <summary>
        Mulk (top 8): ASLI invoice 24 ghante <span className={cx("pill")}>ishara, saboot nahi</span>
      </summary>
      <p className={cx("small", "mut")} style={{ padding: "6px 0" }}>
        Zyada hisse = zyada ittefaqi nateeje, is liye sirf &quot;ishara&quot;; koi rang nahi. Android aur iOS kabhi milaye nahi.
      </p>
      <table className={cx("tbl")}>
        <thead>
          <tr>
            <th>Mulk</th>
            <th className={cx("cur")}>{nameA}</th>
            <th>{nameB}</th>
          </tr>
        </thead>
        <tbody>
          {s.countries.map((c) => (
            <tr key={c.key}>
              <th scope="row">{c.key === "unknown" ? "maloom nahi" : c.key}</th>
              <td className={cx("cur")}>{`${pct(c.a.value)} · ${fmt(c.a.x)} / ${fmt(c.a.n)}`}</td>
              <td>{`${pct(c.b.value)} · ${fmt(c.b.x)} / ${fmt(c.b.n)}`}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">
              Mulk maloom nahi<small>unknown: har release mein ghatna chahiye</small>
            </th>
            <td className={cx("cur")}>{`${fmt(s.unknownCountry.a)} naye phones`}</td>
            <td>{`${fmt(s.unknownCountry.b)} naye phones`}</td>
          </tr>
        </tbody>
      </table>
    </details>
  );
}

// ── the other sections (mockup frame 4): closed cards until each is built ──

const OTHER: { rel: string; name: string; state: "notbuilt" | "source" | "waits"; why: string; will: string; cmp: string }[] = [
  {
    rel: "1.5.0",
    name: "Ads, consent aur splash",
    state: "notbuilt",
    why: "Ads ki kamai version-wise ka read nahi bana (data maujood hai). AdMob ki apni kamai: data source baqi, aap ka credential chahiye.",
    will: "Ad ka safar: request → load → show → paid, har format alag; splash par ad dikhne ka hissa USD fi 1,000 ke saath; kamai fi phone-din; kyun fail hue ki fehrist.",
    cmp: "pehle / baad (113 bamuqabla 114), jura hua; EEA bamuqabla baqi duniya control",
  },
  {
    rel: "1.5.0 · 1.5.3",
    name: "Rating aur feedback",
    state: "source",
    why: "Play ki rating aur uninstall version-wise: aap ki ijazat baqi (bulk reports). Hamare apne events maujood.",
    will: "Darwaze ki seedhi (opens → rate dabaya → store flow), stars ka hissa, 1 star ka hissa, madad ke paighaam, 1,500 ms wala nateeja.",
    cmp: "staged 117 bamuqabla 116, active phones par",
  },
  {
    rel: "1.5.1 · 1.5.3",
    name: "Paywall: Continue aur exit sawal",
    state: "notbuilt",
    why: "Events maujood (premium_purchase_result, paywall_exit_reason); read nahi bana. Kharidar bohat kam: kamai ka faisla mahino 'data kam' rahega.",
    will: "Darwaze ki seedhi (views → Continue → store sheet → kharid), jawab ki wajah, mulk-war jadwal, net kamai fi dekhne wala hadd ke saath.",
    cmp: "1.5.1: pehle/baad; 1.5.3: staged",
  },
  {
    rel: "1.5.1 · 1.5.3",
    name: "Bharosa: crash, ANR, sync, PDF",
    state: "source",
    why: "Play ke crash/ANR version-wise: chhota naya table aur aap ki ijazat chahiye. Jab tak nahi, hamare apne prev_exit aur galti ke clusters.",
    will: "Version-wise crash aur ANR ki lakeer, naye / gaye clusters ki fehrist, 'theek hua' wale qadam jo 7 din baad bhi report ho to laal.",
    cmp: "staged 117 bamuqabla 116 (Play ke rates version-wise hain)",
  },
  {
    rel: "1.5.0 · 1.5.1",
    name: "Growth loop aur speed",
    state: "notbuilt",
    why: "Sab se aakhir mein bante hain. Pehle upar ke sections.",
    will: "Share → receiver ne khola → faisla → 'apna banayein' → install; update ki apnayi; splash ke intezar ka taqseem; iOS alag qatar.",
    cmp: "pehle / baad; iOS apni qatar mein",
  },
];

function OtherSections() {
  const chip = (s: (typeof OTHER)[number]["state"]) =>
    s === "source" ? (
      <span className={cx("st", "pending")}>
        <Icon name="plug" />
        Data source baqi
      </span>
    ) : s === "waits" ? (
      <span className={cx("st", "pending")}>
        <Icon name="cal" />
        Feature ke saath banega
      </span>
    ) : (
      <span className={cx("st", "pending")}>
        <Icon name="clock" />
        Abhi bana nahi
      </span>
    );
  return (
    <section aria-labelledby="ri-other" style={{ display: "grid", gap: 10 }}>
      <h2 id="ri-other" className={cx("lab")}>
        Baqi sections (1.5.3 ke neeche)
      </h2>
      <div className={cx("otherChips")}>
        {OTHER.map((c) => (
          <span key={c.name} className={cx("pill2")}>
            {c.name}
            <small className={cx("mut")}>{c.rel}</small>
            {chip(c.state)}
          </span>
        ))}
      </div>
      <Fold title="Kholne par kya milega" hint="har baqi section ka maqsad aur muqabla">
        <div className={cx("cols")}>
          {OTHER.map((c) => (
            <div key={c.name} className={cx("col", c.state === "waits" && "dashed")}>
              <div>
                <h3>
                  {c.name} <small>{c.rel}</small>
                </h3>
                <p>{c.why}</p>
              </div>
              <div>{chip(c.state)}</div>
              <div className={cx("will")}>
                <span>
                  <b>Kholne par:</b> {c.will}
                </span>
                <span>
                  <b>Muqabla:</b> {c.cmp}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Fold>
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { paywallDesignRead } from "../paywallDesignApi";
import {
  DATA_ROW_WORDS,
  FLAG_WORDS,
  OUTCOME_WORDS,
  PW_EXPECTATION,
  PW_FAIL_TEXT,
  PW_KIND,
  PW_LEFT_OUT,
  ROW_NAMES,
  pctText,
  ptText,
  ratioWords,
  usd,
  usdSigned,
  verdictChip,
  worseStrip,
  type PaywallDesignResponse,
  type PwArm,
  type PwDifference,
  type PwRate,
} from "../paywallDesign";
import type { RangeChoice, RowStatus } from "../types";
import { day, fmt } from "../words";
import { LoadStates, useSectionRead } from "./Cohort157";
import { Fold, SectionTop } from "./Visual";
import { Icon, StatusPill, cx } from "./shared";

const ID = "ri-paywall-design";

/**
 * "Paywall: v1 vs v2" (decision 0270; registry 179). A self-contained section that LOADS ONLY WHEN IT SCROLLS INTO VIEW: the
 * page is already heavy (owner, 2026-12-05), so this section asks nothing of the server until somebody is about to see it, has
 * its own loading state, its own timeout and retries ([useSectionRead]), and never touches another section's read.
 */
export default function PaywallDesignSection({ range, onFail }: { range: RangeChoice; onFail: (e: unknown) => boolean }) {
  const hold = useRef<HTMLElement | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = hold.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") {
      void Promise.resolve().then(() => setSeen(true));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  if (!seen) {
    return (
      <section ref={hold} className={cx("card", "sec")} aria-labelledby={ID} data-lazy="waiting" style={{ minHeight: 140 }}>
        <div className={cx("secHead")}>
          <SectionTop id={ID} title="Paywall: v1 vs v2" facts={<span>Neeche scroll karein: yahan hisaab tab hota hai jab ye jagah nazar aaye.</span>} chips={<span className={cx("st", "thin")}>abhi nahi khula</span>} kind={{ ...PW_KIND, tone: "rand" }} />
        </div>
      </section>
    );
  }
  return <PaywallDesignBody range={range} onFail={onFail} />;
}

function PaywallDesignBody({ range, onFail }: { range: RangeChoice; onFail: (e: unknown) => boolean }) {
  const { current, retry } = useSectionRead<PaywallDesignResponse>(paywallDesignRead, range, onFail, PW_FAIL_TEXT, "paywall design");
  const data = current?.kind === "ok" ? current.data : null;
  const shown = data && data.state === "running";
  const chip = shown ? verdictChip(data) : null;
  return (
    <section className={cx("card", "sec", data?.verdict.code === "worse" && "broken")} aria-labelledby={ID} data-lazy="open">
      <div className={cx("secHead")}>
        <SectionTop
          id={ID}
          title="Paywall: v1 vs v2"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              {data && (
                <span>
                  <Icon name="cal" />
                  {`${day(data.from)} – ${day(data.to)}`}
                </span>
              )}
              {data && data.ourPhones > 0 && <span>{`${fmt(data.ourPhones)} hamare phones nikale`}</span>}
              <span>Ginti phones ki hai, rows ki nahi</span>
            </>
          }
          kind={{ ...PW_KIND, tone: "rand" }}
          chips={
            !data ? (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            ) : data.state === "not_started" ? (
              <span className={cx("st", "thin")}>abhi shuru nahi</span>
            ) : data.state === "truncated" ? (
              <span className={cx("st", "thin")}>adhura, koi number nahi</span>
            ) : (
              chip && (
                <span className={cx("vchip", chip.tone)} role="status" data-verdict={data.verdict.code}>
                  <span>
                    <b>{chip.word}</b>
                    <small>{chip.small}</small>
                  </span>
                </span>
              )
            )
          }
        />
      </div>
      <div className={cx("secBody")}>
        <LoadStates current={current} retry={retry} truncated={data?.truncated ?? false} />
        {data && data.state === "not_started" && (
          <p className={cx("empty")}>
            Abhi data nahi: design (v1 ya v2) ke saath paywall dekhne wala koi phone nahi. Ye &quot;kisi ne nahi dekha&quot; nahi hai: test 1.5.9 ya naye build par chalta hai.
            {data.unknownViewers > 0 ? ` Design ke baghair ${fmt(data.unknownViewers)} phones ne paywall dekha.` : ""}
          </p>
        )}
        {shown && <Running data={data} />}
      </div>
    </section>
  );
}

function Running({ data }: { data: PaywallDesignResponse }) {
  const v1 = data.arms.find((a) => a.design === "v1");
  const v2 = data.arms.find((a) => a.design === "v2");
  if (!v1 || !v2 || !data.comparison) return null;
  const c = data.comparison;
  return (
    <>
      <p className={cx("sub")} data-expect>
        {PW_EXPECTATION}
      </p>
      {data.verdict.code === "worse" && (
        <div className={cx("strip", "bad")} role="alert" data-strip="worse">
          <Icon name="x" />
          <span>
            <b className={cx("t")}>v2 bura nikla</b>
            {worseStrip(data)}
          </span>
        </div>
      )}
      {data.flags.map((f) => (
        <div key={f} className={cx("strip", f === "sample_ratio_off" ? "bad" : "warn")} role={f === "sample_ratio_off" ? "alert" : "status"} data-flag={f}>
          <Icon name="warn" />
          <span>{FLAG_WORDS[f] ?? f}</span>
        </div>
      ))}
      <p className={cx("sub")} data-ratio={data.sampleRatio.state}>
        {ratioWords(data)}
      </p>
      <p className={cx("pairs")}>
        <span>
          <b>{usd(v2.netPerViewerUsd, 3)}</b>
          {`${ROW_NAMES.net.name}: v2`}
        </span>
        <span>{`v1 ${usd(v1.netPerViewerUsd, 3)}`}</span>
        <span>{`${usd(v2.netUsd)} / ${fmt(v2.viewers)} viewers · v1 ${usd(v1.netUsd)} / ${fmt(v1.viewers)}`}</span>
        {data.verdict.code === "data_kam" && <span>{`${fmt(data.verdict.buyers)} kharidar; faisle ke liye ${data.minBuyers} chahiye`}</span>}
      </p>
      <Table v1={v1} v2={v2} c={c} />
      <Fold title="Store sheet ke natije (phones)" hint="Continue dabane ke baad">
        <Results v1={v1} v2={v2} />
      </Fold>
      <Fold title="Mulk ke hisaab se" hint={`${data.countries.length} lines · sirf lead`}>
        <Countries data={data} />
      </Fold>
      <Fold title="Jo yahan nahi gina gaya, aur data ki ghaltiyan">
        <ul>
          {PW_LEFT_OUT.map((t) => (
            <li key={t}>{t}</li>
          ))}
          <li>{`Design ke baghair paywall dekhne wale: ${fmt(data.unknownViewers)} phones (purane build ya test ke bahar). Inhein v1 nahi gina gaya.`}</li>
          {data.dataRows.map((r) => (
            <li key={r.id}>{`${DATA_ROW_WORDS[r.id] ?? r.id}: ${fmt(r.count)}`}</li>
          ))}
        </ul>
      </Fold>
    </>
  );
}

function RateCell({ r }: { r: PwRate }) {
  if (!r.den) return <span className={cx("v", "mut")}>—</span>;
  return (
    <>
      <span className={cx("v")}>{pctText(r.pct)}</span>
      <span className={cx("nn")}>{`${fmt(r.num)} / ${fmt(r.den)}`}</span>
    </>
  );
}

function Diff({ d, unit }: { d: PwDifference; unit: "pt" | "usd" | "count" }) {
  const iv = d.interval;
  if (!iv || unit === "count") return <span className={cx("v", "mut")}>—</span>;
  const f = (v: number) => (unit === "pt" ? ptText(v) : usdSigned(v));
  return (
    <>
      <span className={cx("v")}>{f(iv.diff)}</span>
      <span className={cx("nn")}>{`${f(iv.lo)} se ${f(iv.hi)}`}</span>
    </>
  );
}

function Table({ v1, v2, c }: { v1: PwArm; v2: PwArm; c: NonNullable<PaywallDesignResponse["comparison"]> }) {
  const rows: { id: string; a: React.ReactNode; b: React.ReactNode; diff?: React.ReactNode; status?: RowStatus; unit?: string }[] = [
    {
      id: "viewers",
      a: <span className={cx("v")}>{fmt(v2.viewers)}</span>,
      b: <span className={cx("v")}>{fmt(v1.viewers)}</span>,
    },
    { id: "tappers", a: <RateCell r={v2.continueRate} />, b: <RateCell r={v1.continueRate} />, diff: <Diff d={c.continueRate} unit="pt" />, status: c.continueRate.status },
    { id: "buyers", a: <RateCell r={v2.buyRate} />, b: <RateCell r={v1.buyRate} />, diff: <Diff d={c.buyRate} unit="pt" />, status: c.buyRate.status },
    {
      id: "net",
      a: (
        <>
          <span className={cx("v")}>{usd(v2.netPerViewerUsd, 3)}</span>
          <span className={cx("nn")}>{`${usd(v2.netUsd)} / ${fmt(v2.viewers)}`}</span>
        </>
      ),
      b: (
        <>
          <span className={cx("v")}>{usd(v1.netPerViewerUsd, 3)}</span>
          <span className={cx("nn")}>{`${usd(v1.netUsd)} / ${fmt(v1.viewers)}`}</span>
        </>
      ),
      diff: <Diff d={c.netPerViewer} unit="usd" />,
      status: c.netPerViewer.status,
    },
    { id: "unloaded", a: <RateCell r={v2.pricesUnloaded} />, b: <RateCell r={v1.pricesUnloaded} />, diff: <Diff d={c.pricesUnloaded} unit="pt" />, status: c.pricesUnloaded.status },
    { id: "failed", a: <RateCell r={v2.failedShare} />, b: <RateCell r={v1.failedShare} />, diff: <Diff d={c.failedShare} unit="pt" />, status: c.failedShare.status },
  ];
  return (
    <div className={cx("tblwrap")}>
      <table className={cx("tbl", "stack")} data-table="paywall-design">
        <thead>
          <tr>
            <th>Number</th>
            <th className={cx("cur")}>v2 (naya)</th>
            <th>v1 (purana)</th>
            <th>Farq v2 − v1 · 95 % hadd</th>
            <th>Halat</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-row={r.id} className={cx(r.status ? `k-${r.status}` : "")}>
              <th scope="row" title={ROW_NAMES[r.id].mean}>
                {ROW_NAMES[r.id].name}
                <small>{ROW_NAMES[r.id].mean}</small>
              </th>
              <td className={cx("cur")} data-l="v2 naya">
                {r.a}
              </td>
              <td data-l="v1 purana">{r.b}</td>
              <td data-l="Farq">{r.diff ?? <span className={cx("v", "mut")}>—</span>}</td>
              <td data-l="Halat">{r.status ? <StatusPill s={r.status} /> : <span className={cx("nn")}>sirf ginti</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Results({ v1, v2 }: { v1: PwArm; v2: PwArm }) {
  return (
    <div className={cx("tblwrap")}>
      <table className={cx("tbl", "stack")} data-table="paywall-results">
        <thead>
          <tr>
            <th>Natija</th>
            <th className={cx("cur")}>v2 (naya)</th>
            <th>v1 (purana)</th>
          </tr>
        </thead>
        <tbody>
          {Object.keys(OUTCOME_WORDS).map((k) => (
            <tr key={k} data-outcome={k}>
              <th scope="row">{OUTCOME_WORDS[k]}</th>
              <td className={cx("cur")} data-l="v2 naya">
                <span className={cx("v")}>{fmt(v2.results[k] ?? 0)}</span>
                <span className={cx("nn")}>{`/ ${fmt(v2.pressers)} phones`}</span>
              </td>
              <td data-l="v1 purana">
                <span className={cx("v")}>{fmt(v1.results[k] ?? 0)}</span>
                <span className={cx("nn")}>{`/ ${fmt(v1.pressers)} phones`}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Countries({ data }: { data: PaywallDesignResponse }) {
  if (!data.countries.length) return <p className={cx("empty")}>Mulk ki koi line nahi.</p>;
  return (
    <div className={cx("tblwrap")}>
      <table className={cx("tbl", "stack")} data-table="paywall-countries">
        <thead>
          <tr>
            <th>Mulk</th>
            <th className={cx("cur")}>v2: viewers · Continue · kharidar · net</th>
            <th>v1: viewers · Continue · kharidar · net</th>
          </tr>
        </thead>
        <tbody>
          {data.countries.map((r) => (
            <tr key={r.country} data-country={r.country}>
              <th scope="row">{r.country === "other" ? "Baqi mulk" : r.country}</th>
              <td className={cx("cur")} data-l="v2 naya">
                <span className={cx("v")}>{`${fmt(r.v2.viewers)} · ${fmt(r.v2.tappers)} · ${fmt(r.v2.buyers)} · ${usd(r.v2.netUsd)}`}</span>
              </td>
              <td data-l="v1 purana">
                <span className={cx("v")}>{`${fmt(r.v1.viewers)} · ${fmt(r.v1.tappers)} · ${fmt(r.v1.buyers)} · ${usd(r.v1.netUsd)}`}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

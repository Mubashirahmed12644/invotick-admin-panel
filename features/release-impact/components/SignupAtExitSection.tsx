"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/api";
import { releaseImpactApi, unavailableReason } from "../api";
import type { MechanismStep, RangeChoice, SignupInviteResponse, Unavailable } from "../types";
import {
  SECOND_INVOICE_BADGE,
  SIGNUP_LEVEL_WORDS,
  SIGNUP_MECHANISM_WORDS,
  breachWords,
  day,
  fmt,
  pct,
  recommendationWords,
  sectionChip,
  signupResult,
  signupRowWords,
  unavailableText,
  weeksText,
} from "../words";
import { KpiTable } from "./KpiTable";
import { Icon, cx } from "./shared";
import { ArmKey, Fold, KpiTile, SectionTop, StatePill, TileGrid, VerdictChip } from "./Visual";

type Load = { rk: string; kind: "ok"; data: SignupInviteResponse } | { rk: string; kind: "unavailable"; reason: Unavailable } | { rk: string; kind: "error"; message: string };

const ON = "Dawat ke saath";
const OFF = "Bina dawat (holdout)";

/**
 * The "Signup at exit" section (decisions 0231, 0232; registry 157), round 3 of the Release Impact page. Its own read
 * and cache; until a guest phone is dealt an arm in the range it shows the honest "not shipped / no data yet" state
 * and no number.
 */
export default function SignupAtExitSection({ range, onFail }: { range: RangeChoice; onFail: (e: unknown) => boolean }) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const rk = String(range);

  useEffect(() => {
    let cancelled = false;
    releaseImpactApi
      .signupAtExit(range)
      .then((data) => !cancelled && setLoad({ rk, kind: "ok", data }))
      .catch((e) => {
        if (cancelled || onFail(e)) return;
        const reason = unavailableReason(e);
        setLoad(reason ? { rk, kind: "unavailable", reason } : { rk, kind: "error", message: getErrorMessage(e, "Signup at exit ka hisaab load nahi hua.") });
      });
    return () => {
      cancelled = true;
    };
  }, [rk, range, attempt, onFail]);

  const current = load?.rk === rk ? load : null;
  const computing = current?.kind === "unavailable" && current.reason === "computing" && attempt < 3;
  useEffect(() => {
    if (!computing) return;
    const t = window.setTimeout(() => setAttempt((a) => a + 1), 15_000);
    return () => window.clearTimeout(t);
  }, [computing, attempt]);

  const data = current?.kind === "ok" ? current.data : null;
  const badge = SECOND_INVOICE_BADGE[data?.verdict.badge ?? "not_started"];
  const running = data && data.state === "running" ? data : null;
  const rec = running ? recommendationWords({ section: { recommendation: running.recommendation, kpis: running.kpis, currentName: "1.5.5" } } as never) : null;
  const chip = data ? sectionChip(data.state, data.recommendation, data.verdict.breached.length > 0) : null;
  const kpi = (id: string) => running?.kpis.find((k) => k.id === id);

  return (
    <section className={cx("card", "sec", data?.verdict.badge === "worse" && "broken")} aria-labelledby="ri-signup">
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-signup"
          title="Signup at exit: dawat aur Account safety"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.5</b> (taiyari, ship nahi hui)
              </span>
              {data && <span>{`${day(data.range.from)} – ${day(data.range.to)}`}</span>}
            </>
          }
          kind={{ label: "Random guroh", tone: "rand", hint: "Random: hamare apne guroh (signup_invite_holdout_percent, code mein 20)" }}
          chips={
            chip ? (
              <>
                <VerdictChip chip={chip} />
                {running && <StatePill cls={badge.cls} word={badge.word} />}
              </>
            ) : (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            )
          }
        />
        {data?.verdict.breached.map((id) => {
          const k = data.kpis.find((x) => x.id === id);
          return (
            <div key={id} className={cx("strip", "bad")}>
              <Icon name="x" />
              <span>
                <b className={cx("t")}>{`Hifazati number toot gaya: ${signupRowWords(id).name}.`}</b>
                {k && k.lo != null ? `Poori 95 % hadd (${k.lo} se ${k.hi}) had ke buri taraf; n ${fmt(k.a?.n)} · ${fmt(k.b?.n)}. ` : `n ${fmt(k?.a?.n)} · ${fmt(k?.b?.n)}. `}
                {breachWords(k?.onBreach ?? null)}
              </span>
            </div>
          );
        })}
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
        {!current && (
          <div className={cx("skel")} aria-hidden="true">
            <div className={cx("sk", "skLine")} style={{ width: "60%" }} />
            <div className={cx("sk", "skBlock")} />
          </div>
        )}
        {current?.kind === "error" && (
          <div className={cx("statebox")}>
            <p>{current.message}</p>
            <button type="button" className={cx("btn", "fill")} onClick={() => setAttempt((a) => a + 1)}>
              <Icon name="refresh" />
              Dobara koshish
            </button>
          </div>
        )}
        {current?.kind === "unavailable" && (
          <div className={cx("strip", current.reason === "computing" ? "info" : "warn")} role="status">
            {current.reason === "computing" ? <span className={cx("spin")} aria-hidden="true" /> : <Icon name="warn" />}
            <span>{unavailableText(current.reason)}</span>
          </div>
        )}
        {data && data.state === "not_started" && (
          <div className={cx("statebox")}>
            <span className={cx("st", "thin")}>
              <Icon name="clock" />
              abhi data nahi
            </span>
            <h3>1.5.5 abhi ship nahi hui: kisi guest phone ko dawat ka guroh nahi mila</h3>
            <p>
              Is waqt mein koi <code>signup_invite_assigned</code> row nahi aayi, is liye koi number nahi dikhaya ja raha. Pehla eligible phone aate hi section
              khud bhar jata hai. <b>Zero ko &quot;theek&quot; nahi likha jata.</b>
            </p>
            {data.plan.neededHoldout != null && (
              <p className={cx("small", "mut")}>
                {`+3 pt (3 % se 6 %) dekhne ke liye takreeban ${fmt(data.plan.neededHoldout)} holdout aur ${fmt(data.plan.neededInvited)} dawat wale phone chahiye jin ke 14 din poore hon.`}
              </p>
            )}
          </div>
        )}
        {running && (
          <>
            {(running.capViolations.x > 0 || running.holdoutShownPhones > 0) && (
              <div className={cx("strip", "warn")}>
                <Icon name="warn" />
                <span>
                  <b className={cx("t")}>{`Had se zyada dawat: ${fmt(running.capViolations.x)} · holdout ke ${fmt(running.holdoutShownPhones)} phone ne dawat dekhi.`}</b>
                  Dono 0 hone chahiye (3 exit mein 1, hafte mein 3; holdout ko kabhi nahi). App ka hisaab check karein.
                </span>
              </div>
            )}
            <ArmKey a={`${ON} · ${fmt(running.population.invited)} phones`} b={`${OFF} · ${fmt(running.population.holdout)} phones`} />
            <TileGrid>
              {kpi("signup_14d") && <KpiTile hero k={kpi("signup_14d")!} wordsFor={signupRowWords} target="Umeed: +3 pt (3 % se 6 %)" />}
              {kpi("exit_confirmed") && <KpiTile k={kpi("exit_confirmed")!} wordsFor={signupRowWords} />}
              {kpi("shared_14d") && <KpiTile k={kpi("shared_14d")!} wordsFor={signupRowWords} />}
              {kpi("gone_14d") && <KpiTile k={kpi("gone_14d")!} wordsFor={signupRowWords} />}
              {kpi("ad_phone_day") && <KpiTile k={kpi("ad_phone_day")!} wordsFor={signupRowWords} />}
            </TileGrid>
            <figure className={cx("cc")}>
              <header>
                <h4>Dawat ke qadam (sirf dawat wala guroh)</h4>
              </header>
              {running.mechanism.map((m) => (
                <Bar key={m.key} label={SIGNUP_MECHANISM_WORDS[m.key] ?? m.key} m={m} />
              ))}
              <Bar label="Had se zyada dawat (0 hona chahiye)" m={running.capViolations} colour="var(--bad)" />
              <details className={cx("how")}>
                <summary>Graph kaise parhein</summary>
                <div className={cx("idea")}>Kahan log ruke: dawat dikhi → Google ya email → sign-in poora → guest ka kaam juda. Har qatar mein ginti.</div>
              </details>
            </figure>
          </>
        )}
        <Fold hint="declared umeed, nateeja, har KPI, ginti, switch">
          <div className={cx("facts")}>
            <span>Android aur iOS alag kabhi nahi milte; ye Android hai</span>
            <span>
              Badlav: <b>exit dialog par account ki dawat, sirf jo guest kamaye (share, 3 invoice, premium, 3 din)</b>
            </span>
            <span>Random: hamare apne guroh (signup_invite_holdout_percent, code mein 20)</span>
            {data && <span>{data.state === "not_started" ? "is waqt mein koi guroh nahi" : `${badge.small} · primary se`}</span>}
          </div>
          <div className={cx("exp")}>
            <p>
              <span className={cx("k")}>Umeed</span>
              <span>
                Declared (0232): dawat wale guroh mein 14 din mein account +3 pt zyada (maslan 3 % se 6 %); pehli invoice, ad ki kamai, premium, app mein
                rehna aur install na bigren.
              </span>
            </p>
            <p>
              <span className={cx("k")}>Nateeja</span>
              <span>{data ? signupResult(data) : "—"}</span>
            </p>
          </div>
          {running && (
            <div className={cx("small")} style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
              <span>{`Guroh: ${fmt(running.population.invited)} dawat · ${fmt(running.population.holdout)} holdout · ${fmt(running.population.paying)} premium guest (alag)`}</span>
              <span>
                {running.plan.weeksMore == null
                  ? "Kitne hafte: abhi andaza nahi"
                  : running.plan.weeksMore === 0
                    ? "Planned ginti poori"
                    : `${weeksText(running.plan.weeksMore, "+3 pt pakka dekhne")} (${fmt(running.plan.neededInvited)} dawat · ${fmt(running.plan.neededHoldout)} holdout)`}
              </span>
              <span>{`Hamare apne nikale: ${fmt(running.population.ours)} · 1.5.4 ya purane: ${fmt(running.population.olderBuild)} · do baar guroh: ${fmt(running.population.dealtTwice)} · 14 din baqi: ${fmt(running.population.pending14)}`}</span>
            </div>
          )}
          {rec && rec.tone === "neu" && (
            <div className={cx("strip", "neu")}>
              <Icon name="info" />
              <span>
                <b className={cx("t")}>{rec.title}</b>
                {rec.body}
              </span>
            </div>
          )}
          {running && (
            <>
              <KpiTable kpis={running.kpis} nameA={ON} nameB={OFF} wordsFor={signupRowWords} subFor={(g) => (g === "g1" ? "eligible hone ke 14 din" : undefined)} />
              <FoldLevels data={running} />
            </>
          )}
          <div className={cx("foot")}>
            <b>Switch:</b> <code>signup_exit_invite_enabled</code> (toot par band), <code>signup_invite_holdout_percent</code>, <code>account_safety_line_enabled</code>,{" "}
            <code>signup_invite_cap_exits</code>, <code>signup_invite_cap_per_week</code>. Holdout ka code-default 20, 0 nahi.
            <ul>
              <li>Dawat kabhi invoice banane, kharidne ya ad ke beech nahi aati (0231): ye panel bhi aisa koi mashwara nahi deta.</li>
              <li>Premium guests (deal par paying=true) dono gurohon se bahar hain, chahe bucket ne koi bhi guroh diya ho: unki apni qatar, faisle mein nahi.</li>
              <li>Play ke crash, ANR aur uninstall: source baqi; uninstall ki jagah andaza.</li>
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

function Bar({ label, m, colour }: { label: string; m: MechanismStep; colour?: string }) {
  const share = m.n > 0 ? (m.x / m.n) * 100 : null;
  return (
    <div className={cx("pbar")}>
      <span>{label}</span>
      <span className={cx("tr")}>
        <i style={{ width: `${share == null ? 0 : Math.round(share)}%`, background: colour }} />
      </span>
      <span className={cx("num")}>
        <b>{share == null ? "—" : pct(share, 0)}</b> <span className={cx("mut")}>{`${fmt(m.x)} / ${fmt(m.n)}`}</span>
      </span>
    </div>
  );
}

function FoldLevels({ data }: { data: SignupInviteResponse }) {
  const levels = Object.entries(data.shownByLevel);
  const levelTotal = levels.reduce((a, [, v]) => a + v, 0);
  return (
    <figure className={cx("cc")}>
      <header>
        <h4>Safety level aur doosri qatarain</h4>
      </header>
      <div className={cx("idea")}>Dawat kis safety level par dikhi; premium guests; account bana kar 7 din mein wapas na aane wale (ulta asar).</div>
      {levels.map(([k, v]) => (
        <Bar key={k} label={`Dawat dikhi: ${SIGNUP_LEVEL_WORDS[k] ?? k}`} m={{ key: k, x: v, n: levelTotal }} />
      ))}
      <Bar label="Premium guest: 14 din mein account" m={data.paying} colour="var(--arm-b)" />
      <Bar label="Account bana, 7 din mein wapas nahi aaye" m={data.signupsGone7} colour="var(--arm-b)" />
    </figure>
  );
}

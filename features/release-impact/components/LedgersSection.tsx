"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/api";
import { releaseImpactApi, unavailableReason } from "../api";
import type {
  LedgerReading,
  LedgerResponse,
  MechanismStep,
  RangeChoice,
  Unavailable,
} from "../types";
import {
  LEDGER_FLAG_WORDS,
  LEDGER_FUNNEL_WORDS,
  LEDGER_LEFT_OUT,
  LEDGER_READING_WORDS,
  SECOND_INVOICE_BADGE,
  breachWords,
  day,
  fmt,
  ledgerRecommendationWords,
  ledgerResult,
  ledgerRowWords,
  pct,
  sectionChip,
  unavailableText,
} from "../words";
import { KpiTable } from "./KpiTable";
import { Icon, cx } from "./shared";
import {
  ArmKey,
  Fold,
  KpiTile,
  SectionTop,
  StatePill,
  Tile,
  TileGrid,
  VerdictChip,
} from "./Visual";

type Load =
  | { rk: string; kind: "ok"; data: LedgerResponse }
  | { rk: string; kind: "unavailable"; reason: Unavailable }
  | { rk: string; kind: "error"; message: string };

const NEW = "Naya look (v2)";
const OLD = "Purana look (v1)";

/**
 * The "Ledgers" section (decisions 0243 and 0254; registry 161), round 6 of the Release Impact page. Its own read and cache.
 * Until a phone's Ledgers screen carries a `design` it shows the honest "not started / no data yet" state and no number;
 * a phone with no `design` is "unknown", never v1. Every figure is per look, phones are the unit, n is on every cell.
 */
export default function LedgersSection({
  range,
  onFail,
}: {
  range: RangeChoice;
  onFail: (e: unknown) => boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const rk = String(range);

  useEffect(() => {
    let cancelled = false;
    releaseImpactApi
      .ledgers(range)
      .then((data) => !cancelled && setLoad({ rk, kind: "ok", data }))
      .catch((e) => {
        if (cancelled || onFail(e)) return;
        const reason = unavailableReason(e);
        setLoad(
          reason
            ? { rk, kind: "unavailable", reason }
            : {
                rk,
                kind: "error",
                message: getErrorMessage(e, "Ledgers ka hisaab load nahi hua."),
              },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [rk, range, attempt, onFail]);

  const current = load?.rk === rk ? load : null;
  const computing =
    current?.kind === "unavailable" &&
    current.reason === "computing" &&
    attempt < 3;
  useEffect(() => {
    if (!computing) return;
    const t = window.setTimeout(() => setAttempt((a) => a + 1), 15_000);
    return () => window.clearTimeout(t);
  }, [computing, attempt]);

  const data = current?.kind === "ok" ? current.data : null;
  const badge =
    SECOND_INVOICE_BADGE[
      data?.verdict.badge === "amber" || data?.verdict.badge === "red"
        ? "worse"
        : (data?.verdict.badge ?? "thin")
    ];
  const running =
    data && data.state === "running" && !data.truncated ? data : null;
  const rec = running ? ledgerRecommendationWords(running) : null;
  const chip = data
    ? sectionChip(
        data.state,
        data.recommendation,
        data.verdict.breached.length > 0,
      )
    : null;
  const kpi = (id: string) => running?.kpis.find((k) => k.id === id);

  return (
    <section
      className={cx("card", "sec", data?.verdict.badge === "worse" && "broken")}
      aria-labelledby="ri-ledgers"
    >
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-ledgers"
          title="Ledgers: naya look aur purana look"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.6</b> (build 120, switch band)
              </span>
              {data && (
                <span>{`${day(data.range.from)} – ${day(data.range.to)}`}</span>
              )}
            </>
          }
          kind={{
            label: "Random guroh",
            tone: "rand",
            hint: "Random: ledger_design_v2_percent (har phone ka apna bucket); dono switch chahiye",
          }}
          chips={
            chip && running ? (
              <>
                <VerdictChip chip={chip} />
                <StatePill cls={badge.cls} word={badge.word} />
              </>
            ) : chip && data ? (
              <VerdictChip chip={chip} />
            ) : (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            )
          }
        />
        {running?.verdict.breached.map((id) => {
          const k = running.kpis.find((x) => x.id === id);
          return (
            <div key={id} className={cx("strip", "bad")}>
              <Icon name="x" />
              <span>
                <b
                  className={cx("t")}
                >{`Hifazati number toot gaya: ${ledgerRowWords(id).name}.`}</b>
                n {fmt(k?.a?.n)} · {fmt(k?.b?.n)}.{" "}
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
            <button
              type="button"
              className={cx("btn", "fill")}
              onClick={() => setAttempt((a) => a + 1)}
            >
              <Icon name="refresh" />
              Dobara koshish
            </button>
          </div>
        )}
        {current?.kind === "unavailable" && (
          <div
            className={cx(
              "strip",
              current.reason === "computing" ? "info" : "warn",
            )}
            role="status"
          >
            {current.reason === "computing" ? (
              <span className={cx("spin")} aria-hidden="true" />
            ) : (
              <Icon name="warn" />
            )}
            <span>{unavailableText(current.reason)}</span>
          </div>
        )}
        {data?.truncated && (
          <div className={cx("strip", "warn")} role="alert">
            <Icon name="warn" />
            <span>
              Is waqt mein rows itni zyada hain ke server ne gin-na rok diya.
              Adhoore numbers nahi dikhaye ja rahe: chhota waqt chunein.
            </span>
          </div>
        )}
        {data && data.state === "not_started" && !data.truncated && (
          <div className={cx("statebox")}>
            <span className={cx("st", "thin")}>
              <Icon name="clock" />
              abhi data nahi
            </span>
            <h3>
              Naya Ledgers look abhi kisi phone par nahi chala: koi design ka
              nishan nahi aaya
            </h3>
            <p>
              Is waqt mein kisi Ledgers screen ki row par <code>design</code>{" "}
              (v1 ya v2) nahi aayi, is liye koi number nahi dikhaya ja raha.
              Naya look tab chalta hai jab Remote Config mein{" "}
              <code>ledger_design_v2_enabled</code> true ho <b>aur</b>{" "}
              <code>ledger_design_v2_percent</code> 0 se zyada ho.{" "}
              <b>Zero ko &quot;theek&quot; nahi likha jata.</b>
            </p>
            {data.population.unknown > 0 && (
              <p
                className={cx("small", "mut")}
              >{`${fmt(data.population.unknown)} phones ne Ledgers kholi lekin nishan nahi tha (purani build ya test band): ye v1 nahi parhe jate, sirf "maloom nahi".`}</p>
            )}
          </div>
        )}
        {running && (
          <>
            {(running.integrity.ratioOff ||
              running.integrity.badRows > 0 ||
              running.integrity.assignedTwice > 0) && (
              <div className={cx("strip", "warn")}>
                <Icon name="warn" />
                <span>
                  <b className={cx("t")}>
                    Data ki galti ki nishani: pehle ye theek karein, phir number
                    parhein.
                  </b>
                  {running.integrity.ratioOff &&
                    `Naye look ke phones ${running.integrity.observedNewShare} % hain, Remote Config ka share ${running.integrity.declaredPercent} % tha (3 pt se zyada ka farq). `}
                  {running.integrity.badRows > 0 &&
                    `design mein ghalat lafz (${running.integrity.badValues.join(", ")}): ${fmt(running.integrity.badRows)} rows. `}
                  {running.integrity.assignedTwice > 0 &&
                    `${fmt(running.integrity.assignedTwice)} phones ko ledger_design_assigned do baar mila (ek baar hona chahiye).`}
                </span>
              </div>
            )}
            <ArmKey
              a={`${NEW} · ${fmt(running.population.listPhonesNew)} phones ne list kholi`}
              b={`${OLD} · ${fmt(running.population.listPhonesOld)} phones ne list kholi`}
            />
            <TileGrid>
              {kpi("page_phone_share") && (
                <KpiTile
                  hero
                  k={kpi("page_phone_share")!}
                  wordsFor={ledgerRowWords}
                  target="Umeed: kam se kam purane jitna, behtar ho to achha; 10 pt se zyada kam = toot"
                />
              )}
              {kpi("pages_per_phone") && (
                <KpiTile
                  k={kpi("pages_per_phone")!}
                  wordsFor={ledgerRowWords}
                />
              )}
              {kpi("statement_phone_share") && (
                <KpiTile
                  k={kpi("statement_phone_share")!}
                  wordsFor={ledgerRowWords}
                  target="Hifazat: purane se kam nahi"
                />
              )}
              {kpi("statement_open_share") && (
                <KpiTile
                  k={kpi("statement_open_share")!}
                  wordsFor={ledgerRowWords}
                />
              )}
              {kpi("statement_failed") && (
                <KpiTile
                  k={kpi("statement_failed")!}
                  wordsFor={ledgerRowWords}
                  target="Hadd: naye look mein 2 % se kam"
                />
              )}
              {kpi("errors_ledger") && (
                <KpiTile k={kpi("errors_ledger")!} wordsFor={ledgerRowWords} />
              )}
            </TileGrid>
            <TileGrid>
              {["period_preset", "rows_switch", "zoom_in", "filter_used"].map(
                (key) => {
                  const r = running.readings.find((x) => x.key === key);
                  const w = LEDGER_READING_WORDS[key];
                  if (!r || !w) return null;
                  const f = LEDGER_FLAG_WORDS[r.flag];
                  return (
                    <Tile
                      key={key}
                      label={w.name}
                      title={`${w.name} · ${w.alarm}`}
                      a={r.value == null ? "—" : pct(r.value)}
                      delta={f.word}
                      tone={f.tone}
                      n={`${fmt(r.x)} / ${fmt(r.n)} phones (sirf naya look)`}
                      target={`Band: ${w.band}`}
                    />
                  );
                },
              )}
            </TileGrid>
          </>
        )}
        <Fold hint="declared umeed, nateeja, har KPI, ginti, switch">
          <div className={cx("facts")}>
            <span>Android aur iOS alag kabhi nahi milte; ye Android hai</span>
            <span>
              Badlav:{" "}
              <b>
                Ledgers ka naya look: compact list, client page par statement ki
                tasveer, period bar
              </b>{" "}
              (decision 0243)
            </span>
            <span>
              Random: ledger_design_v2_percent (dono switch chahiye); jinhon ne
              design ka nishan nahi diya wo &quot;maloom nahi&quot; hain, v1
              nahi
            </span>
            {data && data.state === "running" && (
              <span>{`${badge.small} · primary se`}</span>
            )}
          </div>
          <div className={cx("exp")}>
            <p>
              <span className={cx("k")}>Umeed</span>
              <span>
                Declared (0243): jin phones ne Ledgers khola wo naye look mein
                client page purane se kam nahi kholte (10 pt se zyada kam =
                toot), aur Share / Print / Download purane se kam nahi;
                statement 2 % se kam fail; galtiyan +50 % se zyada na barhein.
                Naye controls (period, Rows, zoom) apni hadd ke andar.
              </span>
            </p>
            <p>
              <span className={cx("k")}>Nateeja</span>
              <span>{data ? ledgerResult(data) : "—"}</span>
            </p>
          </div>
          {running && (
            <div
              className={cx("small")}
              style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}
            >
              <span>{`Ledgers wale phones: ${fmt(running.population.ledgerPhones)} · naya look ${fmt(running.population.newPhones)} · v1 ${fmt(running.population.oldPhones)} · do looks dekhe ${fmt(running.population.mixed)} (alag) · nishan nahi ${fmt(running.population.unknown)} (maloom nahi, v1 nahi)`}</span>
              <span>{`Client page kholne wale: naya ${fmt(running.population.pagePhonesNew)} · v1 ${fmt(running.population.pagePhonesOld)}`}</span>
              <span>
                {running.plan.weeksMore == null
                  ? "Kitne hafte: abhi andaza nahi"
                  : running.plan.weeksMore === 0
                    ? "Is farq ke liye ginti poori"
                    : `Takreeban ${running.plan.weeksMore} hafte aur (10 pt ka farq pakka dekhne ko ${fmt(running.plan.neededPerArm)} phones har look)`}
              </span>
              <span>{`Hamare apne nikale: ${fmt(running.population.ours)} · design ka ghalat lafz: ${fmt(running.integrity.badRows)} rows · pehle nishan se pehle ki rows (nahi gini): ${fmt(running.integrity.rowsBeforeStamp)}`}</span>
              <span>{`Builds: ${running.builds.map((b) => `${b.arm === "new" ? "naya" : "v1"} ${b.versionCode}: ${fmt(b.phones)}`).join(" · ") || "—"}`}</span>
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
              <figure className={cx("cc")}>
                <header>
                  <h4>Qatar: list se statement tak (har look alag, phones)</h4>
                </header>
                <div className={cx("idea")}>
                  Har look ki apni qatar. Client page aur statement ki ginti un
                  phones par hai jinhon ne client page khola; list se page par
                  list kholne walon par.
                </div>
                <strong className={cx("small")}>{NEW}</strong>
                {running.funnelNew.map((m) => (
                  <Bar
                    key={`n-${m.key}`}
                    label={LEDGER_FUNNEL_WORDS[m.key] ?? m.key}
                    m={m}
                  />
                ))}
                <strong className={cx("small")}>{OLD}</strong>
                {running.funnelOld.map((m) => (
                  <Bar
                    key={`o-${m.key}`}
                    label={LEDGER_FUNNEL_WORDS[m.key] ?? m.key}
                    m={m}
                    colour="var(--arm-b)"
                  />
                ))}
              </figure>
              <Readings readings={running.readings} />
            </>
          )}
          {running && (
            <KpiTable
              kpis={running.kpis}
              nameA={NEW}
              nameB={OLD}
              wordsFor={ledgerRowWords}
              only={["primary", "ledger_guard"]}
            />
          )}
          {running && (
            <p className={cx("small", "mut")}>
              Pinch aur double tap tap nahi hote, is liye zoom ka number sirf
              button ki ginti hai (neeche ki taraf andaza). Statement share ka
              nateeja system chooser nahi batata.
            </p>
          )}
          <div className={cx("foot")}>
            <b>Switch:</b> <code>ledger_design_v2_enabled</code> (toot par
            false) aur <code>ledger_design_v2_percent</code> (0 = koi nahi).
            Dono ke bina naya look nahi chalta.
            <ul>
              {(data?.leftOut ?? []).map((k) => (
                <li key={k}>{LEDGER_LEFT_OUT[k] ?? k}</li>
              ))}
              <li>
                Ad ya paywall hataane ka mashwara ye panel kabhi nahi deta.
              </li>
              <li>
                <code>v2</code> ek se zyada builds par chal sakta hai (1.5.6 ka
                compact look aur baad ka naya design): upar Builds ki qatar
                dekhein, aur zarurat ho to endpoint par{" "}
                <code>appVersionCode</code> se sirf naye build ko parhein.
              </li>
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

function Bar({
  label,
  m,
  colour,
}: {
  label: string;
  m: MechanismStep;
  colour?: string;
}) {
  const share = m.n > 0 ? (m.x / m.n) * 100 : null;
  return (
    <div className={cx("pbar")}>
      <span>{label}</span>
      <span className={cx("tr")}>
        <i
          style={{
            width: `${share == null ? 0 : Math.round(share)}%`,
            background: colour,
          }}
        />
      </span>
      <span className={cx("num")}>
        <b>{share == null ? "—" : pct(share, 0)}</b>{" "}
        <span className={cx("mut")}>{`${fmt(m.x)} / ${fmt(m.n)}`}</span>
      </span>
    </div>
  );
}

/** The new look's own controls, each against the band decision 0243 declared; the old look has none of them. */
function Readings({ readings }: { readings: LedgerReading[] }) {
  return (
    <div className={cx("tblwrap")}>
      <table className={cx("tbl", "stack")}>
        <caption
          className={cx("small", "mut")}
          style={{ textAlign: "left", padding: "6px 0" }}
        >
          Naye look ke apne controls (sirf naya look, purane mein ye hain hi
          nahi)
        </caption>
        <thead>
          <tr>
            <th>Control</th>
            <th>Phones</th>
            <th>95 % hadd</th>
            <th>Declared band</th>
            <th>Halat</th>
          </tr>
        </thead>
        <tbody>
          {readings.map((r) => {
            const w = LEDGER_READING_WORDS[r.key];
            const f = LEDGER_FLAG_WORDS[r.flag];
            return (
              <tr
                key={r.key}
                className={cx(
                  r.flag === "alarm"
                    ? "k-red"
                    : r.flag === "thin"
                      ? "k-thin"
                      : "k-plain",
                )}
              >
                <th scope="row">
                  {w?.name ?? r.key}
                  {w?.alarm && <small>{w.alarm}</small>}
                </th>
                <td data-l="Phones">
                  <span className={cx("v")}>
                    {r.value == null ? "—" : pct(r.value)}
                  </span>
                  <span
                    className={cx("nn")}
                  >{`${fmt(r.x)} / ${fmt(r.n)}`}</span>
                </td>
                <td data-l="95 % hadd">
                  {r.lo == null || r.hi == null
                    ? "—"
                    : `${pct(r.lo)} se ${pct(r.hi)}`}
                </td>
                <td data-l="Declared band">{w?.band ?? "—"}</td>
                <td data-l="Halat">
                  <span
                    className={cx(
                      "st",
                      f.tone === "bad"
                        ? "red"
                        : f.tone === "warn"
                          ? "amber"
                          : f.tone === "good"
                            ? "plain"
                            : "thin",
                    )}
                  >
                    {f.word}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

"use client";

import { releaseImpactApi } from "../api";
import { FEATURE_BUILDS, FEATURE_CARDS, FEATURE_LEFT_OUT, FEATURE_RECOMMENDATION, FEATURE_ROWS, FEATURE_SECTIONS, type FeatureSectionId } from "../featureWords";
import type { FeatureCard, FeatureResponse, FeatureRow, RangeChoice } from "../types";
import { day, fmt } from "../words";
import { LoadStates, useSectionRead } from "./Cohort157";
import { Fold, SectionTop } from "./Visual";
import { Icon, StatusPill, cx } from "./shared";

const percent = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(1)} %`);
const value = (row: FeatureRow, v: number | null | undefined) => (v == null ? "—" : row.unit === "seconds" ? `${v.toFixed(1)} s` : `${v.toFixed(1)} %`);
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;

/** The declared limit beside the row's name: a ceiling, a floor, or how far it may move. */
function limit(row: FeatureRow): string | null {
  if (row.atMost != null) return `had: ≤ ${row.atMost} %`;
  if (row.atLeast != null) return `umeed: ≥ ${row.atLeast} %`;
  if (row.tolerance != null) return `had: ${row.tolerance} pt`;
  return null;
}

/**
 * The words of a quiet row. "koi saaf farq nahi" is only for a comparison whose interval holds zero; a figure held
 * against a declared line has nothing to differ from, so it says where it stands to that line.
 */
function plainWord(row: FeatureRow): string | undefined {
  if (row.diff != null) return (row.lo ?? 0) <= 0 && (row.hi ?? 0) >= 0 ? undefined : "had ke andar";
  if (row.atLeast != null) return (row.a?.value ?? 0) >= row.atLeast ? "umeed poori" : "abhi saaf nahi";
  return "had ke andar";
}

function Side({ row, side }: { row: FeatureRow; side: "a" | "b" }) {
  const c = row[side];
  // Nobody on this side is a dash, never a zero.
  if (!c || !c.n) return <span className={cx("v", "mut")}>—</span>;
  return (
    <>
      <span className={cx("v")}>{value(row, c.value)}</span>
      <span className={cx("nn")}>{row.unit === "seconds" ? `n ${fmt(c.n)}` : `${fmt(c.x)} / ${fmt(c.n)}`}</span>
    </>
  );
}

function Rows({ rows, old }: { rows: FeatureRow[]; old: boolean }) {
  if (!rows.length) return null;
  return (
    <div className={cx("tblwrap")}>
      <table className={cx("tbl", "stack")}>
        <thead>
          <tr>
            <th>Number</th>
            <th className={cx("cur")}>Naya</th>
            {old && <th>Purana</th>}
            {old && <th>Farq · 95 % hadd</th>}
            <th>Halat</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={cx(`k-${row.status}`)}>
              <th scope="row">
                {FEATURE_ROWS[row.id] ?? row.id}
                {limit(row) && <small>{limit(row)}</small>}
              </th>
              <td className={cx("cur")} data-l="Naya">
                <Side row={row} side="a" />
              </td>
              {old && (
                <td data-l="Purana">
                  <Side row={row} side="b" />
                </td>
              )}
              {old && (
                <td data-l="Farq">
                  {row.diff == null ? (
                    <span className={cx("v", "mut")}>—</span>
                  ) : (
                    <>
                      <span className={cx("v")}>{`${signed(row.diff)} pt`}</span>
                      <span className={cx("nn")}>{row.lo != null && row.hi != null ? `${signed(row.lo)} se ${signed(row.hi)}` : ""}</span>
                    </>
                  )}
                </td>
              )}
              <td data-l="Halat">{row.status === "none" ? <span className={cx("nn")}>sirf ginti</span> : <StatusPill s={row.status} label={row.status === "plain" ? plainWord(row) : undefined} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const BADGE: Record<FeatureCard["badge"], string> = {
  no_data: "abhi data nahi",
  thin: "data kam",
  plain: "theek",
  better: "behtar",
  worse: "bura",
  amber: "dekhte rahein",
  red: "hifazat toot gayi",
};

function Card({ card }: { card: FeatureCard }) {
  const words = FEATURE_CARDS[card.id] ?? { title: card.id, who: "", unit: "" };
  const main = card.rows.find((r) => r.primary);
  const hasOld = card.rows.some((r) => r.b != null);
  const front = card.rows.filter((r) => r.group === "number" || r.group === "guard");
  const rest = card.rows.filter((r) => r.group === "road" || r.group === "detail");
  const tone = card.badge === "no_data" ? "thin" : card.badge;
  return (
    <article className={cx("cmpCard")} data-card={card.id}>
      <div className={cx("cmpHead")}>
        <h3>{words.title}</h3>
        <span className={cx("sub")}>
          {FEATURE_BUILDS[card.firstCode] ?? `build ${card.firstCode} se`} · {card.switchKey ? `switch: ${card.switchKey}` : "koi switch nahi (sirf nayi release)"}
        </span>
        <div className={cx("chips")}>
          <span className={cx("st", tone)}>{BADGE[card.badge]}</span>
          {card.state === "running" && <span className={cx("pill2")}>{FEATURE_RECOMMENDATION[card.recommendation]}</span>}
        </div>
      </div>
      {words.expect && <p className={cx("sub")}>{words.expect}</p>}
      {card.state === "no_data" ? (
        <p className={cx("empty")}>{`Abhi data nahi: ${words.who} 0. Ye "kisi ne use nahi kiya" nahi hai.`}</p>
      ) : (
        <>
          <p className={cx("pairs")}>
            <span>
              <b>{main ? percent(main.a?.value) : fmt(card.base)}</b>
              {main ? (FEATURE_ROWS[main.id] ?? main.id) : words.who}
            </span>
            {main?.b && <span>{`purana ${percent(main.b.value)}`}</span>}
            <span>{`n ${fmt(card.base)}${card.baseOld != null ? ` · purana ${fmt(card.baseOld)}` : ""} ${words.unit}`}</span>
          </p>
          {card.breached.length > 0 && (
            <div className={cx("strip", "bad")} role="alert">
              <Icon name="x" />
              <span>
                <b className={cx("t")}>{`Toota: ${card.breached.map((id) => FEATURE_ROWS[id] ?? id).join(", ")}`}</b>
                {card.switchKey ? `Band karne ke liye: Remote Config ${card.switchKey} = false (aap ke haan ke baad).` : "Is ka switch nahi: theek karna nayi release se."}
              </span>
            </div>
          )}
          <Rows rows={front} old={hasOld} />
          {rest.length > 0 && (
            <Fold title="Rasta aur tafseel" hint={`${rest.length} numbers`}>
              <Rows rows={rest} old={rest.some((r) => r.b != null)} />
            </Fold>
          )}
        </>
      )}
    </article>
  );
}

/** One feature section of decision 0265: its own read and cache; the last 30 days unless a range is picked. */
export default function FeatureSection({ section, range, onFail }: { section: FeatureSectionId; range: RangeChoice; onFail: (e: unknown) => boolean }) {
  const words = FEATURE_SECTIONS[section];
  const { current, retry } = useSectionRead<FeatureResponse>(releaseImpactApi[section], range, onFail, words.failText, section);
  const data = current?.kind === "ok" ? current.data : null;
  const cards = data?.truncated ? [] : (data?.cards ?? []);
  const broken = cards.filter((c) => c.badge === "red").length;
  const waiting = cards.filter((c) => c.state === "no_data").length;
  const id = `ri-${section}`;
  return (
    <section className={cx("card", "sec", broken > 0 && "broken")} aria-labelledby={id}>
      <div className={cx("secHead")}>
        <SectionTop
          id={id}
          title={words.title}
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              {data && (
                <span>
                  <Icon name="cal" />
                  {`${day(data.range.from)} – ${day(data.range.to)}`}
                </span>
              )}
              {data && data.ourPhones > 0 && <span>{`${fmt(data.ourPhones)} hamare phones nikale`}</span>}
            </>
          }
          kind={{ label: "Pehle / baad", tone: "assoc", hint: words.hint }}
          chips={
            !data ? (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            ) : data.state === "not_started" ? (
              <span className={cx("st", "thin")}>abhi shuru nahi</span>
            ) : (
              <>
                <span className={cx("st", broken ? "red" : "plain")}>{broken ? `${broken} toota` : "koi toota nahi"}</span>
                {waiting > 0 && <span className={cx("st", "thin")}>{`${waiting} mein data nahi`}</span>}
              </>
            )
          }
        />
      </div>
      <div className={cx("secBody")}>
        <LoadStates current={current} retry={retry} truncated={data?.truncated ?? false} />
        {data && data.readDates.length > 0 && (
          <div className={cx("reads")}>
            <span>Parhne ki tareekhein:</span>
            {data.readDates.map((r) => (
              <span key={r.label} className={cx("rdChip", r.state)}>{`${r.label} · ${day(r.at)}`}</span>
            ))}
          </div>
        )}
        {cards.map((c) => (
          <Card key={c.id} card={c} />
        ))}
        {data && (
          <Fold title="Jo yahan nahi gina gaya">
            <ul>
              {data.leftOut.map((k) => (
                <li key={k}>{FEATURE_LEFT_OUT[k] ?? k}</li>
              ))}
              <li>Pehle / baad ka farq sabab sabit nahi karta; jo phone beech mein update hua woh dono taraf gina gaya.</li>
              <li>Toota tabhi: kam az kam 100 phones har taraf (ya ek taraf ke hisse par 30), aur farq poori 95 % hadd ke saath had se bahar.</li>
            </ul>
          </Fold>
        )}
      </div>
    </section>
  );
}

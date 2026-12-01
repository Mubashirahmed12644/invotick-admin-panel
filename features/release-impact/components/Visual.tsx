import type { ReactNode } from "react";
import type { Kpi, RowStatus } from "../types";
import { cellValue, deltaTone, diffText, fmt, rowWords, shortLabel, tileTooltip, type ChipTone, type RowWords, type VerdictChipData } from "../words";
import { Icon, StatusPill, cx } from "./shared";

/**
 * The glance layer of every Release Impact section (owner, 2026-12-01: "ye bohat ziyada texty ho gaya hy"): one verdict
 * chip, a few big numbers each with a small difference and a pair of bars, and everything else behind one fold. Nothing is
 * removed from the page: the sentences, the denominators and the tables are in the fold, the long name of a number is in
 * its tooltip.
 */

/** The decision chip: plain Urdu word, the English word small, one short reason. */
export function VerdictChip({ chip }: { chip: VerdictChipData }) {
  return (
    <span className={cx("vchip", chip.tone)} role="status">
      <Icon name={chip.icon} />
      <span>
        <b>{chip.word}</b>
        <small>{`${chip.en} · ${chip.small}`}</small>
      </span>
    </span>
  );
}

/** The statistical state next to the decision: data kam / behtar / bura / koi saaf farq nahi. A quiet pill, never the loudest thing. */
export function StatePill({ cls, word }: { cls: string; word: string }) {
  const c = cls === "status-clear" ? "plain" : cls;
  return <span className={cx("st", c)}>{word.charAt(0) + word.slice(1).toLowerCase()}</span>;
}

/** The header of a section: title, one line of facts, the chips on the right. */
export function SectionTop({ id, title, facts, chips, kind }: { id: string; title: string; facts: ReactNode; chips: ReactNode; kind?: { label: string; hint: string; tone: "rand" | "stage" | "assoc" } }) {
  return (
    <div className={cx("secTop")}>
      <div className={cx("secTitle")}>
        <h2 id={id}>{title}</h2>
        <div className={cx("facts")}>{facts}</div>
        {kind && (
          <span className={cx("kind", kind.tone)} title={kind.hint}>
            <Icon name={kind.tone === "rand" ? "users" : kind.tone === "stage" ? "users" : "cal"} />
            {kind.label}
          </span>
        )}
      </div>
      <div className={cx("chips")}>{chips}</div>
    </div>
  );
}

/** Blue = the new thing, orange = what it is measured against: said once per section. */
export function ArmKey({ a, b }: { a: string; b: string }) {
  return (
    <div className={cx("armKey")}>
      <span>
        <i className={cx("dotA")} />
        {a}
      </span>
      <span>
        <i className={cx("dotB")} />
        {b}
      </span>
    </div>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  return (
    <div className={cx("tilesBox")}>
      <div className={cx("tiles")}>{children}</div>
    </div>
  );
}

interface TileProps {
  label: string;
  title?: string;
  hero?: boolean;
  /** Displayed values; the bars use `aNum` and `bNum` (same scale for both, starting at zero). */
  a: string;
  b?: string;
  aNum?: number | null;
  bNum?: number | null;
  delta?: string;
  tone?: "good" | "bad" | "warn" | "neu";
  status?: RowStatus;
  n?: string;
  target?: string;
  note?: string;
}

/** One big number: the new arm large, the other small beside it, a pair of bars on a common zero, the difference, the count. */
export function Tile(p: TileProps) {
  const scale = Math.max(p.aNum ?? 0, p.bNum ?? 0) || 0;
  const w = (v: number | null | undefined) => (v == null || scale <= 0 ? 0 : Math.max(2, Math.round((Math.max(0, v) / scale) * 100)));
  const hasBars = p.aNum != null && p.bNum != null && scale > 0;
  return (
    <div className={cx("tile", p.hero && "hero")} title={p.title}>
      <div className={cx("tLab")}>{p.label}</div>
      <div className={cx("tVal")}>
        <span className={cx("tA")}>{p.a}</span>
        {p.b != null && (
          <span className={cx("tB")}>
            <i className={cx("dotB")} />
            {p.b}
          </span>
        )}
      </div>
      {hasBars && (
        <div className={cx("tBars")} aria-hidden="true">
          <span className={cx("tr")}>
            <i className={cx("bA")} style={{ width: `${w(p.aNum)}%` }} />
          </span>
          <span className={cx("tr")}>
            <i className={cx("bB")} style={{ width: `${w(p.bNum)}%` }} />
          </span>
        </div>
      )}
      <div className={cx("tFoot")}>
        {p.delta != null && <span className={cx("tDelta", p.tone ?? "neu")}>{p.delta}</span>}
        {p.status && <StatusPill s={p.status} />}
      </div>
      {p.n && <div className={cx("tN")}>{p.n}</div>}
      {p.note && <div className={cx("tN")}>{p.note}</div>}
      {p.target && <div className={cx("tTarget")}>{p.target}</div>}
    </div>
  );
}

/** A tile read from a KPI row exactly as the table below reads it: same value, same difference, same n, same status. */
export function KpiTile({ k, hero, target, wordsFor = rowWords }: { k: Kpi; hero?: boolean; target?: string; wordsFor?: (id: string) => RowWords }) {
  const w = wordsFor(k.id);
  const nA = k.a?.n;
  const nB = k.b?.n;
  const arrow = k.diff == null || Math.abs(k.diff) < 0.0005 ? "" : k.diff > 0 ? "▲ " : "▼ ";
  return (
    <Tile
      hero={hero}
      label={shortLabel(k.id, wordsFor)}
      title={tileTooltip(k, w)}
      a={cellValue(k.unit, k.a)}
      b={k.b ? cellValue(k.unit, k.b) : undefined}
      aNum={k.a?.value ?? null}
      bNum={k.b?.value ?? null}
      delta={k.diff == null ? undefined : `${arrow}${diffText(k)}`}
      tone={deltaTone(k.status)}
      status={k.status}
      n={nA == null && nB == null ? undefined : `n ${fmt(nA)} · ${fmt(nB)}`}
      target={target}
    />
  );
}

/** The fold: everything the section used to print, closed by default. */
export function Fold({ children, title = "Ye numbers kaise gine gaye", hint }: { children: ReactNode; title?: string; hint?: string }) {
  return (
    <details className={cx("howbox", "disc")}>
      <summary>
        <Icon name="chev" />
        <span>{title}</span>
        {hint && <small>{hint}</small>}
      </summary>
      <div className={cx("discBody")}>{children}</div>
    </details>
  );
}

/** A count chip: "0 toota", "3 dekhte rahein". */
export function CountChip({ n, label, tone }: { n: number; label: string; tone: ChipTone | "plain" }) {
  return (
    <span className={cx("cnt", tone)}>
      <b>{fmt(n)}</b>
      {label}
    </span>
  );
}

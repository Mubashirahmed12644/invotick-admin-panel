"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/api";
import { unavailableReason } from "../api";
import type { RangeChoice, StepCell, StepDiff, Unavailable } from "../types";
import { diffStatus, fmt, pct, sg, stepWord, unavailableText } from "../words";
import { Icon, cx } from "./shared";

/** What the 1.5.7 sections share: one read per section with the page's 503 rules, and the tables of an arm's road. */

export type Load<T> =
  | { rk: string; kind: "ok"; data: T }
  | { rk: string; kind: "unavailable"; reason: Unavailable }
  | { rk: string; kind: "error"; message: string };

/** One read per range; a "computing" answer is asked again every 15 s, three times. */
export function useSectionRead<T>(
  read: (r: RangeChoice) => Promise<T>,
  range: RangeChoice,
  onFail: (e: unknown) => boolean,
  failText: string,
): { current: Load<T> | null; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load<T> | null>(null);
  const rk = String(range);
  useEffect(() => {
    let cancelled = false;
    read(range)
      .then((data) => !cancelled && setLoad({ rk, kind: "ok", data }))
      .catch((e) => {
        if (cancelled || onFail(e)) return;
        const reason = unavailableReason(e);
        setLoad(
          reason
            ? { rk, kind: "unavailable", reason }
            : { rk, kind: "error", message: getErrorMessage(e, failText) },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [rk, range, attempt, onFail, read, failText]);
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
  return { current, retry: () => setAttempt((a) => a + 1) };
}

/** Skeleton, error with a retry, "computing / busy / too slow", and the truncated warning: never a partial number. */
export function LoadStates<T>({
  current,
  retry,
  truncated,
}: {
  current: Load<T> | null;
  retry: () => void;
  truncated: boolean;
}) {
  return (
    <>
      {!current && (
        <div className={cx("skel")} aria-hidden="true">
          <div className={cx("sk", "skLine")} style={{ width: "60%" }} />
          <div className={cx("sk", "skBlock")} />
        </div>
      )}
      {current?.kind === "error" && (
        <div className={cx("statebox")}>
          <p>{current.message}</p>
          <button type="button" className={cx("btn", "fill")} onClick={retry}>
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
      {truncated && (
        <div className={cx("strip", "warn")} role="alert">
          <Icon name="warn" />
          <span>
            Is waqt mein rows itni zyada hain ke server ne gin-na rok diya.
            Adhoore numbers nahi dikhaye ja rahe: chhota waqt chunein.
          </span>
        </div>
      )}
    </>
  );
}

/** One row per step, one column per arm: share, x / n, and the rate from the step before (inside the arm only). */
export function RoadTable({
  caption,
  arms,
  keys,
  words = stepWord,
}: {
  caption: string;
  arms: { name: string; cells: StepCell[] }[];
  keys: string[];
  words?: (k: string) => string;
}) {
  const shown = keys.filter((k) =>
    arms.some((a) => a.cells.some((c) => c.key === k)),
  );
  if (shown.length === 0) return null;
  return (
    <>
      <p className={cx("small", "mut")} style={{ margin: "8px 0 4px" }}>
        {caption}
      </p>
      <div className={cx("tblwrap")}>
        <table className={cx("tbl", "stack")}>
          <thead>
            <tr>
              <th>Qadam</th>
              {arms.map((a) => (
                <th key={a.name}>{a.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((k) => (
              <tr key={k} className={cx("k-plain")}>
                <th scope="row">{words(k)}</th>
                {arms.map((a) => {
                  const c = a.cells.find((x) => x.key === k);
                  return (
                    <td key={a.name} data-l={a.name}>
                      {c ? (
                        <span>
                          <span className={cx("v")}>{pct(c.share)}</span>
                          <span
                            className={cx("nn")}
                          >{`${fmt(c.x)} / ${fmt(c.n)}`}</span>
                          {c.fromPrev != null && (
                            <small
                              className={cx("mut")}
                              style={{ display: "block" }}
                            >{`pichhle se ${pct(c.fromPrev, 0)}`}</small>
                          )}
                        </span>
                      ) : (
                        <span className={cx("mut")}>is arm mein nahi</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** A against B per step: both shares with n, the difference in points and its 95 % interval, and the state (data kam below the floor). */
export function DiffTable({
  caption,
  rows,
  nameA,
  nameB,
  words = stepWord,
}: {
  caption: string;
  rows: StepDiff[];
  nameA: string;
  nameB: string;
  words?: (k: string) => string;
}) {
  return (
    <>
      <p className={cx("small", "mut")} style={{ margin: "8px 0 4px" }}>
        {caption}
      </p>
      <div className={cx("tblwrap")}>
        <table className={cx("tbl", "stack")}>
          <thead>
            <tr>
              <th>Qadam</th>
              <th>{nameA}</th>
              <th>{nameB}</th>
              <th>Farq (pt)</th>
              <th>95 % hadd</th>
              <th>Halat</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const st = diffStatus(r.status);
              return (
                <tr
                  key={r.key}
                  className={cx(
                    r.status === "worse"
                      ? "k-red"
                      : r.status === "thin" || r.status === "none"
                        ? "k-thin"
                        : "k-plain",
                  )}
                >
                  <th scope="row">{words(r.key)}</th>
                  <td data-l={nameA}>
                    <span>
                      <span className={cx("v")}>{pct(r.a?.share)}</span>
                      <span
                        className={cx("nn")}
                      >{`${fmt(r.a?.x)} / ${fmt(r.a?.n)}`}</span>
                    </span>
                  </td>
                  <td data-l={nameB}>
                    <span>
                      <span className={cx("v")}>{pct(r.b?.share)}</span>
                      <span
                        className={cx("nn")}
                      >{`${fmt(r.b?.x)} / ${fmt(r.b?.n)}`}</span>
                    </span>
                  </td>
                  <td data-l="Farq (pt)">
                    {r.diff == null ? "—" : `${sg(r.diff)} pt`}
                  </td>
                  <td data-l="95 % hadd">
                    {r.lo == null || r.hi == null
                      ? "—"
                      : `${sg(r.lo)} se ${sg(r.hi)} pt`}
                  </td>
                  <td data-l="Halat">
                    <span className={cx("st", st.cls)}>{st.word}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** "▲ +4.2 pt" for a tile, never a colour without the backend's own status. */
export function diffDelta(d: StepDiff | undefined): {
  delta?: string;
  tone: "good" | "bad" | "neu";
} {
  if (!d || d.diff == null) return { tone: "neu" };
  const arrow = Math.abs(d.diff) < 0.05 ? "" : d.diff > 0 ? "▲ " : "▼ ";
  return {
    delta: `${arrow}${sg(d.diff)} pt`,
    tone: d.status === "better" ? "good" : d.status === "worse" ? "bad" : "neu",
  };
}

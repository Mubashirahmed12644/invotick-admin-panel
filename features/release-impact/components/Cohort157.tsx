"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/api";
import { unavailableReason } from "../api";
import { loadStats } from "../loadStats";
import type { RangeChoice, StepCell, StepDiff, Unavailable } from "../types";
import { diffStatus, fmt, pct, sg, stepWord, unavailableText } from "../words";
import { Icon, cx } from "./shared";

/** What the 1.5.7 sections share: one read per section with the page's 503 rules, and the tables of an arm's road. */

export type Load<T> =
  | { rk: string; kind: "ok"; data: T; fromMemory?: boolean }
  | { rk: string; kind: "unavailable"; reason: Unavailable }
  | { rk: string; kind: "error"; message: string };

/** Asked again after 2, 3, 5, 8 and 10 s (28 s in all) while the server says computing or busy, or the request hangs. */
export const RETRY_DELAYS_MS = [2000, 3000, 5000, 8000, 10000];
/** A request with no answer after this long is treated as unanswered and asked again (the fetch has no timeout of its own). */
export const CLIENT_TIMEOUT_MS = 25000;

class ClientTimeout extends Error {
  name = "ClientTimeout";
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new ClientTimeout(`no answer in ${ms / 1000} s`)), ms);
    p.then(
      (v) => {
        window.clearTimeout(t);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(t);
        reject(e);
      },
    );
  });
}

/**
 * The kept answers belong to the build that wrote them. 2026-12-07: a deploy added fields to the main report, the new page
 * drew the answer an older build had kept, and the whole page died ("reading 'to'"). So the build id is part of the key and
 * no build ever reads another's answer.
 */
const MEMORY_ROOT = "ri-last:";
const MEMORY_PREFIX = `${MEMORY_ROOT}${process.env.NEXT_PUBLIC_BUILD_ID ?? "dev"}:`;

/** Drops kept answers: every one, or (with `keep`) only those other builds wrote. */
export function forgetMemory(keep?: string) {
  try {
    const dead = Object.keys(window.localStorage).filter((k) => k.startsWith(MEMORY_ROOT) && !(keep && k.startsWith(keep)));
    dead.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // storage blocked: nothing was kept either
  }
}

function readMemory<T>(key: string): T | null {
  try {
    forgetMemory(MEMORY_PREFIX);
    const raw = window.localStorage.getItem(MEMORY_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeMemory(key: string, data: unknown) {
  try {
    const raw = JSON.stringify(data);
    if (raw.length < 1_500_000) window.localStorage.setItem(MEMORY_PREFIX + key, raw);
  } catch {
    // storage full or blocked: the page works without it
  }
}

/**
 * One read per section (owner, 2026-12-05: the page must open in seconds, never minutes):
 * - the last answer this browser saw for this section and range is shown AT ONCE, with an "updating" note, while the server is asked;
 * - "computing", "busy" or no answer in [CLIENT_TIMEOUT_MS] is asked again after [RETRY_DELAYS_MS] (28 s in all), then the
 *   section stops spinning and offers "Dobara dekhein" (until 2026-12-05 the page stopped after three 15 s retries and kept
 *   its spinner for ever, which is the "20 minutes and still Hisaab ho raha hai" the owner saw);
 * - every request is written to the page's Load statistics.
 */
export function useSectionRead<T>(
  read: (r: RangeChoice) => Promise<T>,
  range: RangeChoice,
  onFail: (e: unknown) => boolean,
  failText: string,
  name: string = failText,
  /** Extra identity of the read beyond the range (the main report's chosen release, decision 0261). */
  variant: string = "",
): { current: Load<T> | null; retry: () => void; updating: boolean; gaveUp: boolean } {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load<T> | null>(null);
  /** `${rk}:${attempt}` of the last request that has answered (an answer or an error); pending while it differs. */
  const [answered, setAnswered] = useState<string | null>(null);
  const [lastReason, setLastReason] = useState<Unavailable | null>(null);
  const rk = variant ? `${String(range)}|${variant}` : String(range);
  const memKey = `${name}:${rk}`;
  // A new range starts from that range's last answer in this browser, if any (after the first paint: never a hydration mismatch).
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const m = readMemory<T>(memKey);
      if (m == null) return;
      setLoad((cur) => (cur?.rk === rk && cur.kind === "ok" ? cur : { rk, kind: "ok", data: m, fromMemory: true }));
      loadStats.shownFromMemory(name, (m as { computedAt?: string }).computedAt ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [memKey, rk, name]);
  const tag = `${rk}:${attempt}`;
  useEffect(() => {
    let cancelled = false;
    loadStats
      .track(name, () => withTimeout(read(range), CLIENT_TIMEOUT_MS))
      .then((data) => {
        if (cancelled) return;
        setLoad({ rk, kind: "ok", data });
        setAnswered(tag);
        writeMemory(memKey, data);
      })
      .catch((e) => {
        if (cancelled || onFail(e)) return;
        setAnswered(tag);
        const reason: Unavailable | null = e instanceof ClientTimeout ? "computing" : unavailableReason(e);
        // A shown answer (from memory, or an earlier one) stays on screen; only the note says it is being updated.
        setLoad((cur) =>
          cur?.rk === rk && cur.kind === "ok"
            ? cur
            : reason
              ? { rk, kind: "unavailable", reason }
              : { rk, kind: "error", message: getErrorMessage(e, failText) },
        );
        setLastReason(reason);
      });
    return () => {
      cancelled = true;
    };
  }, [rk, range, tag, onFail, read, failText, name, memKey]);
  const pending = answered !== tag;
  const shown = load?.rk === rk ? load : null;
  const waitingOnServer = !pending && (lastReason === "computing" || lastReason === "busy");
  const gaveUp = waitingOnServer && attempt >= RETRY_DELAYS_MS.length;
  // After the last retry nothing spins any more: the section says so and offers "Dobara dekhein".
  const current: Load<T> | null =
    gaveUp && shown?.kind === "unavailable"
      ? { rk, kind: "error", message: `${failText} Server ne ${Math.round(RETRY_DELAYS_MS.reduce((a, b) => a + b, 0) / 1000)} s mein jawab nahi diya; "Dobara koshish" dabayein.` }
      : shown;
  useEffect(() => {
    if (!waitingOnServer || attempt >= RETRY_DELAYS_MS.length) return;
    const t = window.setTimeout(() => {
      setLastReason(null);
      setAttempt((a) => a + 1);
    }, RETRY_DELAYS_MS[attempt]);
    return () => window.clearTimeout(t);
  }, [waitingOnServer, attempt]);
  const updating = current?.kind === "ok" && (pending || current.fromMemory === true || (waitingOnServer && !gaveUp));
  return {
    current,
    retry: () => {
      setLastReason(null);
      setAttempt((a) => (a >= RETRY_DELAYS_MS.length ? 0 : a + 1));
    },
    updating,
    gaveUp,
  };
}

/** The small note on a section whose shown answer is being refreshed. */
export function UpdatingNote({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <div className={cx("small", "mut")} role="status" style={{ margin: "0 0 6px" }}>
      <span className={cx("spin")} aria-hidden="true" /> pichhla hisaab dikh raha hai; naya aa raha hai
    </div>
  );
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
      <UpdatingNote on={current?.kind === "ok" && current.fromMemory === true} />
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

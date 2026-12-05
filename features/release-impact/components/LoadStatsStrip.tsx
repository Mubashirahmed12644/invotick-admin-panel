"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SLOW_MS, ageText, clock, loadStats, statLines } from "../loadStats";
import { cx } from "./shared";

/**
 * "Load statistics" at the top of Release Impact (owner, 2026-12-05): when the page opened, then one line per request (main
 * report, each section, the Health strip) with its start, answer, seconds, status, retries and the data's own age, and
 * "page tayyar X s baad". Updates live; red past 5 s; a Copy button copies the lines as text. Never throws into the page.
 */
export default function LoadStatsStrip() {
  useSyncExternalStore(loadStats.subscribe, loadStats.version, () => 0);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  let rows: ReturnType<typeof loadStats.rows> = [];
  let readyMs: number | null = null;
  let freshMs: number | null = null;
  let lines: string[] = [];
  try {
    rows = loadStats.rows();
    ({ lines, readyMs, freshMs } = statLines(now));
  } catch {
    lines = ["Load statistics: parhne mein ghalti"];
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied("copy ho gaya");
    } catch {
      setCopied("copy nahi hua: text select kar ke copy karein");
    }
    window.setTimeout(() => setCopied(null), 3000);
  };
  return (
    <div className={cx("card", "loadstats")} role="status" aria-label="Load statistics" style={{ padding: "8px 12px", marginBottom: 10, fontSize: 12, lineHeight: 1.45 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <b>
          {`Load statistics · page khula ${clock(loadStats.openedAt())} · `}
          <span style={{ color: readyMs != null && readyMs > SLOW_MS ? "var(--bad, #c0392b)" : undefined }}>
            {readyMs == null ? `abhi tayyar nahi (${(Math.max(0, now - loadStats.openedAt()) / 1000).toFixed(0)} s)` : `page dikhne laga ${(readyMs / 1000).toFixed(1)} s baad`}
          </span>
          <span style={{ color: freshMs != null && freshMs > SLOW_MS ? "var(--bad, #c0392b)" : undefined }}>
            {freshMs == null ? " · taaza jawab aa rahe hain" : ` · sab taaza ${(freshMs / 1000).toFixed(1)} s baad`}
          </span>
        </b>
        <span>
          {copied && <span style={{ marginRight: 8 }}>{copied}</span>}
          <button type="button" className={cx("btn")} onClick={copy}>
            Copy
          </button>
        </span>
      </div>
      <div style={{ display: "grid", gap: 1, marginTop: 4, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", overflowWrap: "anywhere" }}>
        {rows.map((r) => {
          const ms = r.ms ?? Math.max(0, now - r.startedAt);
          const slow = ms > SLOW_MS;
          return (
            <div key={r.name} style={{ color: slow ? "var(--bad, #c0392b)" : undefined }}>
              {`${slow ? "● " : ""}${r.name}: ${clock(r.startedAt)} → ${clock(r.answeredAt)} · ${r.ms == null ? `${(ms / 1000).toFixed(1)} s se intezar` : `${(r.ms / 1000).toFixed(1)} s`} · ${r.status} · dobara ${r.retries} · data ${ageText(r.computedAt, now)}`}
            </div>
          );
        })}
      </div>
    </div>
  );
}

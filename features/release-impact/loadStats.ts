/**
 * Load statistics for the Release Impact page (owner, 2026-12-05): when the page was opened, and for every request (main report,
 * each section, the Health strip) when it started, when it answered, how long it took, the HTTP status or the server's own word
 * (computing / busy / too slow), how many times it was asked again, and the data's own computedAt. Client timestamps only: it
 * costs the server nothing. Nothing here may throw into the page.
 */

export type StatRow = {
  name: string;
  startedAt: number;
  answeredAt: number | null;
  ms: number | null;
  /** "…" while waiting; "200", "200 purana" (a stale answer), "computing", "busy", "too slow", "error", "timeout", "HTTP 500". */
  status: string;
  retries: number;
  computedAt: string | null;
  /** True once this request has had a usable answer (200, fresh or stale, or one shown from this browser's memory). */
  done: boolean;
  /** When something was first on screen for it (its first 200, or its last answer from this browser's memory). */
  shownAt: number | null;
};

type Listener = () => void;

let openedAt = Date.now();
let rows: StatRow[] = [];
const listeners = new Set<Listener>();
let version = 0;

function notify() {
  version++;
  listeners.forEach((l) => {
    try {
      l();
    } catch {
      // a listener's fault never reaches the page
    }
  });
}

export const loadStats = {
  /** The page was opened (or the range changed): a new run of measurements. */
  start() {
    openedAt = Date.now();
    rows = [];
    notify();
  },
  openedAt: () => openedAt,
  rows: () => rows,
  version: () => version,
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },

  /** Wraps one request: records its start, its answer and its time. Returns the request's own promise unchanged. */
  track<T>(name: string, run: () => Promise<T>): Promise<T> {
    const prev = rows.find((r) => r.name === name);
    const row: StatRow = {
      name,
      startedAt: Date.now(),
      answeredAt: null,
      ms: null,
      status: "…",
      retries: prev ? prev.retries + 1 : 0,
      computedAt: prev?.computedAt ?? null,
      done: prev?.done ?? false,
      shownAt: prev?.shownAt ?? null,
    };
    rows = [...rows.filter((r) => r.name !== name), row];
    notify();
    const finish = (status: string, computedAt: string | null, ok: boolean) => {
      try {
        const now = Date.now();
        rows = rows.map((r) =>
          r === row
            ? { ...r, answeredAt: now, ms: now - r.startedAt, status, computedAt: computedAt ?? r.computedAt, done: r.done || ok, shownAt: r.shownAt ?? (ok ? now : null) }
            : r,
        );
        notify();
      } catch {
        // never into the page
      }
    };
    let p: Promise<T>;
    try {
      p = run();
    } catch (e) {
      finish(describeError(e), null, false);
      return Promise.reject(e);
    }
    return p.then(
      (data) => {
        const d = data as { computedAt?: unknown; stale?: unknown } | null;
        finish(d && d.stale === true ? "200 purana" : "200", typeof d?.computedAt === "string" ? d.computedAt : null, true);
        return data;
      },
      (e) => {
        finish(describeError(e), null, false);
        throw e;
      },
    );
  },

  /** A section showed its last answer from this browser's memory before the server answered. */
  shownFromMemory(name: string, computedAt: string | null) {
    try {
      const now = Date.now();
      rows = rows.map((r) => (r.name === name ? { ...r, done: true, computedAt: r.computedAt ?? computedAt, shownAt: r.shownAt ?? now } : r));
      notify();
    } catch {
      // never into the page
    }
  },
};

function describeError(e: unknown): string {
  try {
    const x = e as { status?: number; data?: { reason?: string }; message?: string; name?: string };
    if (x?.name === "ClientTimeout") return "timeout";
    if (x?.status === 503) {
      const r = x.data?.reason;
      return r === "too_slow" ? "too slow" : r ?? "HTTP 503";
    }
    if (typeof x?.status === "number") return `HTTP ${x.status}`;
    return "error";
  } catch {
    return "error";
  }
}

/** "3 min purana" / "40 s purana" from an ISO instant; "—" when unknown. */
export function ageText(iso: string | null, now: number = Date.now()): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 90) return `${s} s purana`;
  const m = Math.round(s / 60);
  return m < 90 ? `${m} min purana` : `${Math.round(m / 60)} ghante purana`;
}

const two = (n: number) => String(n).padStart(2, "0");
/** Local wall time with seconds: 14:03:27. */
export function clock(ms: number | null): string {
  if (ms == null) return "—";
  const d = new Date(ms);
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

export const SLOW_MS = 5000;

/** The lines the Copy button copies (and the strip prints). */
export function statLines(now: number = Date.now()): { lines: string[]; readyMs: number | null; freshMs: number | null } {
  const rs = rows;
  // "dikhne laga": every request has something on screen (an answer, or the last one from this browser's memory).
  const ready = rs.length > 0 && rs.every((r) => r.shownAt != null) ? Math.max(...rs.map((r) => r.shownAt ?? 0)) - openedAt : null;
  // "sab taaza": every request has had the server's own 200.
  const fresh = rs.length > 0 && rs.every((r) => r.answeredAt != null && r.status.startsWith("200")) ? Math.max(...rs.map((r) => r.answeredAt ?? 0)) - openedAt : null;
  const lines = [
    `Page khula: ${clock(openedAt)}`,
    ...rs.map((r) => {
      const took = r.ms == null ? `${(Math.max(0, now - r.startedAt) / 1000).toFixed(1)} s se intezar` : `${(r.ms / 1000).toFixed(1)} s`;
      const slow = (r.ms ?? Math.max(0, now - r.startedAt)) > SLOW_MS ? " [5 s se zyada]" : "";
      return `${r.name}: shuru ${clock(r.startedAt)}, jawab ${clock(r.answeredAt)}, ${took}, ${r.status}, dobara ${r.retries}, data ${ageText(r.computedAt, now)}${slow}`;
    }),
    ready == null ? "Page abhi tayyar nahi" : `Page dikhne laga: ${(Math.max(0, ready) / 1000).toFixed(1)} s baad`,
    fresh == null ? "Server ke taaza jawab: abhi aa rahe hain" : `Sab taaza: ${(Math.max(0, fresh) / 1000).toFixed(1)} s baad`,
  ];
  return { lines, readyMs: ready == null ? null : Math.max(0, ready), freshMs: fresh == null ? null : Math.max(0, fresh) };
}

import type { WindowChoice } from "./types";

/** Pure (no imports at run time), so `tools/ab-tests-words-check.mjs` runs it under plain Node. */
/** The query for a window: full ISO instants only (a bare date is refused by the backend, AGENTS-EVENTS 3.13). */
export function rangeQuery(platform: string, w: WindowChoice, now: Date = new Date(), versions: readonly number[] = []): string {
  const q = new URLSearchParams({ platform });
  if (w !== "since") q.set("from", new Date(now.getTime() - w * 24 * 3600 * 1000).toISOString());
  // No builds named is every build: the parameter is left out, so the request is exactly the one made before the chooser existed.
  if (versions.length) q.set("versions", [...versions].join(","));
  return `?${q.toString()}`;
}

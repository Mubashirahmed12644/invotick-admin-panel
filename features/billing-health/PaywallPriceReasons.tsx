"use client";

import { useCallback, useEffect, useState } from "react";
import EmptyState from "@/components/EmptyState";
import ErrorState from "@/components/ErrorState";
import LoadingState from "@/components/LoadingState";
import { api, getErrorMessage } from "@/lib/api";
import type { PaywallPriceReasons } from "@/lib/types";
import { countryReasons, countryShare, fmtInt, headline, ofLine, reasonWords, unknownLine } from "./priceReasonWords";

const RANGES = [7, 30, 90] as const;

function day(offsetFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - offsetFromToday);
  return d.toISOString().slice(0, 10);
}

/**
 * Why the paywall showed no price (decision 0270): one bounded read, a drill-down of Billing Health. Reasons come from the
 * app itself (`price_reason` on the paywall's screen_view); country is where the phone said it was. Both tables carry the
 * number and its denominator. Read-only.
 */
export default function PaywallPriceReasonsCard({ onUnauthorized }: { onUnauthorized: (err: unknown) => boolean }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [data, setData] = useState<PaywallPriceReasons | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api.getPaywallPriceReasons(day(days - 1), day(0)));
    } catch (err) {
      if (onUnauthorized(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [days, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const unknown = data ? unknownLine(data) : null;

  return (
    <section data-testid="paywall-price-reasons" style={{ marginTop: 32 }}>
      <h3 style={{ marginBottom: 8 }}>Why the paywall showed no price</h3>
      <p style={{ opacity: 0.7, marginBottom: 12, fontSize: 14 }}>
        A paywall view has no price when a plan had none as the paywall opened. The reason is the app&apos;s own, sent with the
        view; the country is the phone&apos;s. Release builds, Android and iPhone, our own phones left out.
      </p>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 48 }}>
          Range
          <select value={days} onChange={(e) => setDays(Number(e.target.value) as (typeof RANGES)[number])} disabled={loading}>
            {RANGES.map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && <LoadingState />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && data && (
        <>
          <p data-testid="price-headline" style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>
            {headline(data)}
          </p>
          {unknown && <p style={{ opacity: 0.75, fontSize: 14, marginBottom: 12 }}>{unknown}</p>}
          {data.truncated && <p style={{ fontSize: 14, marginBottom: 12 }}>The range had more groups than the page reads; the lists are cut.</p>}

          {data.byReason.length === 0 ? (
            <EmptyState message="No paywall view with an unpriced plan in this range." />
          ) : (
            <>
              <div style={{ overflowX: "auto", marginBottom: 20 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Reason</th>
                      <th>No-price views</th>
                      <th>Phones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byReason.map((row) => (
                      <tr key={row.reason}>
                        <td>{reasonWords(row.reason)}</td>
                        <td>{ofLine(row.views, data.views.noPrice, row.sharePercent)}</td>
                        <td>{fmtInt(row.phones)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Country</th>
                      <th>No-price views of all its paywall views</th>
                      <th>Reasons</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byCountry.map((c) => (
                      <tr key={c.country}>
                        <td>{c.country}</td>
                        <td>{countryShare(c, data.minViews)}</td>
                        <td>{countryReasons(c.byReason)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p style={{ opacity: 0.6, fontSize: 12, marginTop: 12 }}>{data.note}</p>
        </>
      )}
    </section>
  );
}

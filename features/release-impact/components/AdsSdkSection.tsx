"use client";

import { releaseImpactApi } from "../api";
import type { AdsHour, AdsSdkResponse, RangeChoice } from "../types";
import {
  ADS_RULE_WORDS,
  FORMAT_WORDS,
  LEFT_OUT_157,
  SDK_WORDS,
  adsRuleState,
  adsVerdictChip,
  day,
  dayTime,
  fmt,
  pct,
  secs,
  usd,
} from "../words";
import { LoadStates, useSectionRead } from "./Cohort157";
import { Icon, cx } from "./shared";
import {
  ArmKey,
  Fold,
  SectionTop,
  Tile,
  TileGrid,
  VerdictChip,
} from "./Visual";

/**
 * "Ads SDK: legacy vs Next-Gen" (decision 0248 sections 8b and 9; registry 164). The arm is the build: 1.5.6 (120) (legacy, no
 * `sdk`) against rows stamped `sdk = nextgen`, in the same hours. Per format the pipeline, fill, show rate, the request time
 * p50 / p90 (computed in SQL), money per active phone-day, and the six halt rules hour by hour; HALT names Play Console and the
 * `preloadEnabled` switch.
 */
export default function AdsSdkSection({
  range,
  onFail,
}: {
  range: RangeChoice;
  onFail: (e: unknown) => boolean;
}) {
  const { current, retry } = useSectionRead<AdsSdkResponse>(
    releaseImpactApi.adsSdk,
    range,
    onFail,
    "Ads SDK ka hisaab load nahi hua.", "ads-sdk",
  );
  const data = current?.kind === "ok" ? current.data : null;
  const running =
    data && data.state === "running" && !data.truncated ? data : null;
  const chip = data
    ? adsVerdictChip(data.state, data.verdict, data.verdictWhy)
    : null;
  const f = (format: string, arm: string) =>
    running?.formats.find((x) => x.format === format && x.arm === arm);
  const m = (arm: string) => running?.money.find((x) => x.arm === arm);
  const broken = running?.rules.filter((r) => r.state === "breach") ?? [];

  const fillTile = (
    format: "app_open" | "interstitial" | "banner",
    hero = false,
  ) => {
    const a = f(format, "nextgen");
    const b = f(format, "legacy");
    const av = format === "banner" ? a?.fillLoadedOrFailed : a?.fill;
    const bv = format === "banner" ? b?.fillLoadedOrFailed : b?.fill;
    const rule = running?.rules.find((r) => r.id === `fill_${format}`);
    return (
      <Tile
        key={format}
        hero={hero}
        label={`${FORMAT_WORDS[format]} fill`}
        title={`${format === "banner" ? "loaded / (loaded + failed): SDK banner khud refresh karta hai" : "loaded (hamari request ka) / hamari requests; SDK ki apni requests alag"}. Bara number poore waqt ka; halat 6 ghante ki khirki se (toota ho to toota hua waqt, warna aakhri khirki).`}
        a={pct(av)}
        b={pct(bv)}
        aNum={av ?? null}
        bNum={bv ?? null}
        delta={`${adsRuleState(rule?.state ?? "thin").word}${rule?.value != null && rule.state !== "thin" ? ` · 6 ghante: ${rule.value.toFixed(1)} %` : ""}`}
        tone={
          rule?.state === "breach"
            ? "bad"
            : rule?.state === "ok"
              ? "good"
              : "neu"
        }
        n={`n ${fmt(format === "banner" ? (a?.loaded ?? 0) + (a?.failed ?? 0) : a?.requestsOwn)} · ${fmt(format === "banner" ? (b?.loaded ?? 0) + (b?.failed ?? 0) : b?.requestsOwn)}`}
        target={ADS_RULE_WORDS[`fill_${format}`]?.limit}
      />
    );
  };

  return (
    <section
      className={cx("card", "sec", broken.length > 0 && "broken")}
      aria-labelledby="ri-ads"
    >
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-ads"
          title="Ads SDK: purana (legacy) aur Next-Gen"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.7</b> (build {data?.firstNextGenCode ?? 121}+) vs build{" "}
                {data?.baselineCode ?? 120}
              </span>
              {data && (
                <span>{`${day(data.range.from)} – ${day(data.range.to)}`}</span>
              )}
            </>
          }
          kind={{
            label: "Version ka muqabla",
            tone: "stage",
            hint: "Ek build mein ek hi SDK: arm build hai (sdk=nextgen vs 1.5.6 (120)), wahi ghante",
          }}
          chips={
            chip ? (
              <VerdictChip chip={chip} />
            ) : (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            )
          }
        />
        {broken.map((r) => (
          <div key={r.id} className={cx("strip", "bad")}>
            <Icon name="x" />
            <span>
              <b
                className={cx("t")}
              >{`Halt rule toota: ${ADS_RULE_WORDS[r.id]?.name ?? r.id}.`}</b>
              {`${r.value == null ? "" : `Next-Gen ${r.value}`}${r.baseline == null ? "" : ` · 1.5.6 (120) ${r.baseline}`}${r.detail ? ` · ${r.detail}` : ""}${r.at ? ` · ${dayTime(r.at)} tak ke 6 ghante` : ""}. `}
              Play Console mein rollout <b>HALT</b> karein. Agar wajah preloader
              hai (sirf App Open ya interstitial ka fill/requests): us format ki
              Remote Config JSON mein{" "}
              <code>&quot;preloadEnabled&quot;: false</code> (aap ki haan ke
              baad). Warna fix build (0248 §8c).
            </span>
          </div>
        ))}
        {running && running.integrity.unstampedRows > 0 && (
          <div className={cx("strip", "warn")}>
            <Icon name="warn" />
            <span>{`Naye build (${running.firstNextGenCode}+) ki ${fmt(running.integrity.unstampedRows)} ad rows par sdk ka nishan nahi: halt rule 1.`}</span>
          </div>
        )}
      </div>
      <div className={cx("secBody")}>
        <LoadStates
          current={current}
          retry={retry}
          truncated={Boolean(data?.truncated)}
        />
        {data && data.state === "not_started" && !data.truncated && (
          <div className={cx("statebox")}>
            <span className={cx("st", "thin")}>
              <Icon name="clock" />
              abhi data nahi
            </span>
            <h3>Next-Gen (sdk=nextgen) ki koi ad row is waqt mein nahi aayi</h3>
            <p>
              1.5.7 abhi kisi phone par nahi, ya naya build nishan nahi bhej
              raha (Health Centre: <code>ad-sdk-stamp</code>). Zero ko
              &quot;theek&quot; nahi likha jata.
            </p>
          </div>
        )}
        {running && (
          <>
            <ArmKey
              a={`${SDK_WORDS.nextgen} · ${fmt(m("nextgen")?.phoneDays)} phone-din`}
              b={`${SDK_WORDS.legacy} · ${fmt(m("legacy")?.phoneDays)} phone-din`}
            />
            <TileGrid>
              {fillTile("app_open", true)}
              {fillTile("interstitial")}
              {fillTile("banner")}
              <Tile
                label="Impressions fi phone-din"
                a={m("nextgen")?.impressionsPerPhoneDay?.toFixed(2) ?? "—"}
                b={m("legacy")?.impressionsPerPhoneDay?.toFixed(2) ?? "—"}
                aNum={m("nextgen")?.impressionsPerPhoneDay ?? null}
                bNum={m("legacy")?.impressionsPerPhoneDay ?? null}
                n={`n ${fmt(m("nextgen")?.phoneDays)} · ${fmt(m("legacy")?.phoneDays)} phone-din`}
                target="Hadd: 1.5.6 (120) ke 80 % se kam nahi"
              />
              <Tile
                label="Ad kamai fi 1,000 phone-din"
                a={usd(m("nextgen")?.usdPer1000PhoneDays)}
                b={usd(m("legacy")?.usdPer1000PhoneDays)}
                aNum={m("nextgen")?.usdPer1000PhoneDays ?? null}
                bNum={m("legacy")?.usdPer1000PhoneDays ?? null}
                n={`n ${fmt(m("nextgen")?.phoneDays)} · ${fmt(m("legacy")?.phoneDays)} phone-din`}
                target="Hadd: 1.5.6 (120) ke 85 % se kam nahi (12 ghante)"
              />
              <Tile
                label="App Open load waqt (median)"
                a={secs(f("app_open", "nextgen")?.sinceP50)}
                b={secs(f("app_open", "legacy")?.sinceP50)}
                aNum={f("app_open", "nextgen")?.sinceP50 ?? null}
                bNum={f("app_open", "legacy")?.sinceP50 ?? null}
                n={`n ${fmt(f("app_open", "nextgen")?.sinceN)} · ${fmt(f("app_open", "legacy")?.sinceN)}`}
                target={`p90: ${secs(f("app_open", "nextgen")?.sinceP90)} · ${secs(f("app_open", "legacy")?.sinceP90)}`}
              />
            </TileGrid>
            <HourChart hours={running.hours} />
          </>
        )}
        <Fold hint="chhe halt rule, har format ki qatar, wajah, ghante, switch">
          {running && (
            <>
              <>
                <p
                  className={cx("small", "mut")}
                  style={{ margin: "8px 0 4px" }}
                >
                  Halt rule (0248 §8b): har 6 ghante ki khirki jismein Next-Gen
                  ki 300+ ad requests hon (rule 4: 12 ghante, 600+)
                </p>
                <div className={cx("tblwrap")}>
                  <table className={cx("tbl", "stack")}>
                    <thead>
                      <tr>
                        <th>Rule</th>
                        <th>Next-Gen</th>
                        <th>1.5.6 (120)</th>
                        <th>Hadd</th>
                        <th>Khirkiyan</th>
                        <th>Halat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {running.rules.map((r) => {
                        const st = adsRuleState(r.state);
                        return (
                          <tr
                            key={r.id}
                            className={cx(
                              r.state === "breach"
                                ? "k-red"
                                : r.state === "ok"
                                  ? "k-plain"
                                  : "k-thin",
                            )}
                          >
                            <th scope="row">
                              {ADS_RULE_WORDS[r.id]?.name ?? r.id}
                              <small>{ADS_RULE_WORDS[r.id]?.limit}</small>
                            </th>
                            <td data-l="Next-Gen">
                              {r.value == null ? "—" : fmt2(r.value)}
                            </td>
                            <td data-l="1.5.6 (120)">
                              {r.baseline == null ? "—" : fmt2(r.baseline)}
                            </td>
                            <td data-l="Hadd">
                              {r.limit == null ? "—" : fmt2(r.limit)}
                            </td>
                            <td data-l="Khirkiyan">{fmt(r.windows)}</td>
                            <td data-l="Halat">
                              <span className={cx("st", st.cls)}>
                                {st.word}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
              <>
                <p
                  className={cx("small", "mut")}
                  style={{ margin: "8px 0 4px" }}
                >
                  Har format: requests (hamari · SDK ki) → loaded → dikhaya →
                  kamai row. Load waqt p50 / p90 SQL mein gine gaye (top-200 se
                  nahi).
                </p>
                <div className={cx("tblwrap")}>
                  <table className={cx("tbl", "stack")}>
                    <thead>
                      <tr>
                        <th>Format · SDK</th>
                        <th>Requests</th>
                        <th>Loaded · failed</th>
                        <th>Fill</th>
                        <th>Dikhaya (show rate)</th>
                        <th>Click · kamai row · $</th>
                        <th>Load waqt p50 / p90</th>
                      </tr>
                    </thead>
                    <tbody>
                      {running.formats.map((x) => (
                        <tr
                          key={`${x.format}-${x.arm}`}
                          className={cx("k-plain")}
                        >
                          <th scope="row">{`${FORMAT_WORDS[x.format]} · ${SDK_WORDS[x.arm]}`}</th>
                          <td data-l="Requests">{`${fmt(x.requests)} (${fmt(x.requestsOwn)} · ${fmt(x.requestsBySdk)})`}</td>
                          <td data-l="Loaded · failed">{`${fmt(x.loaded)} · ${fmt(x.failed)}`}</td>
                          <td data-l="Fill">{`${pct(x.format === "banner" ? x.fillLoadedOrFailed : x.fill)} (l/(l+f) ${pct(x.fillLoadedOrFailed)})`}</td>
                          <td data-l="Dikhaya">{`${fmt(x.shown)} (${pct(x.showRate)})`}</td>
                          <td data-l="Click · kamai">{`${fmt(x.clicks)} · ${fmt(x.paidRows)} · ${usd(x.usd)}`}</td>
                          <td data-l="Load waqt">{`${secs(x.sinceP50)} / ${secs(x.sinceP90)} (n ${fmt(x.sinceN)})${x.sdkWaitN > 0 ? ` · SDK intezar ${secs(x.sdkWaitP50)} / ${secs(x.sdkWaitP90)}` : ""}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
              <p className={cx("small")}>
                <b>Fail ki wajah:</b>{" "}
                {running.formats
                  .filter((x) => x.failed > 0)
                  .map(
                    (x) =>
                      `${FORMAT_WORDS[x.format]} ${x.arm === "nextgen" ? "Next-Gen" : "120"}: ${Object.entries(
                        x.reasons,
                      )
                        .map(([k, v]) => `${k} ${fmt(v)}`)
                        .join(
                          ", ",
                        )}${x.jsEngine > 0 ? ` (JavascriptEngine ${fmt(x.jsEngine)})` : ""}`,
                  )
                  .join(" · ") || "—"}
              </p>
              <p className={cx("small")}>
                <b>App Open faisle (path · outcome):</b>{" "}
                {["nextgen", "legacy"]
                  .map(
                    (arm) =>
                      `${arm === "nextgen" ? "Next-Gen" : "120"}: ${
                        running.decisions
                          .filter((d) => d.arm === arm)
                          .slice(0, 10)
                          .map((d) => `${d.path}·${d.outcome} ${fmt(d.rows)}`)
                          .join(", ") || "—"
                      }`,
                  )
                  .join(" | ")}
                {` · splash load_timeout: Next-Gen ${pct(running.splashTimeout.nextgen)}, 120 ${pct(running.splashTimeout.legacy)}`}
              </p>
              <p className={cx("small", "mut")}>
                {`Apna crash/ANR signal (prev_exit, Play ka rate nahi): Next-Gen ${fmt(m("nextgen")?.badExitPhoneDays)} / ${fmt(m("nextgen")?.phoneDays)} phone-din, 120 ${fmt(
                  m("legacy")?.badExitPhoneDays,
                )} / ${fmt(m("legacy")?.phoneDays)}. Research ki buniyad (120, 1-3 Dec): App Open fill ${running.researchBaseline.app_open_fill} %, interstitial ${
                  running.researchBaseline.interstitial_fill
                } %, banner ${running.researchBaseline.banner_fill} %, splash timeout ${running.researchBaseline.splash_timeout} %.`}
              </p>
              <HourTable hours={running.hours} />
            </>
          )}
          <div className={cx("foot")}>
            <b>Switch:</b> Play Console mein rollout <b>HALT</b> (sirf aage
            taqseem rukti hai; update kar chuke phone wapas nahi jate), aur
            format ki Remote Config JSON (<code>ads_app_open_config</code> /
            interstitial config) mein <code>preloadEnabled</code> = false. Dono
            SDK ek build mein nahi: asal ilaaj naya build.
            <ul>
              {(data?.leftOut ?? []).map((k) => (
                <li key={k}>{LEFT_OUT_157[k] ?? k}</li>
              ))}
              <li>
                Ads band ya kam karne ka mashwara ye panel kabhi nahi deta.
              </li>
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

const fmt2 = (v: number) => (Math.abs(v) >= 100 ? fmt(v) : v.toFixed(2));

/** App Open fill per hour, both SDKs, with the 54 % halt line. One idea: is Next-Gen's fill holding above the line, hour by hour. */
function HourChart({ hours }: { hours: AdsHour[] }) {
  const pts = hours.filter(
    (h) => h.appOpenFillNextGen != null || h.appOpenFillLegacy != null,
  );
  if (pts.length < 2) return null;
  const W = 640;
  const H = 150;
  const x = (i: number) => 30 + (i * (W - 40)) / (pts.length - 1);
  const y = (v: number) => 10 + ((100 - v) * (H - 30)) / 100;
  const line = (k: "appOpenFillNextGen" | "appOpenFillLegacy") =>
    pts
      .map((h, i) => (h[k] == null ? null : `${x(i)},${y(h[k] as number)}`))
      .filter(Boolean)
      .join(" ");
  return (
    <figure className={cx("cc")}>
      <header>
        <h4>App Open fill har ghante (hamari requests)</h4>
      </header>
      <div className={cx("idea")}>
        Neela Next-Gen, narangi 1.5.6 (120); lakeer 54 % halt ki hadd. Ek ghante
        ki ginti kam ho to jhatke aate hain: faisla 6 ghante ki khirki par.
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto" }}
        role="img"
        aria-label="App Open fill har ghante"
      >
        <line
          x1={30}
          x2={W - 10}
          y1={y(54)}
          y2={y(54)}
          stroke="var(--bad, #c0392b)"
          strokeDasharray="4 3"
        />
        <text
          x={W - 12}
          y={y(54) - 4}
          textAnchor="end"
          fontSize="10"
          fill="currentColor"
        >
          54 %
        </text>
        <polyline
          points={line("appOpenFillLegacy")}
          fill="none"
          stroke="var(--arm-b)"
          strokeWidth={2}
        />
        <polyline
          points={line("appOpenFillNextGen")}
          fill="none"
          stroke="var(--arm-a)"
          strokeWidth={2}
        />
        <text x={30} y={H - 4} fontSize="10" fill="currentColor">
          {dayTime(pts[0].at)}
        </text>
        <text
          x={W - 10}
          y={H - 4}
          fontSize="10"
          textAnchor="end"
          fill="currentColor"
        >
          {dayTime(pts[pts.length - 1].at)}
        </text>
      </svg>
    </figure>
  );
}

function HourTable({ hours }: { hours: AdsHour[] }) {
  if (hours.length === 0) return null;
  return (
    <>
      <p className={cx("small", "mut")} style={{ margin: "8px 0 4px" }}>
        Pehle 72 ghante, har ghanta (Next-Gen · 1.5.6 (120))
      </p>
      <div className={cx("tblwrap")}>
        <table className={cx("tbl", "stack")}>
          <thead>
            <tr>
              <th>Ghanta (UTC)</th>
              <th>Requests</th>
              <th>App Open fill</th>
              <th>Impressions</th>
              <th>Kamai $</th>
              <th>Phones</th>
            </tr>
          </thead>
          <tbody>
            {hours.map((h) => (
              <tr key={h.at} className={cx("k-plain")}>
                <th scope="row">{dayTime(h.at)}</th>
                <td data-l="Requests">{`${fmt(h.requestsNextGen)} · ${fmt(h.requestsLegacy)}`}</td>
                <td data-l="App Open fill">{`${pct(h.appOpenFillNextGen)} · ${pct(h.appOpenFillLegacy)}`}</td>
                <td data-l="Impressions">{`${fmt(h.impressionsNextGen)} · ${fmt(h.impressionsLegacy)}`}</td>
                <td data-l="Kamai $">{`${usd(h.usdNextGen)} · ${usd(h.usdLegacy)}`}</td>
                <td data-l="Phones">{`${fmt(h.phonesNextGen)} · ${fmt(h.phonesLegacy)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

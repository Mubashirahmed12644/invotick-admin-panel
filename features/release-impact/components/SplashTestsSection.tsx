"use client";

import { releaseImpactApi } from "../api";
import type {
  RangeChoice,
  SplashFlows,
  SplashTest,
  SplashTestsResponse,
} from "../types";
import {
  SPLASH_FLOW_WORDS,
  SPLASH_TEST_ARM,
  SPLASH_TEST_LEFT_OUT,
  day,
  fmt,
  pct,
  secs,
  sg,
  splashFlowChip,
  splashFlowSentence,
  splashTestChip,
  splashTestSentence,
  usd,
} from "../words";
import { LoadStates, diffDelta, useSectionRead } from "./Cohort157";
import { Icon, cx } from "./shared";
import {
  ArmKey,
  Fold,
  SectionTop,
  Tile,
  TileGrid,
  VerdictChip,
} from "./Visual";

const TITLE: Record<string, string> = {
  ad: "Test 1: splash ad dikhayein ya rokein",
  mode: "Test 2: guide khud chale ya user dabaye",
};

/** Tone of a test's verdict strip: broken deals and roll-backs are the only red; the money question is neutral. */
function tone(v: SplashTest["verdict"]): "bad" | "warn" | "neu" {
  if (v === "BALANCE_BROKEN" || v === "INTEGRITY_BROKEN" || v === "ROLL_BACK")
    return "bad";
  if (v === "WAIT" || v === "NOT_STARTED") return "warn";
  return "neu";
}

/**
 * "Splash guide: ad aur tareeqa (2 tests)" (decision 0259): the held splash ad (`splash_ad_arm`, planned hold 20 % / show
 * 80 %) and the manual guide (`howto_mode`, 50/50), both dealt and read inside the guide arm only. The first invoice in 24 h
 * is the one number; the ad money sits beside it with the same weight and is never coloured; the ad verdict is a question.
 */
export default function SplashTestsSection({
  range,
  onFail,
}: {
  range: RangeChoice;
  onFail: (e: unknown) => boolean;
}) {
  const { current, retry } = useSectionRead<SplashTestsResponse>(
    releaseImpactApi.splashTests,
    range,
    onFail,
    "Splash tests ka hisaab load nahi hua.", "splash-tests",
  );
  const data = current?.kind === "ok" ? current.data : null;
  const ad = data?.tests.find((t) => t.key === "ad");

  return (
    <section className={cx("card", "sec")} aria-labelledby="ri-splash-tests">
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-splash-tests"
          title="Splash guide: ad aur tareeqa (2 tests)"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.8</b> (splash_ad_arm, howto_mode, 0259)
              </span>
              {data && (
                <span>{`${day(data.range.from)} – ${day(data.range.to)} · guide phones ${fmt(data.guidePhones)}`}</span>
              )}
            </>
          }
          kind={{
            label: "Random guroh",
            tone: "rand",
            hint: "Har test ka apna bucket; sirf guide wale phones. Ad: 20 % hold, 80 % show. Tareeqa: 50 % manual, 50 % auto.",
          }}
          chips={
            data ? (
              <>
                {data.flows?.compares.map((c) => (
                  <VerdictChip
                    key={`flow-${c.key}`}
                    chip={splashFlowChip(
                      c.key,
                      c.verdict?.code ?? null,
                      data.flows!.balanceBroken,
                    )}
                  />
                ))}
                {data.tests.map((t) => (
                  <VerdictChip
                    key={t.key}
                    chip={splashTestChip(t.key, t.verdict)}
                  />
                ))}
              </>
            ) : (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            )
          }
        />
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
            <h3>
              Kisi guide wale phone par splash_ad_arm ya howto_mode nahi aaya
              (ya 24 ghante abhi poore nahi hue)
            </h3>
            <p>Zero ko &quot;theek&quot; nahi likha jata.</p>
          </div>
        )}
        {data && data.state === "running" && !data.truncated && (
          <>
            {data.flows && <FlowsBlock f={data.flows} />}
            {data.tests
              .filter((t) => t.key === "ad")
              .map((t) => (
                <TestBlock key={t.key} t={t} />
              ))}
          </>
        )}
        <Fold hint="tareeqa test, chaar khane, arms ki ginti, ad ka rasta, switch">
          {data && data.state === "running" && !data.truncated && (
            <>
              {data.tests
                .filter((t) => t.key === "mode")
                .map((t) => (
                  <TestBlock key={t.key} t={t} />
                ))}
              {ad && ad.grid.some((g) => g.phones > 0) && (
                <figure className={cx("cc")}>
                  <header>
                    <h4>Chaar khane (sirf guide wale phones): tareeqa x ad</h4>
                  </header>
                  <div className={cx("idea")}>
                    Har khane mein phones, pehli invoice (24 ghante), Start
                    dabaya (dikhe hue guide mein se) aur ad kamai fi 1,000
                    phones. 30 se kam phones wala khana &quot;kam&quot;. Ye
                    aapas ka asar padhne ke liye ishara hai, nateeja nahi.
                  </div>
                  <div className={cx("tblwrap")}>
                    <table className={cx("tbl", "stack")}>
                      <thead>
                        <tr>
                          <th scope="col">Tareeqa</th>
                          <th scope="col">{SPLASH_TEST_ARM.show}</th>
                          <th scope="col">{SPLASH_TEST_ARM.hold}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {["auto", "manual"].map((m) => (
                          <tr key={m}>
                            <th scope="row">{SPLASH_TEST_ARM[m]}</th>
                            {["show", "hold"].map((a) => {
                              const g = ad.grid.find(
                                (x) => x.mode === m && x.ad === a,
                              );
                              return (
                                <td
                                  data-l={SPLASH_TEST_ARM[a]}
                                  key={a}
                                  className={cx(g && g.phones < 30 && "mut")}
                                >
                                  {g
                                    ? `${fmt(g.phones)} phones${g.phones < 30 ? " (kam)" : ""} · invoice ${fmt(g.invoice24.x)} (${pct(g.invoice24.share)}) · Start ${pct(g.startPress.share)} · ${usd(g.usdPer1000Phones)} fi 1,000`
                                    : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </figure>
              )}
            </>
          )}
          {data?.tests.map((t) => (
            <div key={t.key}>
              <div className={cx("exp")}>
                <p>
                  <span className={cx("k")}>{TITLE[t.key]}</span>
                  <span>
                    {`${SPLASH_TEST_ARM[t.armA]} ${fmt(t.balance.a)} · ${SPLASH_TEST_ARM[t.armB]} ${fmt(t.balance.b)} (${pct(t.balance.sharePercentA)} vs plan ${pct(t.balance.plannedAPercent, 0)}) · param nahi aaya ${fmt(t.unassigned)} · dono arm ${fmt(t.twoArms)} · ring phones par param ${fmt(t.ringWithArm)} (0 hona chahiye)${t.badValues.length ? ` · ghalat lafz ${t.badValues.join(", ")}` : ""}`}
                  </span>
                </p>
              </div>
              <p
                className={cx("small", "mut")}
                style={{ margin: "8px 0 4px" }}
              >{`${TITLE[t.key]}: har arm (sirf guide wale phones, 24 ghante)`}</p>
              <div className={cx("tblwrap")}>
                <table className={cx("tbl", "stack")}>
                  <thead>
                    <tr>
                      <th scope="col">Arm</th>
                      <th scope="col">Phones</th>
                      <th scope="col">Pehli invoice</th>
                      <th scope="col">Share / payment</th>
                      <th scope="col">Splash par chhora</th>
                      <th scope="col">Start dabaya</th>
                      <th scope="col">Start tak (median)</th>
                      {t.key === "mode" && (
                        <th scope="col">
                          Agla-qadam tap / Dobara dekho fi phone
                        </th>
                      )}
                      {t.key === "ad" && (
                        <th scope="col">
                          Splash ad: request / loaded / dikha / roka
                        </th>
                      )}
                      <th scope="col">Kamai fi 1,000 starts / phones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.cells
                      .filter((c) => c.howtoArm === "guide")
                      .map((c) => (
                        <tr key={c.testArm}>
                          <th scope="row">
                            {SPLASH_TEST_ARM[c.testArm] ?? c.testArm}
                          </th>
                          <td data-l="Phones">{fmt(c.phones)}</td>
                          <td data-l="Pehli invoice">{`${fmt(c.invoice24.x)} (${pct(c.invoice24.share)})`}</td>
                          <td data-l="Share / payment">{`${fmt(c.g1d1.x)} (${pct(c.g1d1.share)})`}</td>
                          <td data-l="Splash par chhora">{`${fmt(c.leftOnSplash.x)} (${pct(c.leftOnSplash.share)})`}</td>
                          <td data-l="Start dabaya">
                            {c.startPress
                              ? `${fmt(c.startPress.x)} / ${fmt(c.startPress.n)} (${pct(c.startPress.share)})`
                              : "—"}
                          </td>
                          <td data-l="Start tak">{secs(c.timeToStart.p50)}</td>
                          {t.key === "mode" && (
                            <td data-l="Agla-qadam / dobara">{`${c.nextTapsPerShown ?? "—"} / ${c.watchAgainPerShown ?? "—"}`}</td>
                          )}
                          {t.key === "ad" && (
                            <td data-l="Splash ad req / load / dikha / roka">{`${fmt(c.adRequests)} / ${fmt(c.adLoaded)} / ${fmt(c.adShown)} / ${fmt(c.adHeld)}`}</td>
                          )}
                          <td data-l="Kamai fi 1,000 starts / phones">{`${usd(c.usdPer1000Starts)} / ${usd(c.usdPer1000Phones)}`}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {t.integrity && (
                <p className={cx("small")}>
                  {`Roka hua ad (sach ki jaanch): held_by_test hold phones par ${fmt(t.integrity.heldInHold)}, show phones par ${fmt(t.integrity.heldInShow)} (0 hona chahiye), hold phones par splash ad dikha ${fmt(t.integrity.splashShownInHold)} (0 hona chahiye).`}
                </p>
              )}
              {t.key === "mode" && (
                <p className={cx("small")}>
                  Manual mein pehle qadam ke baad tap zaroori hai, is liye
                  &quot;pehla tap&quot; aur &quot;dobara dekho&quot; dono arms
                  mein ek cheez nahi: alag dikhaye hain, farq nahi nikala.
                </p>
              )}
            </div>
          ))}
          <div className={cx("foot")}>
            <b>Switch (0259):</b>
            <ul>
              <li>
                Test 1 band (sab ko ad pehle ki tarah, pehle se hold wale phones
                bhi agle start se): <code>splash_ad_hold_percent</code> ={" "}
                <code>0</code>
              </li>
              <li>
                Test 2 band (sab auto, agle start se):{" "}
                <code>splash_howto_manual_percent</code> = <code>0</code>
              </li>
              <li>
                Teen raste (owner 2026-12-04): guide nahi 50 %, auto guide 25 %,
                manual guide 25 %. Auto guide band:{" "}
                <code>splash_howto_percent</code> = <code>0</code> (sab
                control); manual band: <code>splash_howto_manual_percent</code>{" "}
                = <code>0</code> (manual wale auto par).
              </li>
              <li>
                Poora guide band: <code>splash_howto_enabled</code> = false ya{" "}
                <code>splash_howto_percent</code> = 0
              </li>
              <li>
                Ad wale test mein 20 % hold hai: 50/50 se ~1.6 guna zyada phones
                chahiye (+3 pt ke liye takreeban 800 hold aur 3,200 show).
              </li>
              {(data?.leftOut ?? []).map((k) => (
                <li key={k}>{SPLASH_TEST_LEFT_OUT[k] ?? k}</li>
              ))}
              <li>
                Ads band ya kam karne ka mashwara ye panel kabhi nahi deta:
                kamai aur pehli invoice saath, faisla aap ka.
              </li>
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

function TestBlock({ t }: { t: SplashTest }) {
  const c = t.compares[0];
  const inv = c?.rows.find((r) => r.key === "invoice_24h");
  const left = c?.rows.find((r) => r.key === "left_on_splash");
  const d = diffDelta(inv);
  const dl = diffDelta(left);
  const nA = SPLASH_TEST_ARM[t.armA];
  const nB = SPLASH_TEST_ARM[t.armB];
  const hidden =
    t.verdict === "BALANCE_BROKEN" || t.verdict === "INTEGRITY_BROKEN";
  return (
    <div className={cx("sub")}>
      <h4>{TITLE[t.key]}</h4>
      <div className={cx("strip", tone(t.verdict))}>
        <Icon
          name={
            tone(t.verdict) === "bad"
              ? "x"
              : tone(t.verdict) === "warn"
                ? "warn"
                : "info"
          }
        />
        <span>{splashTestSentence(t)}</span>
      </div>
      {!hidden && c && (
        <>
          <ArmKey
            a={`${nA} · ${fmt(t.balance.a)} phones`}
            b={`${nB} · ${fmt(t.balance.b)} phones`}
          />
          <TileGrid>
            <Tile
              hero
              label="Pehli invoice (24 ghante): asal number"
              a={pct(inv?.a?.share)}
              b={pct(inv?.b?.share)}
              aNum={inv?.a?.share ?? null}
              bNum={inv?.b?.share ?? null}
              delta={d.delta}
              tone={d.tone}
              n={`n ${fmt(inv?.a?.n)} · ${fmt(inv?.b?.n)}${inv?.status === "thin" ? " · data kam (100 se kam)" : ""}`}
              target={`95 %: ${inv?.lo == null ? "—" : `${sg(inv.lo)} se ${sg(inv.hi)} pt`}`}
            />
            <Tile
              label="Ad kamai fi 1,000 phones (24 ghante)"
              a={usd(c.money.a)}
              b={usd(c.money.b)}
              aNum={c.money.a}
              bNum={c.money.b}
              delta={
                c.money.diff == null ? undefined : `${sg(c.money.diff, 2)} $`
              }
              tone="neu"
              n={`n ${fmt(c.money.phonesA)} · ${fmt(c.money.phonesB)} · 95 %: ${c.money.lo == null ? "—" : `${sg(c.money.lo, 2)} se ${sg(c.money.hi, 2)} $`}`}
              target="Keemat: rang nahi, aap ka sawal"
            />
            <Tile
              label="Splash par chhora (24 ghante)"
              a={pct(left?.a?.share)}
              b={pct(left?.b?.share)}
              aNum={left?.a?.share ?? null}
              bNum={left?.b?.share ?? null}
              delta={dl.delta}
              tone={dl.tone}
              n={`n ${fmt(left?.a?.n)} · ${fmt(left?.b?.n)}`}
            />
          </TileGrid>
        </>
      )}
      <p className={cx("small")}>
        Band karne ka switch: <code>{t.switch}</code> = <code>0</code>
      </p>
    </div>
  );
}

const FLOW_ORDER = ["control", "auto", "manual"] as const;

/**
 * The three flows (owner 2026-12-04): no guide (control, 50 %), auto guide (25 %), manual guide (25 %), on the same KPIs.
 * Each guide flow is read against the control with the guide's verdict rules; a broken 50/25/25 split hides both verdicts.
 */
function FlowsBlock({ f }: { f: SplashFlows }) {
  const fl = (k: string) => f.flows.find((x) => x.key === k);
  const cmp = (k: string) => f.compares.find((x) => x.key === k);
  const cell = (
    c: { x: number; n: number; share: number | null } | null | undefined,
  ) => (c ? `${pct(c.share)} (${fmt(c.x)} / ${fmt(c.n)})` : "—");
  const rows: { label: string; v: (k: string) => string }[] = [
    {
      label: "Phones (hissa vs plan)",
      v: (k) =>
        `${fmt(fl(k)?.phones)} (${pct(fl(k)?.sharePercent)} vs ${pct(fl(k)?.plannedPercent, 0)})`,
    },
    {
      label: "Pehli invoice 24 ghante (asal)",
      v: (k) => {
        const r = cmp(k)?.rows.find((x) => x.key === "invoice_24h");
        return `${cell(fl(k)?.invoice24)}${r?.diff != null ? ` · ${sg(r.diff)} pt (${sg(r.lo)} se ${sg(r.hi)})` : ""}`;
      },
    },
    { label: "Share ya payment (G1)", v: (k) => cell(fl(k)?.g1d1) },
    {
      label: "Start / Skip (dikhe guide)",
      v: (k) =>
        k === "control"
          ? "guide nahi"
          : `${pct(fl(k)?.startPress?.share)} / ${pct(fl(k)?.skip?.share)}`,
    },
    { label: "Splash par chhora", v: (k) => cell(fl(k)?.leftOnSplash) },
    { label: "Din 1 wapsi", v: (k) => cell(fl(k)?.returnDay1) },
    {
      label: "Ad kamai fi 1,000 phones (24 ghante)",
      v: (k) => usd(fl(k)?.usdPer1000Phones),
    },
    {
      label: "Pehli invoice tak (median)",
      v: (k) =>
        secs(
          (fl(k)?.timeToFirstInvoice.p50 ?? null) == null
            ? null
            : fl(k)!.timeToFirstInvoice.p50! * 1000,
        ),
    },
  ];
  return (
    <div className={cx("sub")}>
      <h4>Teen raste: guide nahi vs auto guide vs manual guide</h4>
      {f.balanceBroken ? (
        <div className={cx("strip", "bad")}>
          <Icon name="x" />
          <span>{`Baant kharab hai (chi-square ${f.chiSquare} > 13.8 par 50/25/25): nateeja na parhein. App ka deal check karein.`}</span>
        </div>
      ) : (
        f.compares.map((c) => (
          <div
            key={c.key}
            className={cx(
              "strip",
              c.verdict?.code === "ROLL_BACK"
                ? "bad"
                : c.verdict?.code === "ITERATE"
                  ? "warn"
                  : "neu",
            )}
          >
            <Icon name={c.verdict?.code === "ROLL_BACK" ? "x" : "info"} />
            <span>
              {splashFlowSentence(
                c.key,
                c.verdict?.code ?? null,
                c.switch,
                c.rows.find((r) => r.key === "invoice_24h"),
                c.money.diff,
              )}
            </span>
          </div>
        ))
      )}
      <div className={cx("tblwrap")}>
        <table className={cx("tbl", "stack")}>
          <thead>
            <tr>
              <th scope="col">Number</th>
              {FLOW_ORDER.map((k) => (
                <th key={k} scope="col">
                  {SPLASH_FLOW_WORDS[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {FLOW_ORDER.map((k) => (
                  <td key={k} data-l={SPLASH_FLOW_WORDS[k]}>
                    {r.v(k)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={cx("small")}>
        {`howto_mode nahi: ${fmt(f.guideNoMode)} · do values: ${fmt(f.guideTwoModes)} (parhe nahi). Kamai: rang nahi, faisla aap ka.`}
      </p>
    </div>
  );
}

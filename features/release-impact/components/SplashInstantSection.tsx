"use client";

import { versionLabel } from "@/lib/versions";
import { useState } from "react";
import { releaseImpactApi } from "../api";
import type { RangeChoice, SplashResponse } from "../types";
import {
  LEFT_OUT_157,
  splashArmWord,
  day,
  diffStatus,
  fmt,
  pct,
  sectionChip,
  sg,
  stepWord,
  usd,
} from "../words";
import {
  DiffTable,
  LoadStates,
  RoadTable,
  diffDelta,
  useSectionRead,
} from "./Cohort157";
import { Icon, cx } from "./shared";
import {
  ArmKey,
  Fold,
  SectionTop,
  StatePill,
  Tile,
  TileGrid,
  VerdictChip,
} from "./Visual";

const LADDER = [
  "opened",
  "first_screen",
  "invoice_screen",
  "business_form",
  "business_saved",
  "client",
  "item",
  "invoice",
  "invoice_saved",
  "g1_24h",
];

/**
 * "Splash instant start" (1.5.7; registry 163): per arm of `splash_instant_assigned`, the share reaching the invoice screen,
 * the business form, a saved business and a first invoice, with the price (ad money per first-time phone in 24 h and 7 d) shown
 * beside the drop-off, never as a colour; guardrails day-1 return and our own crash / ANR signal. Never green or red without n.
 */
export default function SplashInstantSection({
  range,
  onFail,
}: {
  range: RangeChoice;
  onFail: (e: unknown) => boolean;
}) {
  const { current, retry } = useSectionRead<SplashResponse>(
    releaseImpactApi.splashInstant,
    range,
    onFail,
    "Splash test ka hisaab load nahi hua.", "splash-instant",
  );
  const data = current?.kind === "ok" ? current.data : null;
  const running =
    data && data.state === "running" && !data.truncated ? data : null;
  const [picked, setPicked] = useState<number | null>(null);
  const build = running
    ? (running.builds.find((b) => b.versionCode === picked) ??
      running.builds.find((b) => b.comparison) ??
      running.builds[0])
    : null;
  const cmp = build?.comparison ?? null;
  const chip = data
    ? sectionChip(data.state, data.recommendation, data.breached)
    : null;
  const row = (k: string) => cmp?.rows.find((r) => r.key === k);
  const money = (k: string) => cmp?.money.find((m) => m.key === k);
  const inst = build?.arms.find((a) => a.arm === "instant");
  const ctl = build?.arms.find((a) => a.arm === "control");

  return (
    <section
      className={cx("card", "sec", data?.breached && "broken")}
      aria-labelledby="ri-splash"
    >
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-splash"
          title="Splash: foran shuru ka test"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.7</b> (splash_instant_assigned, 0255)
              </span>
              {data && (
                <span>{`${day(data.range.from)} – ${day(data.range.to)}`}</span>
              )}
            </>
          }
          kind={{
            label: "Random guroh",
            tone: "rand",
            hint: "Random: splash_instant_start_percent; 'test se bahar' wale kabhi milaye nahi jate",
          }}
          chips={
            chip && cmp ? (
              <>
                <VerdictChip chip={chip} />
                <StatePill
                  cls={diffStatus(cmp.badge).cls}
                  word={diffStatus(cmp.badge).word}
                />
              </>
            ) : chip ? (
              <VerdictChip chip={chip} />
            ) : (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            )
          }
        />
        {running?.breached && running.recommendation && (
          <div className={cx("strip", "bad")}>
            <Icon name="x" />
            <span>
              <b
                className={cx("t")}
              >{`Hifazati number toota: ${running.recommendation.rows.map(stepWord).join(", ")}.`}</b>
              Band karne ke liye (0255): Play rollout rokein, ya{" "}
              <code>BUNDLED_PERCENT = 0</code> wala naya build. Remote Config{" "}
              <code>splash_instant_start_percent</code> = &quot;0&quot; sirf un
              phones ko rokta hai jinke paas fetched value hai (pehli baar
              khulne wale takreeban koi nahi).
            </span>
          </div>
        )}
        {running?.recommendation?.code === "ITERATE" && (
          <div className={cx("strip", "warn")}>
            <Icon name="warn" />
            <span>
              <b className={cx("t")}>
                Aap ka faisla: zyada pehli invoices, kam ad kamai.
              </b>
              {`Pehli invoice ${sg(row("invoice_saved")?.diff)} pt; ad kamai 7 din ${sg(money("usd_7d")?.diff, 2)} $ fi 1,000 naye phone. Ye nateeja nahi, sawal hai.`}
            </span>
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
            <h3>
              Kisi naye phone ko splash ka arm nahi mila
              (splash_instant_assigned nahi aaya)
            </h3>
            <p>
              Test 1.5.7 ke build ke saath khud chalta hai (bundled 20 % naye
              installs, 0255). Zero ko &quot;theek&quot; nahi likha jata.
              Intezar mein (24 ghante se kam): {fmt(data.population.pending24)}{" "}
              phones.
            </p>
          </div>
        )}
        {running && build && (
          <>
            {running.builds.length > 1 && (
              <label
                className={cx("small")}
                style={{ display: "inline-flex", gap: 6, alignItems: "center" }}
              >
                Build:
                <select
                  value={build.versionCode}
                  onChange={(e) => setPicked(Number(e.target.value))}
                >
                  {running.builds.map((b) => (
                    <option
                      key={b.versionCode}
                      value={b.versionCode}
                    >{`${b.versionCode}`}</option>
                  ))}
                </select>
              </label>
            )}
            {inst && ctl && (
              <ArmKey
                a={`${splashArmWord("instant")} · ${fmt(inst.phones24)} phones`}
                b={`${splashArmWord("control")} · ${fmt(ctl.phones24)} phones`}
              />
            )}
            {cmp && (
              <TileGrid>
                {[
                  "invoice_screen",
                  "business_form",
                  "business_saved",
                  "invoice_saved",
                ].map((k, i) => {
                  const r = row(k);
                  const d = diffDelta(r);
                  return (
                    <Tile
                      key={k}
                      hero={k === "invoice_saved"}
                      label={stepWord(k)
                        .replace(/ \(.*\)$/, "")
                        .replace(": asal number", "")}
                      a={pct(r?.a?.share)}
                      b={pct(r?.b?.share)}
                      aNum={r?.a?.share ?? null}
                      bNum={r?.b?.share ?? null}
                      delta={d.delta}
                      tone={d.tone}
                      n={`n ${fmt(r?.a?.n)} · ${fmt(r?.b?.n)}${r?.status === "thin" ? " · data kam" : ""}`}
                      target={
                        i === 3
                          ? `95 %: ${r?.lo == null ? "—" : `${r.lo} se ${r.hi} pt`}`
                          : undefined
                      }
                    />
                  );
                })}
                {["usd_24h", "usd_7d"].map((k) => {
                  const m = money(k);
                  return (
                    <Tile
                      key={k}
                      label={
                        k === "usd_24h"
                          ? "Ad kamai fi 1,000 phone (24 ghante)"
                          : "Ad kamai fi 1,000 phone (7 din)"
                      }
                      a={usd(m?.a)}
                      b={usd(m?.b)}
                      aNum={m?.a ?? null}
                      bNum={m?.b ?? null}
                      delta={m?.diff == null ? undefined : `${sg(m.diff, 2)} $`}
                      tone="neu"
                      n={`n ${fmt(m?.phonesA)} · ${fmt(m?.phonesB)}`}
                      target="Keemat: rang nahi, aap ka sawal"
                    />
                  );
                })}
              </TileGrid>
            )}
          </>
        )}
        <Fold hint="har arm ki seedhi, kamai, hifazat, n, switch">
          <div className={cx("exp")}>
            <p>
              <span className={cx("k")}>Umeed</span>
              <span>
                Foran shuru wale zyada phone invoice screen aur pehli invoice
                tak pahunchein; ad kamai fi naya phone (24 ghante aur 7 din)
                saath dikhayi jati hai, rang nahi. Agle din wapsi kam na ho,
                crash/ANR na barhe.
              </span>
            </p>
            <p>
              <span className={cx("k")}>Ginti</span>
              <span>{`Arm wale phones (24 ghante poore): ${fmt(data?.population.dealt)} · ${Object.entries(
                data?.population.perArm ?? {},
              )
                .map(([k, v]) => `${splashArmWord(k)} ${fmt(v)}`)
                .join(
                  " · ",
                )} · test se bahar (sirf gine) ${fmt(data?.population.notEligible)} · intezar ${fmt(data?.population.pending24)} · hamare apne ${fmt(data?.population.ours)} · do arms ${fmt(
                data?.population.armChanged,
              )} · ghalat lafz ${fmt(data?.population.badArm)}`}</span>
            </p>
          </div>
          {running && build && (
            <>
              <RoadTable
                caption={`${versionLabel(build.versionCode)}: pehli invoice ki seedhi, har arm alag (24 ghante, phones). "Test se bahar" sirf dikhaya jata hai.`}
                arms={build.arms.map((a) => ({
                  name: `${splashArmWord(a.arm)} (${fmt(a.phones24)})`,
                  cells: a.ladder,
                }))}
                keys={LADDER}
              />
              <RoadTable
                caption="G1 aur hifazat, har arm (wapsi: deal ke din + 1 / + 7 ka UTC din guzar chuka ho; G1 7 din aur crash: 7 din poore)"
                arms={build.arms.map((a) => ({
                  name: `${splashArmWord(a.arm)} (${fmt(a.phones24)})`,
                  cells: [a.g1Day7, a.returnDay1, a.returnDay7, a.crashOrAnr7],
                }))}
                keys={["g1_7d", "return_day1", "return_day7", "crash_anr_7d"]}
              />
              {cmp && (
                <>
                  <DiffTable
                    caption={`Foran shuru ke muqable control, build ${build.versionCode}. ${fmt(running.minPerArm)} phones se kam par "data kam".`}
                    rows={cmp.rows}
                    nameA={splashArmWord("instant")}
                    nameB={splashArmWord("control")}
                  />
                  <DiffTable
                    caption="Hifazati number (crash: oopar jana bura)"
                    rows={cmp.guards}
                    nameA={splashArmWord("instant")}
                    nameB={splashArmWord("control")}
                  />
                  <p className={cx("small")}>
                    {cmp.money
                      .map(
                        (m) =>
                          `${stepWord(m.key)}: ${usd(m.a)} vs ${usd(m.b)} (n ${fmt(m.phonesA)} · ${fmt(m.phonesB)}), farq ${m.diff == null ? "—" : `${sg(m.diff, 2)} $`} (95 %: ${m.lo == null ? "—" : `${sg(m.lo, 2)} se ${sg(m.hi, 2)}`})`,
                      )
                      .join(" · ")}
                  </p>
                </>
              )}
            </>
          )}
          <div className={cx("foot")}>
            <b>Switch (0255):</b> pehli baar khulne wale phones ke liye asal
            switch <b>build</b> hai (bundled 20 %): rollout rokein ya{" "}
            <code>BUNDLED_PERCENT = 0</code> wala build.{" "}
            <code>splash_instant_start_percent</code> = &quot;0&quot; sirf
            fetched value wale phones par asar karta hai.
            <ul>
              {(data?.leftOut ?? []).map((k) => (
                <li key={k}>{LEFT_OUT_157[k] ?? k}</li>
              ))}
              <li>
                Ads band ya kam karne ka mashwara ye panel kabhi nahi deta:
                kamai aur drop-off saath, faisla aap ka.
              </li>
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

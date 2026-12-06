"use client";

import { versionLabel } from "@/lib/versions";
import { useState } from "react";
import { releaseImpactApi } from "../api";
import type { OnboardingResponse, RangeChoice } from "../types";
import { LEFT_OUT_157, armWord, day, diffStatus, fmt, pct, sectionChip } from "../words";
import { DiffTable, LoadStates, RoadTable, diffDelta, useSectionRead } from "./Cohort157";
import { Icon, cx } from "./shared";
import { ArmKey, Fold, SectionTop, StatePill, Tile, TileGrid, VerdictChip } from "./Visual";

const LADDER = ["dealt", "business_form", "business_saved", "client", "item", "invoice", "invoice_saved"];
const ROAD = ["press_1", "press_2", "press_3", "press_4", "forms_completed"];

/**
 * "Onboarding by arm" (1.5.7; registry 162): the first-invoice ladder of the journey endpoint per arm of the first-invoice
 * test, for the phones dealt an arm, one build at a time, never pooled. Phones are the unit, n is on every cell, a difference
 * under the floor of phones per arm is "data kam", and the business steps are shown per arm but never differenced.
 */
export default function OnboardingArmsSection({ range, onFail }: { range: RangeChoice; onFail: (e: unknown) => boolean }) {
  const { current, retry } = useSectionRead<OnboardingResponse>(releaseImpactApi.onboardingArms, range, onFail, "Onboarding ka hisaab load nahi hua.", "onboarding-arms");
  const data = current?.kind === "ok" ? current.data : null;
  const running = data && data.state === "running" && !data.truncated ? data : null;
  const [picked, setPicked] = useState<number | null>(null);
  const build = running ? (running.builds.find((b) => b.versionCode === picked) ?? running.builds.find((b) => b.comparisons.length > 0) ?? running.builds[0]) : null;
  const chip = data ? sectionChip(data.state, data.recommendation, data.breached) : null;
  const main = build?.comparisons[0] ?? null;

  return (
    <section className={cx("card", "sec", data?.breached && "broken")} aria-labelledby="ri-onboarding">
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-onboarding"
          title="Onboarding: har arm ka pehli invoice tak rasta"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.7</b> (first_forms_assigned)
              </span>
              {data && <span>{`${day(data.range.from)} – ${day(data.range.to)}`}</span>}
            </>
          }
          kind={{ label: "Random guroh", tone: "rand", hint: "Random: first_forms_flow_percent aur first_forms_order (har phone ka apna bucket)" }}
          chips={
            chip && main ? (
              <>
                <VerdictChip chip={chip} />
                <StatePill cls={diffStatus(main.badge).cls} word={diffStatus(main.badge).word} />
              </>
            ) : chip ? (
              <VerdictChip chip={chip} />
            ) : (
              <span className={cx("st", "thin")}>hisaab ho raha hai</span>
            )
          }
        />
        {running?.breached && (
          <div className={cx("strip", "bad")}>
            <Icon name="x" />
            <span>
              <b className={cx("t")}>Pehli invoice naye rastay par saaf kam hai.</b>
              Band karne ke liye: Remote Config <code>first_forms_order</code> se inline hatayein, ya <code>first_forms_flow_percent</code> = 0.
            </span>
          </div>
        )}
      </div>
      <div className={cx("secBody")}>
        <LoadStates current={current} retry={retry} truncated={Boolean(data?.truncated)} />
        {data && data.state === "not_started" && !data.truncated && (
          <div className={cx("statebox")}>
            <span className={cx("st", "thin")}>
              <Icon name="clock" />
              abhi data nahi
            </span>
            <h3>Kisi naye phone ko arm nahi mila (first_forms_assigned nahi aaya), ya 24 ghante abhi poore nahi hue</h3>
            <p>
              Zero ko &quot;theek&quot; nahi likha jata. Intezar mein (24 ghante se kam): {fmt(data.population.pending24)} phones.
            </p>
          </div>
        )}
        {running && build && (
          <>
            {running.builds.length > 1 && (
              <label className={cx("small")} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                Build:
                <select value={build.versionCode} onChange={(e) => setPicked(Number(e.target.value))}>
                  {running.builds.map((b) => (
                    <option key={b.versionCode} value={b.versionCode}>{`${versionLabel(b.versionCode)} (${fmt(b.arms.reduce((s, a) => s + a.phones, 0))} phones)`}</option>
                  ))}
                </select>
                <span className={cx("mut")}>har build alag, kabhi milaye nahi jate</span>
              </label>
            )}
            {build.comparisons.map((c) => {
              const row = (k: string) => c.rows.find((r) => r.key === k);
              const a = build.arms.find((x) => x.arm === c.arm)!;
              const b = build.arms.find((x) => x.arm === c.control)!;
              return (
                <div key={c.arm} style={{ display: "grid", gap: 8 }}>
                  <ArmKey a={`${armWord(c.arm)} · ${fmt(a.phones)} phones`} b={`${armWord(c.control)} · ${fmt(b.phones)} phones`} />
                  <TileGrid>
                    {["invoice_saved", "client", "item"].map((k, i) => {
                      const r = row(k);
                      const d = diffDelta(r);
                      return (
                        <Tile
                          key={k}
                          hero={i === 0}
                          label={k === "invoice_saved" ? "Pehli invoice save (24 ghante)" : k === "client" ? "Client add hua" : "Item add hua"}
                          a={pct(r?.a?.share)}
                          b={pct(r?.b?.share)}
                          aNum={r?.a?.share ?? null}
                          bNum={r?.b?.share ?? null}
                          delta={d.delta}
                          tone={d.tone}
                          n={`n ${fmt(r?.a?.n)} · ${fmt(r?.b?.n)}${r?.status === "thin" ? ` · data kam (${fmt(running.minPerArm)} se kam)` : ""}`}
                          target={i === 0 ? `95 %: ${r?.lo == null ? "—" : `${r.lo} se ${r.hi} pt`} · ${diffStatus(r?.status ?? "thin").word}` : undefined}
                        />
                      );
                    })}
                  </TileGrid>
                </div>
              );
            })}
            {build.comparisons.length === 0 && (
              <div className={cx("strip", "neu")}>
                <Icon name="info" />
                <span>Is build par control ka koi phone nahi: farq nahi nikala ja sakta. Arms alag alag neeche fold mein hain.</span>
              </div>
            )}
          </>
        )}
        <Fold hint="har arm ki qatar, har qadam, n, 95 % hadd, switch">
          <div className={cx("exp")}>
            <p>
              <span className={cx("k")}>Umeed</span>
              <span>
                Decision 0234 / 0252: naya rasta (inline ya tabs) pehli invoice (24 ghante) control se zyada karay; 18 % ki buniyad par 4 pt ka
                farq dekhne ko har arm mein ~1,600 phones. Pehli invoice 2 pt se zyada na gire.
              </span>
            </p>
            <p>
              <span className={cx("k")}>Ginti</span>
              <span>
                {`Arm wale phones (24 ghante poore): ${fmt(data?.population.dealt)} · ${Object.entries(data?.population.perArm ?? {})
                  .map(([k, v]) => `${armWord(k)} ${fmt(v)}`)
                  .join(" · ")} · intezar ${fmt(data?.population.pending24)} · hamare apne ${fmt(data?.population.ours)} · do arms mile ${fmt(
                  data?.population.armChanged,
                )} (alag) · ghalat lafz ${fmt(data?.population.badArm)}${data?.badValues.length ? ` (${data.badValues.join(", ")})` : ""} · do baar mila ${fmt(
                  data?.population.dealtTwice,
                )}`}
              </span>
            </p>
          </div>
          {running && build && (
            <>
              <RoadTable
                caption={`${versionLabel(build.versionCode)}: pehli invoice ki seedhi, har arm alag (journey ke qadam; 24 ghante ke andar, phones)`}
                arms={build.arms.map((a) => ({ name: `${armWord(a.arm)} (${fmt(a.phones)})`, cells: a.ladder }))}
                keys={LADDER}
              />
              <RoadTable
                caption="Naye rastay ke apne button (sirf inline aur tabs mein; aaj ki sheets mein ye hain hi nahi). Tabs mein qadam = order mein tab ki jagah."
                arms={build.arms.filter((a) => a.road.length > 0).map((a) => ({ name: `${armWord(a.arm)} (${fmt(a.phones)})`, cells: a.road }))}
                keys={ROAD}
              />
              {build.comparisons.map((c) => (
                <DiffTable
                  key={c.arm}
                  caption={`${armWord(c.arm)} ke muqable ${armWord(c.control)}, ${versionLabel(build.versionCode)}. ${fmt(running.minPerArm)} phones se kam par "data kam". ${
                    c.neededPerArm ? `4 pt ka farq pakka dekhne ko ~${fmt(c.neededPerArm)} phones har arm.` : ""
                  }`}
                  rows={c.rows}
                  nameA={armWord(c.arm)}
                  nameB={armWord(c.control)}
                />
              ))}
            </>
          )}
          <div className={cx("foot")}>
            <b>Switch:</b> <code>first_forms_order</code> (inline ya tabs ka naam; hatane par aaj ki sheets) aur <code>first_forms_flow_percent</code> (0 = koi naya
            rasta nahi).
            <ul>
              {(data?.leftOut ?? []).map((k) => (
                <li key={k}>{LEFT_OUT_157[k] ?? k}</li>
              ))}
              <li>Ad ya paywall hataane ka mashwara ye panel kabhi nahi deta.</li>
            </ul>
          </div>
        </Fold>
      </div>
    </section>
  );
}

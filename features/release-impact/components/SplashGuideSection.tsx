"use client";

import { byWin, useWin } from "./WinContext";
import { releaseImpactApi } from "../api";
import type { GuideResponse, RangeChoice } from "../types";
import {
  GUIDE_LEFT_OUT,
  day,
  diffStatus,
  fmt,
  guideWord,
  pct,
  sectionChip,
  secs,
  sg,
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

const GUIDE = "Guide (kaise kaam karta hai)";
const RING = "Ring (aaj ka splash)";

/**
 * "Splash guide" (decision 0258; registry 165): the looping "how it works" picture, guide against ring, by who was DEALT it.
 * The first invoice in 24 h is the one number; beside it the guide's own road, where it was left, and the guardrails (the
 * guide makes the splash longer: the leave-on-splash share is shown plainly, next to the money).
 */
export default function SplashGuideSection({
  range,
  onFail,
}: {
  range: RangeChoice;
  onFail: (e: unknown) => boolean;
}) {
  const { current, retry } = useSectionRead<GuideResponse>(
    releaseImpactApi.splashGuide,
    range,
    onFail,
    "Splash guide ka hisaab load nahi hua.", "splash-guide",
  );
  const data = current?.kind === "ok" ? current.data : null;
  const running =
    data && data.state === "running" && !data.truncated ? data : null;
  const chip = data
    ? sectionChip(data.state, data.recommendation, data.breached)
    : null;
  const win = useWin();
  const row = (k: string) =>
    running?.rows.find((r) => r.key === k) ??
    running?.guards.find((r) => r.key === k);
  const money = (k: string) => running?.money.find((m) => m.key === k);
  const road = running?.road ?? null;
  const ag = (arm: string) => running?.armGuards.find((a) => a.arm === arm);
  const maxLeave = Math.max(
    1,
    ...(road?.leaves.map((l) => l.fromSummary + l.fromStamp) ?? [1]),
  );

  return (
    <section
      className={cx("card", "sec", data?.breached && "broken")}
      aria-labelledby="ri-guide"
    >
      <div className={cx("secHead")}>
        <SectionTop
          id="ri-guide"
          title="Splash guide: kaise kaam karta hai"
          facts={
            <>
              <span>
                <Icon name="phone" />
                Android
              </span>
              <span>
                <Icon name="cal" />
                <b>1.5.7</b> (howto_assigned, 0258)
              </span>
              {data && (
                <span>{`${day(data.range.from)} – ${day(data.range.to)}`}</span>
              )}
            </>
          }
          kind={{
            label: "Random guroh",
            tone: "rand",
            hint: "Random: device id ka bucket, code mein 50 % guide; splash_howto_percent sirf fetched value wale phones par",
          }}
          chips={
            chip && running ? (
              <>
                <VerdictChip chip={chip} />
                <StatePill
                  cls={diffStatus(running.badge).cls}
                  word={diffStatus(running.badge).word}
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
              >{`Hifazati number toota: ${running.recommendation.rows.map(guideWord).join(", ")}.`}</b>
              Band karne ke liye: Remote Config{" "}
              <code>splash_howto_enabled</code> = false, ya{" "}
              <code>splash_howto_percent</code> = 0 (sirf fetched value wale
              phones; pehli baar khulne walon ke liye asal switch build hai).
            </span>
          </div>
        )}
        {running && (running.better.length > 0 || running.worse.length > 0) && (
          <div
            className={cx("strip", running.worse.length > 0 ? "warn" : "neu")}
          >
            <Icon name={running.worse.length > 0 ? "warn" : "info"} />
            <span>
              {running.better.length > 0 && (
                <>{`Kya badla (behtar): ${running.better.map(guideWord).join(", ")}. `}</>
              )}
              {running.worse.length > 0 && (
                <b>{`Kya bura hua: ${running.worse.map(guideWord).join(", ")}.`}</b>
              )}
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
              Kisi naye phone ko guide ya ring nahi mila (howto_assigned,
              reason=eligible), ya 24 ghante abhi poore nahi hue
            </h3>
            <p>
              Zero ko &quot;theek&quot; nahi likha jata. Intezar mein (24 ghante
              se kam): {fmt(data.population.pending24)} phones.
            </p>
          </div>
        )}
        {running && (
          <>
            <ArmKey
              a={`${GUIDE} · ${fmt(running.population.perArm.guide)} phones`}
              b={`${RING} · ${fmt(running.population.perArm.ring)} phones`}
            />
            <TileGrid>
              {[byWin("invoice", win), byWin("g1", win), "left_on_splash"].map((k, i) => {
                const r = row(k);
                const d = diffDelta(r);
                return (
                  <Tile
                    key={k}
                    hero={i === 0}
                    label={guideWord(k).replace(": asal number", "")}
                    a={pct(r?.a?.share)}
                    b={pct(r?.b?.share)}
                    aNum={r?.a?.share ?? null}
                    bNum={r?.b?.share ?? null}
                    delta={d.delta}
                    tone={d.tone}
                    n={`n ${fmt(r?.a?.n)} · ${fmt(r?.b?.n)}${r?.status === "thin" ? ` · data kam (${fmt(running.minPerArm)} se kam)` : ""}`}
                    target={
                      i === 0
                        ? `95 %: ${r?.lo == null ? "—" : `${r.lo} se ${r.hi} pt`} · ${diffStatus(r?.status ?? "thin").word}`
                        : k === "left_on_splash"
                          ? "Asal khatra: guide splash ko lamba karta hai"
                          : undefined
                    }
                  />
                );
              })}
              <Tile
                label="Splash par waqt (median)"
                a={secs(ag("guide")?.timeOnSplash.p50)}
                b={secs(ag("ring")?.timeOnSplash.p50)}
                aNum={ag("guide")?.timeOnSplash.p50 ?? null}
                bNum={ag("ring")?.timeOnSplash.p50 ?? null}
                n={`n ${fmt(ag("guide")?.timeOnSplash.n)} · ${fmt(ag("ring")?.timeOnSplash.n)} (pehli screen tak pahunchne wale)`}
              />
              <Tile
                label="Ad kamai fi 1,000 naye phone (24 ghante)"
                a={usd(money("usd_24h")?.a)}
                b={usd(money("usd_24h")?.b)}
                aNum={money("usd_24h")?.a ?? null}
                bNum={money("usd_24h")?.b ?? null}
                delta={
                  money("usd_24h")?.diff == null
                    ? undefined
                    : `${sg(money("usd_24h")!.diff, 2)} $`
                }
                tone="neu"
                n={`n ${fmt(money("usd_24h")?.phonesA)} · ${fmt(money("usd_24h")?.phonesB)}`}
                target="Keemat: rang nahi, aap ka sawal"
              />
              {road && (
                <Tile
                  label="Start dabaya (dikhe hue guide mein se)"
                  a={pct(road.startRate.share)}
                  n={`n ${fmt(road.startRate.x)} / ${fmt(road.startRate.n)}`}
                  target={`Start tak waqt: median ${secs(road.watchMs.p50)} (${secs(road.watchMs.p25)} – ${secs(road.watchMs.p75)})`}
                />
              )}
            </TileGrid>
            {road && road.leaves.length > 0 && (
              <figure className={cx("cc")}>
                <header>
                  <h4>Log kahan chhor gaye (guide wale phones)</h4>
                </header>
                <div className={cx("idea")}>
                  Summary (howto_ended, left_app) ka aakhri qadam, aur jo app
                  band hui us ka aakhri leave nishan (app_background, app_paused
                  nahi). Phones.
                </div>
                {road.leaves.map((l) => (
                  <div key={l.step} className={cx("pbar")}>
                    <span>{l.step}</span>
                    <span className={cx("tr")}>
                      <i
                        style={{
                          width: `${Math.round(((l.fromSummary + l.fromStamp) / maxLeave) * 100)}%`,
                        }}
                      />
                    </span>
                    <span className={cx("num")}>
                      <b>{fmt(l.fromSummary + l.fromStamp)}</b>{" "}
                      <span
                        className={cx("mut")}
                      >{`summary ${fmt(l.fromSummary)} · nishan ${fmt(l.fromStamp)}`}</span>
                    </span>
                  </div>
                ))}
              </figure>
            )}
          </>
        )}
        <Fold hint="guide ka rasta, chhorne ki jagah, replay, waqt, hifazat, switch">
          <div className={cx("exp")}>
            <p>
              <span className={cx("k")}>Umeed</span>
              <span>
                Decision 0258: guide wale phones mein pehli invoice (24 ghante)
                ring se zyada. Koi saboot nahi ke ye hoga: guide splash ko ~21 s
                lamba karta hai, is liye splash par chhorne wale aur ad kamai
                saath dikhaye jate hain. Kamai ka nuqsan nateeja nahi, aap ka
                sawal hai.
              </span>
            </p>
            <p>
              <span className={cx("k")}>Ginti</span>
              <span>
                {`Guide ${fmt(data?.population.perArm.guide)} · ring ${fmt(data?.population.perArm.ring)} (24 ghante poore) · test mein nahi: ${
                  Object.entries(data?.population.notInTest ?? {})
                    .map(([k, v]) => `${k} ${fmt(v)}`)
                    .join(", ") || "—"
                } · intezar ${fmt(data?.population.pending24)} · hamare apne ${fmt(data?.population.ours)} · dono arm ${fmt(data?.population.armChanged)} · ghalat lafz ${fmt(
                  data?.population.badArm,
                )} · ring phones par guide ki rows ${fmt(data?.population.ringWithGuideRows)} (0 hona chahiye)`}
              </span>
            </p>
          </div>
          {running && (
            <>
              <DiffTable
                caption={`Guide ke muqable ring: nateeje. ${fmt(running.minPerArm)} phones se kam par "data kam"; 7 din wali qataren 7 din poore hone par.`}
                rows={running.rows}
                nameA={GUIDE}
                nameB={RING}
                words={guideWord}
              />
              <DiffTable
                caption="Hifazati number (splash par chhorna aur crash: oopar jana bura)"
                rows={running.guards}
                nameA={GUIDE}
                nameB={RING}
                words={guideWord}
              />
              {road && (
                <>
                  <RoadTable
                    caption="Guide ka rasta: % guide mile hue phones mein se (24 ghante)"
                    arms={[
                      {
                        name: `${GUIDE} (${fmt(road.dealt)})`,
                        cells: road.steps,
                      },
                    ]}
                    keys={road.steps.map((s) => s.key)}
                    words={guideWord}
                  />
                  <p className={cx("small")}>
                    {`Guide kaise khatam hua (dikhe hue phones): ${Object.entries(
                      road.endings,
                    )
                      .map(([k, v]) => `${guideWord(k)} ${fmt(v)}`)
                      .join(" · ")}. App band hone ke waqt: ${
                      Object.entries(road.leavePhases)
                        .map(([k, v]) => `${k} ${fmt(v)}`)
                        .join(", ") || "—"
                    }. Jagah na hone se guide nahi dikha: ${fmt(road.noRoom)}.`}
                  </p>
                  <p className={cx("small")}>
                    {`Replay (rail ka gol dabaya): ${
                      Object.entries(road.replayRowsByStep)
                        .map(([k, v]) => `${k} ${fmt(v)}`)
                        .join(", ") || "koi nahi"
                    } rows · ${fmt(road.replayPhones)} phones · ${road.replaysPerShown ?? "—"} fi dikha hua phone. Tasveer par tap (uljhan ka nishan): ${
                      road.demoTapsPerShown ?? "—"
                    } fi phone. Start tak waqt: dekha ${secs(road.watchMs.p50)} (${secs(road.watchMs.p25)} – ${secs(road.watchMs.p75)}, n ${fmt(road.watchMs.n)}), chala ${secs(
                      road.activeMs.p50,
                    )}. Start ke waqt ad: ${
                      Object.entries(road.adStateAtStart)
                        .map(([k, v]) => `${k} ${fmt(v)}`)
                        .join(", ") || "—"
                    }.`}
                  </p>
                </>
              )}
              <p className={cx("small")}>
                {running.armGuards
                  .map(
                    (a) =>
                      `${a.arm === "guide" ? GUIDE : RING}: splash ad impressions fi phone ${a.splashImpressionsPerPhone ?? "—"}, splash ad ka timeout ${
                        a.splashTimeoutShare == null
                          ? "—"
                          : pct(a.splashTimeoutShare)
                      } (${fmt(a.splashDecisions)} faisle), splash par waqt median ${secs(a.timeOnSplash.p50)}`,
                  )
                  .join(" · ")}
                {` · ${running.money
                  .map(
                    (m) =>
                      `${m.key === "usd_24h" ? "kamai 24 ghante" : "kamai 7 din"} ${usd(m.a)} vs ${usd(m.b)} fi 1,000 (n ${fmt(m.phonesA)} · ${fmt(m.phonesB)}), farq ${m.diff == null ? "—" : `${sg(m.diff, 2)} $`}`,
                  )
                  .join(" · ")}`}
              </p>
            </>
          )}
          <div className={cx("foot")}>
            <b>Switch (0258):</b> <code>splash_howto_enabled</code> = false (aaj
            ka splash) aur <code>splash_howto_percent</code> (0 se 100). Pehli
            baar khulne wale phone ke paas fetched value nahi hoti, is liye un
            ke liye asal switch build hai.
            <ul>
              {(data?.leftOut ?? []).map((k) => (
                <li key={k}>{GUIDE_LEFT_OUT[k] ?? k}</li>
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

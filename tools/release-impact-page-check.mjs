#!/usr/bin/env node
/**
 * The page leg of the Release Impact data-travel test (decision 0141 harness): a real Chrome signs in through the
 * panel's own login page, opens /release-impact, and checks that what the page prints is what the endpoint answered,
 * on desktop and at phone width (390 px). Screenshots go to the folder given.
 *
 * Needs: the branch backend on :18085 (ops/harness/release-impact/run.sh <jar> keep, in invotick-apis), this panel on
 * :3000 built with NEXT_PUBLIC_API_BASE_URL=http://localhost:18085.
 *
 * Run: node tools/release-impact-page-check.mjs <admin email> <password file> <screenshot folder>
 * Output is ASCII only.
 */
import { readFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const [email, pwFile, outDir] = process.argv.slice(2);
if (!email || !pwFile || !outDir) {
  console.log('usage: release-impact-page-check.mjs <email> <password file> <screenshot folder>');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const password = readFileSync(pwFile, 'utf8').trim();
const PANEL = 'http://localhost:3000';
const API = 'http://localhost:18085';

let failed = 0;
const ok = (name, cond, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
};

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${PANEL}/login`, { waitUntil: 'networkidle0' });
  await page.type('input[type="email"]', email);
  await page.type('input[type="password"]', password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => null), page.click('button[type="submit"]')]);

  // The endpoint's own answer for the page's default range, read with the page's own token.
  const token = await page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const v = localStorage.getItem(localStorage.key(i)) || '';
      if (v.split('.').length === 3 && v.length > 100) return v;
    }
    return null;
  });
  ok('signed in through the login page', Boolean(token));

  await page.goto(`${PANEL}/release-impact`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.body.innerText.includes('Releases ki timeline') || document.body.innerText.includes('HISAAB NAHI'), { timeout: 90000 });
  // The glance layer, read while every fold is still closed: a verdict chip, big numbers with n, one fold, and not a wall of text.
  const glance = await page.evaluate(() =>
    ['ri-sec', 'ri-second', 'ri-signup', 'ri-gate', 'ri-forms', 'ri-ledgers', 'ri-ads', 'ri-onboarding', 'ri-splash', 'ri-guide', 'ri-splash-tests'].map((id) => {
      const sec = document.getElementById(id)?.closest('section');
      return { id, text: sec ? sec.innerText : null, fold: sec ? [...sec.querySelectorAll('details')].some((d) => d.textContent.includes('Ye numbers kaise gine gaye')) : false };
    }),
  );
  for (const g of glance) {
    ok(`${g.id}: section present`, g.text != null);
    if (g.text == null) continue;
    ok(`${g.id}: a verdict chip in plain Urdu`, /RAKHEIN|SUDHAAREIN|WAPAS LEIN|INTEZAR|ROKEIN|ABHI NAHI|ABHI SHURU NAHI/.test(g.text));
    ok(`${g.id}: the "Ye numbers kaise gine gaye" fold exists`, g.fold);
    const words = g.text.split(/\s+/).filter(Boolean).length;
    ok(`${g.id}: the closed section reads at a glance`, words <= 450, `(${words} words)`);
    if (!/ABHI SHURU NAHI/.test(g.text)) ok(`${g.id}: big numbers carry their n`, /\bn \d/.test(g.text));
  }
  // Since 2026-12-01 each section shows a verdict chip and big numbers; the sentences and tables sit in its "Ye numbers kaise gine gaye" fold.
  // Open every fold first: the page must still print everything the endpoint answered.
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const text = await page.evaluate(() => document.body.innerText);

  const res = await fetch(`${API}/v1/webpanel/release-impact?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  ok('endpoint answers 200', res.status === 200, `(HTTP ${res.status})`);
  const data = (await res.json()).data;

  ok('sidebar has the entry after A/B Tests', /A\/B Tests\s*\n\s*Release Impact/.test(text));
  ok('timeline card', text.includes('Releases ki timeline'));
  ok('scorecard card', text.includes('Hifazati numbers: har release ke wahi aath'));
  ok('four goals in the scorecard', /chaar maqsad/i.test(text));
  ok('section title', text.includes(`${data.section.currentName} (${data.section.current}) bamuqabla ${data.section.previousName} (${data.section.previous})`));
  const g1 = data.section.kpis.find((k) => k.id === 'g1_24h');
  ok('G1 row n as the endpoint says', text.includes(`n ${g1.a.n.toLocaleString('en-US')} / ${g1.b.n.toLocaleString('en-US')}`), `(n ${g1.a.n} / ${g1.b.n})`);
  ok('our own phones counted in the header', text.includes(`${data.section.excluded.cohortPhones} naye aur ${data.section.excluded.activePhones} active hamare apne phones nikale`));
  ok('Play rows say source baqi, no number', text.includes('Play ka source baqi'));
  ok('balance first opens as the endpoint says', text.includes(`${data.section.balance.a.toLocaleString('en-US')} / ${(data.section.balance.a + data.section.balance.b).toLocaleString('en-US')} pehli baar khulne`));
  ok('no ad removal advice anywhere', !/ad hata/i.test(text.split("koi 'ad hata dein' ka mashwara nahi").join('')));

  // Round 2: the "Doosri invoice" section (decision 0227), in whichever state its own endpoint is in.
  const r2 = await fetch(`${API}/v1/webpanel/release-impact/second-invoice?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  ok('second-invoice endpoint answers 200', r2.status === 200, `(HTTP ${r2.status})`);
  const si = (await r2.json()).data;
  ok('second-invoice section on the page', text.includes('Doosri invoice: teen nudge, ek holdout'));
  ok('the closed "Doosri invoice" card is gone (the section replaced it)', !text.includes('1.5.4 abhi cut nahi hui. Nudges ke saath hi banega'));
  if (si.state === 'not_started') {
    ok('not started: the honest state, no number', text.includes('Is waqt mein kisi phone ko nudge ka guroh nahi mila') && text.includes('ABHI SHURU NAHI'));
    ok('not started: no per-arm table', !text.includes('Har nudge ke qadam'));
  } else {
    ok('running: the arms as the endpoint says', text.includes(`Guroh: ${si.holdout.on.toLocaleString('en-US')} nudge ke saath · ${si.holdout.off.toLocaleString('en-US')} control`));
    const k = si.kpis.find((x) => x.id === 'second_7d');
    ok('running: primary n as the endpoint says', text.includes(`n ${k.a.n.toLocaleString('en-US')} / ${k.b.n.toLocaleString('en-US')}`), `(n ${k.a.n} / ${k.b.n})`);
    ok('running: mechanism shown', text.includes('Har nudge ke qadam'));
  }
  ok(`second-invoice state seen: ${si.state}`, true);

  // Round 3: the "Signup at exit" section (decision 0232).
  const r3 = await fetch(`${API}/v1/webpanel/release-impact/signup-at-exit?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  ok('signup-at-exit endpoint answers 200', r3.status === 200, `(HTTP ${r3.status})`);
  const su = (await r3.json()).data;
  ok('signup-at-exit section on the page', text.includes('Signup at exit: dawat aur Account safety'));
  if (su.state === 'not_started') {
    ok('signup not started: the honest state, no number', text.includes('1.5.5 abhi ship nahi hui') && !text.includes('Dawat ke qadam'));
  } else {
    ok('signup running: the arms as the endpoint says', text.includes(`Guroh: ${su.population.invited.toLocaleString('en-US')} dawat · ${su.population.holdout.toLocaleString('en-US')} holdout`));
    ok('signup running: the steps shown', text.includes('Dawat ke qadam'));
  }
  ok(`signup-at-exit state seen: ${su.state}`, true);

  // Round 4: the "First invoice gate" section (decision 0233).
  const r4 = await fetch(`${API}/v1/webpanel/release-impact/first-invoice-gate?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  ok('first-invoice-gate endpoint answers 200', r4.status === 200, `(HTTP ${r4.status})`);
  const fg = (await r4.json()).data;
  ok('first-invoice-gate section on the page', text.includes('Pehli invoice ka gate: ad save ke baad dashboard par'));
  if (fg.state === 'not_started') {
    ok('gate not started: the honest state, no number', text.includes('Gate ka test abhi shuru nahi') && !text.includes('Aap se sawal:'));
  } else {
    ok('gate running: the arms as the endpoint says', text.includes(`Guroh: ${fg.population.move.toLocaleString('en-US')} move · ${fg.population.show.toLocaleString('en-US')} show`));
    ok('gate running: the price is printed as a question', text.includes('Aap se sawal:') && text.includes('Qeemat: har 1,000 naye phones par'));
  }
  ok('the page never tells the owner to remove the gate', !/gate hata dein|remove the gate/i.test(text));
  ok(`first-invoice-gate state seen: ${fg.state}`, true);

  // Round 5: the "First invoice forms" section (decision 0234).
  const r5 = await fetch(`${API}/v1/webpanel/release-impact/first-invoice-forms?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  ok('first-invoice-forms endpoint answers 200', r5.status === 200, `(HTTP ${r5.status})`);
  const ff = (await r5.json()).data;
  ok('first-invoice-forms section on the page', text.includes('Pehli invoice ke forms: tabs aur preview pehle'));
  if (ff.state === 'not_started') {
    ok('forms not started: the honest state, no number', text.includes('Forms ka test abhi shuru nahi') && !text.includes('Raasta: '));
  } else {
    const a = ff.population.forms.order_a ?? 0;
    ok('forms running: the arms as the endpoint says', a === 0 || text.includes(`Order A: item, business, client ${a.toLocaleString('en-US')}`));
    ok('forms running: each comparison is shown', ff.comparisons.every((c) => text.includes(c.key === 'preview_first' ? 'Preview pehle bamuqabla Aaj jaisa' : `bamuqabla Control (aaj ki teen sheets)`)));
    ok('forms running: the road is counted in phones', ff.funnels.length === 0 || text.includes('Raasta: '));
  }
  ok(`first-invoice-forms state seen: ${ff.state}`, true);

  // Round 6: the "Ledgers" section (decisions 0243, 0254): what the page prints is what the endpoint answered, per look, with n.
  const r6 = await fetch(`${API}/v1/webpanel/release-impact/ledgers?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  ok('ledgers endpoint answers 200', r6.status === 200, `(HTTP ${r6.status})`);
  const lg = (await r6.json()).data;
  ok('ledgers section on the page', text.includes('Ledgers: naya look aur purana look'));
  if (lg.state === 'not_started') {
    ok('ledgers not started: the honest state, no number', text.includes('Naya Ledgers look abhi kisi phone par nahi chala') && !text.includes('Qatar: list se statement tak'));
  } else {
    const f = (n) => n.toLocaleString('en-US');
    const lk = (id) => lg.kpis.find((x) => x.id === id);
    const p1 = lk('page_phone_share');
    ok('ledgers: both looks and their list phones in the key', text.includes(`Naya look (v2) · ${f(lg.population.listPhonesNew)} phones ne list kholi`) && text.includes(`Purana look (v1) · ${f(lg.population.listPhonesOld)} phones ne list kholi`));
    ok('ledgers: primary value per look, never pooled', text.includes(`${p1.a.value.toFixed(1)} %`) && text.includes(`${p1.b.value.toFixed(1)} %`), `(${p1.a.value} / ${p1.b.value})`);
    ok('ledgers: primary n of both looks', text.includes(`n ${f(p1.a.n)} · ${f(p1.b.n)}`));
    ok('ledgers: primary difference and interval in the table', text.includes(`+${p1.diff.toFixed(1)} pt`) && text.includes(`+${p1.lo.toFixed(1)} se +${p1.hi.toFixed(1)} pt`));
    const g = lk('statement_phone_share');
    ok('ledgers: the guardrail x / n of each look', text.includes(`${f(g.a.x)} / ${f(g.a.n)}`) && text.includes(`${f(g.b.x)} / ${f(g.b.n)}`), `(${g.a.x}/${g.a.n}, ${g.b.x}/${g.b.n})`);
    ok('ledgers: the unknown row is said and is not v1', text.includes(`nishan nahi ${f(lg.population.unknown)} (maloom nahi, v1 nahi)`));
    ok('ledgers: the new look controls are printed with their phones', lg.readings.every((r) => text.includes(`${f(r.x)} / ${f(r.n)}`)));
    ok('ledgers: the road of both looks', text.includes('Qatar: list se statement tak') && lg.funnelNew.length === 4 && lg.funnelOld.length === 4);
    ok('ledgers: the switch is named', text.includes('ledger_design_v2_enabled') && text.includes('ledger_design_v2_percent'));
    ok('ledgers: what is left out is written down', lg.leftOut.length > 0 && text.includes('Crash aur ANR: Play ka source baqi'));
    ok('ledgers: a verdict chip', /RAKHEIN|SUDHAAREIN|WAPAS LEIN|INTEZAR/.test(text));
  }
  ok('the ledgers section never tells the owner to remove an ad', !/ad hata dein|ad hata do/i.test(text));
  ok(`ledgers state seen: ${lg.state}`, true);

  // Round 7 (1.5.7): Ads SDK, Onboarding by arm, Splash instant start: what the page prints is what each endpoint answered.
  const get7 = async (path) => {
    const r = await fetch(`${API}/v1/webpanel/release-impact/${path}?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
    ok(`${path} endpoint answers 200`, r.status === 200, `(HTTP ${r.status})`);
    return (await r.json()).data;
  };
  const f7 = (n) => Math.round(n).toLocaleString('en-US');
  const ads = await get7('ads-sdk');
  ok('ads section on the page', text.includes('Ads SDK: purana (legacy) aur Next-Gen'));
  if (ads.state === 'not_started') {
    ok('ads not started: the honest state, no number', text.includes('Next-Gen (sdk=nextgen) ki koi ad row is waqt mein nahi aayi'));
  } else {
    const ao = ads.formats.find((x) => x.format === 'app_open' && x.arm === 'nextgen');
    const al = ads.formats.find((x) => x.format === 'app_open' && x.arm === 'legacy');
    ok('ads: App Open fill of both SDKs', text.includes(`${ao.fill.toFixed(1)} %`) && text.includes(`${al.fill.toFixed(1)} %`), `(${ao.fill} / ${al.fill})`);
    ok('ads: App Open own requests as n', text.includes(`n ${f7(ao.requestsOwn)} · ${f7(al.requestsOwn)}`));
    ok('ads: the verdict word matches the endpoint', text.includes({ HALT: 'ROKEIN', KEEP: 'RAKHEIN', WAIT: 'INTEZAR' }[ads.verdict]));
    ok('ads: every breached rule is named with Play Console', ads.rules.filter((r) => r.state === 'breach').every(() => text.includes('Halt rule toota:')) && (ads.verdict !== 'HALT' || text.includes('preloadEnabled')));
    ok('ads: SQL percentiles printed (p50 of App Open)', ao.sinceP50 == null || text.includes(`${(ao.sinceP50 / 1000).toFixed(1)} s`));
    ok('ads: money per 1,000 phone-days of both', ads.money.every((m) => m.usdPer1000PhoneDays == null || text.includes(`$${m.usdPer1000PhoneDays < 0.1 ? m.usdPer1000PhoneDays.toFixed(4) : m.usdPer1000PhoneDays.toFixed(2)}`)));
  }
  ok(`ads state seen: ${ads.state} ${ads.verdict}`, true);

  const ob = await get7('onboarding-arms');
  ok('onboarding section on the page', text.includes('Onboarding: har arm ka pehli invoice tak rasta'));
  if (ob.state === 'not_started') {
    ok('onboarding not started: the honest state', text.includes('Kisi naye phone ko arm nahi mila'));
  } else {
    const b = ob.builds.find((x) => x.comparisons.length > 0) ?? ob.builds[0];
    for (const c of b.comparisons) {
      const r = c.rows.find((x) => x.key === 'invoice_saved');
      ok(`onboarding: ${c.arm} vs control saved-invoice n`, text.includes(`n ${f7(r.a.n)} · ${f7(r.b.n)}`));
      ok(`onboarding: ${c.arm} x / n of the primary`, text.includes(`${f7(r.a.x)} / ${f7(r.a.n)}`) && text.includes(`${f7(r.b.x)} / ${f7(r.b.n)}`));
      if (r.status === 'thin') ok(`onboarding: ${c.arm} under the floor says data kam`, text.includes('data kam'));
    }
    ok('onboarding: business steps are not differenced', text.includes('arms mein milta nahi'));
    ok('onboarding: each build named, never pooled', ob.builds.length < 2 || text.includes('har build alag'));
  }
  ok(`onboarding state seen: ${ob.state}`, true);

  const sp = await get7('splash-instant');
  ok('splash section on the page', text.includes('Splash: foran shuru ka test'));
  if (sp.state === 'not_started') {
    ok('splash not started: the honest state', text.includes('Kisi naye phone ko splash ka arm nahi mila'));
  } else {
    const c = (sp.builds.find((x) => x.comparison) ?? sp.builds[0]).comparison;
    if (c) {
      const r = c.rows.find((x) => x.key === 'invoice_screen');
      ok('splash: invoice screen share of both arms', text.includes(`${r.a.share.toFixed(1)} %`) && text.includes(`${r.b.share.toFixed(1)} %`));
      const m = c.money.find((x) => x.key === 'usd_7d');
      ok('splash: the price is printed next to the drop-off', text.includes('Ad kamai fi 1,000 phone (7 din)') && text.includes(`n ${f7(m.phonesA)} · ${f7(m.phonesB)}`));
    }
    ok('splash: not_eligible is never compared', !text.includes('Test se bahar ke muqable'));
  }
  ok(`splash state seen: ${sp.state}`, true);
  const gd = await get7('splash-guide');
  ok('splash guide section on the page', text.includes('Splash guide: kaise kaam karta hai'));
  if (gd.state === 'not_started') {
    ok('splash guide not started: the honest state', text.includes('Kisi naye phone ko guide ya ring nahi mila'));
  } else {
    const pr = gd.rows.find((x) => x.key === 'invoice_24h');
    ok('splash guide: the primary n of both arms', text.includes(`n ${f7(pr.a.n)} · ${f7(pr.b.n)}`));
    ok('splash guide: the primary x / n in the table', text.includes(`${f7(pr.a.x)} / ${f7(pr.a.n)}`) && text.includes(`${f7(pr.b.x)} / ${f7(pr.b.n)}`));
    const lf = gd.guards.find((x) => x.key === 'left_on_splash');
    ok('splash guide: the leave-on-splash share of both arms, shown plainly', text.includes(`${lf.a.share.toFixed(1)} %`) && text.includes(`${lf.b.share.toFixed(1)} %`));
    if (gd.road) {
      ok('splash guide: every leave step printed with its phones', gd.road.leaves.every((l) => text.includes(`summary ${f7(l.fromSummary)} · nishan ${f7(l.fromStamp)}`)));
      ok('splash guide: Start rate x / n', text.includes(`n ${f7(gd.road.startRate.x)} / ${f7(gd.road.startRate.n)}`));
    }
    if (gd.breached) ok('splash guide: the switch is named on a breach', text.includes('splash_howto_enabled') && text.includes('splash_howto_percent'));
    if (gd.worse.length > 0) ok('splash guide: what is worse is said', text.includes('Kya bura hua:'));
  }
  ok(`splash guide state seen: ${gd.state}`, true);
  const st = await get7('splash-tests');
  ok('splash tests section on the page (0259)', text.includes('Splash guide: ad aur tareeqa (2 tests)'));
  if (st.state === 'running') {
    for (const t of st.tests) {
      const c = t.compares[0];
      const r = c?.rows.find((x) => x.key === 'invoice_24h');
      if (r && t.verdict !== 'BALANCE_BROKEN' && t.verdict !== 'INTEGRITY_BROKEN') {
        ok(`splash tests ${t.key}: the primary n of both arms`, text.includes(`n ${f7(r.a.n)} · ${f7(r.b.n)}`));
        ok(`splash tests ${t.key}: the first-invoice share of both arms`, text.includes(`${r.a.share.toFixed(1)} %`) && text.includes(`${r.b.share.toFixed(1)} %`));
      }
      ok(`splash tests ${t.key}: the switch is named`, text.includes(t.switch));
    }
    if (st.flows) {
      ok('splash tests: the three flows block is on top', text.includes('Teen raste: guide nahi vs auto guide vs manual guide'));
      for (const fl of st.flows.flows) ok(`splash tests flow ${fl.key}: phones and first invoice x / n printed`, text.includes(`${f7(fl.phones)} (`) && text.includes(`(${f7(fl.invoice24.x)} / ${f7(fl.invoice24.n)})`));
      if (!st.flows.balanceBroken) for (const c of st.flows.compares) if (c.verdict?.code === 'ROLL_BACK') ok(`splash tests flow ${c.key}: the switch on a roll back`, text.includes(`${c.switch} = 0`));
    }
    const ad = st.tests.find((t) => t.key === 'ad');
    if (ad && (ad.verdict === 'ITERATE' || ad.verdict === 'QUESTION')) ok('splash tests: the ad verdict is a question for the owner', text.includes('Kya aap ye qeemat dena chahte hain?'));
    if (ad) ok('splash tests: the 4-way grid prints its phones', ad.grid.every((g) => text.includes(`${f7(g.phones)} phones`)));
  } else {
    ok('splash tests not started: the honest state', text.includes('abhi data nahi'));
  }
  ok('no ad removal advice in the 1.5.7 sections', !/ad hata dein|ad hata do/i.test(text));
  await page.screenshot({ path: `${outDir}/release-impact-desktop.png`, fullPage: true });
  for (const id of ['ri-ads', 'ri-onboarding', 'ri-splash', 'ri-guide', 'ri-splash-tests']) {
    const el = await page.$(`#${id}`);
    if (el) await (await el.evaluateHandle((e) => e.closest('section'))).asElement().screenshot({ path: `${outDir}/${id}-desktop.png` });
  }
  await (await page.$('#ri-ledgers'))?.evaluate((el) => el.scrollIntoView());
  await (await page.$('#ri-ledgers'))?.evaluate((el) => el.closest('section').scrollIntoView());
  const ledgerEl = await page.$('#ri-ledgers');
  if (ledgerEl) await (await ledgerEl.evaluateHandle((el) => el.closest('section'))).asElement().screenshot({ path: `${outDir}/ledgers-section-desktop.png` });

  await page.setViewport({ width: 390, height: 844, isMobile: true });
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.body.innerText.includes('Releases ki timeline'), { timeout: 90000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok('phone: no sideways page scroll', overflow <= 1, `(${overflow}px)`);
  const listShown = await page.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((d) => d.innerText.startsWith('Roz kitne phone kis version par (list shakal)') || d.innerText.includes('aaj ke phones'));
    return Boolean(el && el.offsetParent !== null);
  });
  ok('phone: the timeline is a list', listShown);
  await page.screenshot({ path: `${outDir}/release-impact-phone.png`, fullPage: true });
  const ledgerPhone = await page.$('#ri-ledgers');
  if (ledgerPhone) await (await ledgerPhone.evaluateHandle((el) => el.closest('section'))).asElement().screenshot({ path: `${outDir}/ledgers-section-phone.png` });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const overflowOpen = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok('phone: no sideways page scroll with every fold open', overflowOpen <= 1, `(${overflowOpen}px)`);
  for (const id of ['ri-ads', 'ri-onboarding', 'ri-splash', 'ri-guide', 'ri-splash-tests']) {
    const el = await page.$(`#${id}`);
    if (el) await (await el.evaluateHandle((e) => e.closest('section'))).asElement().screenshot({ path: `${outDir}/${id}-phone.png` });
  }
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} page check(s) failed` : '\nall release-impact page checks passed');
process.exit(failed ? 1 : 0);

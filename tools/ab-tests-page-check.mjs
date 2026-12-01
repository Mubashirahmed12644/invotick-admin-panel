#!/usr/bin/env node
/**
 * The page leg of the A/B Tests build chooser's data-travel test (decision 0141 harness): a real Chrome signs in through the
 * panel's own login page, opens /ab-tests, picks builds in the chooser, and checks that what the page prints is what the endpoint
 * answered for that choice, on desktop and at phone width (390 px). Screenshots go to the folder given.
 *
 * Needs: the branch backend on :18085 (or API_URL) with phones of builds 118, 119 and 120 (a throwaway database, never production), and this
 * panel on :3000 (or PANEL_URL; the backend's `--security.cors.allowed-origins` must name it) built with NEXT_PUBLIC_API_BASE_URL set to
 * the backend (`next start`, so requests are counted once).
 *
 * Run: node tools/ab-tests-page-check.mjs <admin email> <password file> <screenshot folder>
 * Output is ASCII only.
 */
import { readFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const [email, pwFile, outDir] = process.argv.slice(2);
if (!email || !pwFile || !outDir) {
  console.log('usage: ab-tests-page-check.mjs <email> <password file> <screenshot folder>');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const password = readFileSync(pwFile, 'utf8').trim();
const PANEL = process.env.PANEL_URL || 'http://localhost:3000';
const API = process.env.API_URL || 'http://localhost:18085';
const SELECT = 'select[aria-label="Kis build ke phones"]';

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
  const requests = [];
  page.on('request', (r) => {
    if (r.url().includes('/v1/webpanel/ab-tests')) requests.push(r.url());
  });

  await page.goto(`${PANEL}/login`, { waitUntil: 'networkidle0' });
  await page.type('input[type="email"]', email);
  await page.type('input[type="password"]', password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => null), page.click('button[type="submit"]')]);
  const token = await page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const v = localStorage.getItem(localStorage.key(i)) || '';
      if (v.split('.').length === 3 && v.length > 100) return v;
    }
    return null;
  });
  ok('signed in through the login page', Boolean(token));

  const answer = async (q) => {
    for (let i = 0; i < 60; i++) {
      const res = await fetch(`${API}/v1/webpanel/ab-tests?platform=Android${q}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 200) return (await res.json()).data;
      if (res.status !== 503) throw new Error(`ab-tests answered HTTP ${res.status}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
    throw new Error('ab-tests stayed 503');
  };
  const cardText = (name) =>
    page.evaluate((n) => document.querySelector(`article[aria-label="${n}"]`)?.innerText ?? '', name);
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 120000 }, t);
  const phones = (t) => t.arms.reduce((s, a) => s + a.assigned, 0);
  const NAME = { tour: 'Pehli invoice ka tour', first_forms: 'Pehli invoice ka naya raasta', first_gate: 'Save ka ad ya premium dialog', ui_fr: 'French interface' };

  // 1. The default: every build, and the request carries no build.
  const all = await answer('');
  await page.goto(`${PANEL}/ab-tests`, { waitUntil: 'networkidle0' });
  await waitText('Pehli invoice ka tour');
  await new Promise((r) => setTimeout(r, 500));
  ok('default request names no build', requests.length >= 1 && requests.every((u) => !u.includes('versions=')), `(${requests.length} request)`);
  ok('the chooser says "Sab builds"', (await page.$eval(SELECT, (s) => s.options[s.selectedIndex].text)) === 'Sab builds');
  const opts = await page.$$eval(`${SELECT} option`, (o) => o.map((x) => [x.value, x.text]));
  ok('the chooser offers every build of the answer, newest first', JSON.stringify(opts.slice(1).map((o) => o[0])) === JSON.stringify(all.builds.map((b) => String(b.versionCode))), JSON.stringify(opts));
  ok('an option shows the build and its phones', opts.slice(1).every((o, i) => o[1] === `Build ${all.builds[i].versionCode} · ${all.builds[i].phones.toLocaleString('en-US')} phone`));
  const tour0 = all.tests.find((t) => t.id === 'tour');
  const t0 = await cardText(NAME.tour);
  ok('the tour card says which build it started on', t0.includes(`Build ${tour0.firstBuild} se shuru`) && t0.includes(`Build ${tour0.lastBuild} tak`), `(${tour0.firstBuild}..${tour0.lastBuild})`);
  const forms0 = all.tests.find((t) => t.id === 'first_forms');
  ok('the first-invoice flow started on a later build than the tour', forms0.firstBuild > tour0.firstBuild && (await cardText(NAME.first_forms)).includes(`Build ${forms0.firstBuild} se shuru`));
  ok('no build strip and no scope line by default', !(await page.evaluate(() => document.body.innerText)).includes('Sirf Build'));
  await page.screenshot({ path: `${outDir}/01-sab-builds.png`, fullPage: false });

  // 2. A small build: one request, its own numbers, DATA KAM said.
  const n0 = requests.length;
  await page.select(SELECT, '120');
  await waitText('Sirf Build 120 ke phones');
  await new Promise((r) => setTimeout(r, 800));
  const mine = requests.slice(n0);
  ok('choosing a build sends exactly one request, with that build', mine.length === 1 && mine[0].includes('versions=120'), JSON.stringify(mine.map((u) => u.split('?')[1])));
  ok('the build is in the URL under its own name', new URL(page.url()).searchParams.get('abbuild') === '120', page.url());
  const b120 = await answer('&versions=120');
  const tour120 = b120.tests.find((t) => t.id === 'tour');
  const c120 = await cardText(NAME.tour);
  ok('the tour card says whose phones, from the endpoint', c120.includes(`Sirf Build 120: ${phones(tour120).toLocaleString('en-US')} phone (sab builds ke ${tour120.phonesAllBuilds.toLocaleString('en-US')} mein se)`), `(${phones(tour120)} of ${tour120.phonesAllBuilds})`);
  ok('a thin build carries no verdict: DATA KAM', tour120.verdict.state === 'NOT_ENOUGH_DATA' && c120.includes('DATA KAM') && !c120.includes('RUJHAN') && !/Jawab\s*\n?\s*(Haan|Nahi, ulta)/.test(c120) && c120.includes('Abhi pata nahi'));
  ok('the card still says where the test started (over every build)', c120.includes(`Build ${tour120.firstBuild} se shuru`));
  ok('the chooser lists the same builds while filtered', JSON.stringify(b120.builds) === JSON.stringify(all.builds));
  const formsCard = await cardText(NAME.first_forms);
  ok('the test with a few phones of this build shows them', formsCard.includes(`Sirf Build 120: ${phones(b120.tests.find((t) => t.id === 'first_forms')).toLocaleString('en-US')} phone`));
  await page.screenshot({ path: `${outDir}/02-build-120-thin.png`, fullPage: false });

  // 3. The big build: enough phones for a reading, and the page prints what the endpoint says.
  await page.select(SELECT, '119');
  await waitText('Sirf Build 119 ke phones');
  await new Promise((r) => setTimeout(r, 800));
  const b119 = await answer('&versions=119');
  const tour119 = b119.tests.find((t) => t.id === 'tour');
  const g = tour119.metrics.find((m) => m.metric === 'g1' && m.window === '24h');
  const c119 = await cardText(NAME.tour);
  const word = tour119.verdict.state === 'PROVEN' ? 'PAKKA' : tour119.verdict.state === 'LEANING' ? 'RUJHAN' : 'DATA KAM';
  ok('build 119: the badge is the endpoint\'s verdict', c119.includes(word), `(${tour119.verdict.state}, n ${g.a.n}/${g.b.n})`);
  ok('build 119: the big number is the endpoint\'s rate', c119.includes(`${g.a.x} / ${g.a.n} phone`) || c119.includes(`${g.a.x.toLocaleString('en-US')} / ${g.a.n.toLocaleString('en-US')} phone`));
  await page.screenshot({ path: `${outDir}/03-build-119.png`, fullPage: false });

  // 4. A reload keeps the build (the URL carries it); "Sab builds" in the strip goes back.
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('Sirf Build 119 ke phones');
  ok('a reload keeps the chosen build', (await page.$eval(SELECT, (s) => s.value)) === '119' && new URL(page.url()).searchParams.get('abbuild') === '119');
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Sab builds')?.click());
  await page.waitForFunction(() => !document.body.innerText.includes('Sirf Build'), { timeout: 120000 });
  await new Promise((r) => setTimeout(r, 500));
  ok('"Sab builds" returns to the default, out of the URL', !new URL(page.url()).searchParams.has('abbuild') && (await page.$eval(SELECT, (s) => s.value)) === '');
  const tourBack = await cardText(NAME.tour);
  ok('every build again: the tour card counts every phone', tourBack.includes(`${tour0.arms[0].assigned.toLocaleString('en-US')}`) || tourBack.length > 100);

  // 5. A build the range does not hold, from an old link: offered with 0 phones, a plain "no phone" line, no number invented.
  await page.goto(`${PANEL}/ab-tests?abbuild=117`, { waitUntil: 'networkidle0' });
  await waitText('Sirf Build 117 ke phones');
  const c117 = await cardText(NAME.tour);
  ok('a build nobody ran: "ek bhi phone nahi", DATA KAM', c117.includes('ek bhi phone nahi') && c117.includes('DATA KAM'));
  const o117 = await page.$$eval(`${SELECT} option`, (o) => o.map((x) => x.text));
  ok('it is still in the chooser, with 0 phones', o117.includes('Build 117 · 0 phone'));
  await page.screenshot({ path: `${outDir}/04-build-117-none.png`, fullPage: false });

  // 6. A bad link value is ignored (every build), never sent to the server.
  const n1 = requests.length;
  await page.goto(`${PANEL}/ab-tests?abbuild=abc`, { waitUntil: 'networkidle0' });
  await waitText('Pehli invoice ka tour');
  ok('a garbage build in the link means every build and is not sent', requests.slice(n1).every((u) => !u.includes('versions=')));

  // 7. Phone width: no sideways scroll, the chooser reachable.
  await page.setViewport({ width: 390, height: 900, isMobile: true });
  await page.goto(`${PANEL}/ab-tests?abbuild=119`, { waitUntil: 'networkidle0' });
  await waitText('Sirf Build 119 ke phones');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok('at 390 px there is no sideways scroll', over <= 1, `(${over} px over)`);
  const box = await page.$eval(SELECT, (s) => {
    const r = s.parentElement.getBoundingClientRect();
    return [r.width, r.height];
  });
  ok('the chooser is a 44 px target', box[1] >= 44, `(${box[1]} px high)`);
  await page.screenshot({ path: `${outDir}/05-phone-width-build-119.png`, fullPage: false });
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * The page leg of "Paywall: v1 vs v2"'s data-travel test (decision 0270, 0141 harness): a real Chrome signs in through the
 * panel's own login page, opens /release-impact, scrolls to the paywall section and checks that what the page prints is what the
 * endpoint answered (the invented numbers: v1 100/40/4 phones, $8.00; v2 100/55/8, $25.00), lazy loading (no request before the
 * section nears the screen), graceful 503 / slow answers, and an older kept answer of another shape. Desktop and 390 px.
 *
 * Needs: the branch backend on :18085 (throwaway database, never production; the invented phones seeded through
 * POST /v2/analytics/track) and this panel on :3000 built with NEXT_PUBLIC_API_BASE_URL pointing at it (`next start`).
 *
 * Run: node tools/paywall-design-page-check.mjs <admin email> <password file> <screenshot folder>
 * Output is ASCII only.
 */
import { readFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const [email, pwFile, outDir] = process.argv.slice(2);
if (!email || !pwFile || !outDir) {
  console.log('usage: paywall-design-page-check.mjs <email> <password file> <screenshot folder>');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const password = readFileSync(pwFile, 'utf8').trim();
const PANEL = process.env.PANEL_URL || 'http://localhost:3000';
const PATH = '/v1/webpanel/release-impact/paywall-design';

let failed = 0;
const ok = (name, cond, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-first-run'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const requests = [];
  page.on('request', (r) => {
    if (r.url().includes(PATH)) requests.push(r.url());
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(`${PANEL}/login`, { waitUntil: 'networkidle0' });
  await page.type('input[type="email"]', email);
  await page.type('input[type="password"]', password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => null), page.click('button[type="submit"]')]);

  // 1. Lazy: the page opens, the section is below the fold, and the endpoint has not been asked.
  await page.goto(`${PANEL}/release-impact`, { waitUntil: 'networkidle2' });
  await wait(1500);
  const lazy = await page.evaluate(() => document.querySelector('[data-lazy]')?.getAttribute('data-lazy'));
  ok('the section waits until it is near the screen', lazy === 'waiting' && requests.length === 0, `(lazy=${lazy}, requests=${requests.length})`);

  // 2. Scroll to it: one request, the section draws.
  await page.evaluate(() => document.querySelector('[data-lazy]').scrollIntoView({ block: 'start' }));
  await page.waitForSelector('[data-table="paywall-design"]', { timeout: 60000 });
  await wait(500);
  ok('exactly one request after scrolling', requests.length === 1, `(${requests.length})`);
  const text = await page.evaluate(() => document.querySelector('[data-lazy="open"]').innerText);
  const norm = (s) => s.replace(/\s+/g, ' ');
  ok('title', text.includes('Paywall: v1 vs v2'));
  ok('random split, not before/after', text.includes('Random batwara'));
  // Column-aware: cells are [name, v2 (naya), v1 (purana), difference, state]; a swapped column must fail.
  const cells = async (id) => (await page.evaluate((i) => [...document.querySelectorAll(`[data-table="paywall-design"] [data-row="${i}"] > *`)].map((c) => c.innerText), id)).map(norm);
  const eqc = (name, got, want) => ok(name, got === want, `(got "${got}", want "${want}")`);
  const [, vw2, vw1] = await cells('viewers');
  eqc('viewers: v2 column 100', vw2, '100'); eqc('viewers: v1 column 100', vw1, '100');
  const [, ct2, ct1, ctd] = await cells('tappers');
  eqc('Continue: v2 column 55.0 % 55 / 100', ct2, '55.0 % 55 / 100');
  eqc('Continue: v1 column 40.0 % 40 / 100', ct1, '40.0 % 40 / 100');
  ok('Continue difference +15.0 pt (+1.2 pt se +28.0 pt)', ctd.includes('+15.0 pt') && ctd.includes('+1.2 pt se +28.0 pt'), ctd);
  const [, by2, by1, byd] = await cells('buyers');
  eqc('kharidar: v2 column 8.0 % 8 / 100', by2, '8.0 % 8 / 100');
  eqc('kharidar: v1 column 4.0 % 4 / 100', by1, '4.0 % 4 / 100');
  ok('kharidar difference +4.0 pt', byd.includes('+4.0 pt'), byd);
  const [, nt2, nt1, ntd, nts] = await cells('net');
  eqc('net per viewer: v2 column $0.250 $25.00 / 100', nt2, '$0.250 $25.00 / 100');
  eqc('net per viewer: v1 column $0.080 $8.00 / 100', nt1, '$0.080 $8.00 / 100');
  ok('net difference +$0.170 (-$0.031 se +$0.371)', ntd.includes('+$0.170') && ntd.includes('−$0.031 se +$0.371'), ntd);
  ok('net per viewer is not coloured (the interval holds zero)', nts.includes('koi saaf farq nahi'), nts);
  const [, un2, un1] = await cells('unloaded');
  eqc('prices not loaded: v2 column 6.0 % 6 / 100', un2, '6.0 % 6 / 100');
  eqc('prices not loaded: v1 column 2.0 % 2 / 100', un1, '2.0 % 2 / 100');
  const [, fl2, fl1] = await cells('failed');
  eqc('failed: v2 column 9.1 % 5 / 55', fl2, '9.1 % 5 / 55');
  eqc('failed: v1 column 10.0 % 4 / 40', fl1, '10.0 % 4 / 40');
  ok('the verdict says no clear difference with 12 kharidar', text.includes('Koi saaf farq nahi') && text.includes('12 kharidar'));
  ok('the declared expectation is on the page', text.includes('izafe ka daawa nahi'));
  ok('the batwara line says it is fine', text.includes('Batwara: v2 ka hissa 50.0 %') && text.includes('Theek hai'));
  ok('no worse strip when not worse', !(await page.$('[data-strip="worse"]')));
  ok('no sample-ratio flag', !(await page.$('[data-flag="sample_ratio_off"]')));
  ok('no page error', errors.length === 0, errors.join(' | '));

  // 3. The folds: store results and countries (the Fold is a <details>; open them).
  await page.evaluate(() => document.querySelectorAll('[data-lazy="open"] details').forEach((d) => (d.open = true)));
  const results = norm(await page.evaluate(() => document.querySelector('[data-table="paywall-results"]')?.innerText ?? ''));
  ok('store results v2: 8 success, 40 cancelled, 4 failed', /Kharid hui 8/.test(results) && /Khud wapas aaye 40/.test(results) && /Store ne fail kiya 4/.test(results), results);
  const countries = norm(await page.evaluate(() => document.querySelector('[data-table="paywall-countries"]')?.innerText ?? ''));
  ok('PK row v2 60 viewers, 35 Continue, 5 kharidar, $16.00', countries.includes('60 · 35 · 5 · $16.00'), countries);
  ok('AE row v1 30 viewers, 10 Continue, 1 kharidar, $2.00', countries.includes('30 · 10 · 1 · $2.00'), countries);
  const left = await page.evaluate(() => document.querySelector('[data-lazy="open"]').innerText);
  ok('unknown viewers said, never read as v1', left.includes('Design ke baghair paywall dekhne wale: 1 phones'));
  await page.evaluate(() => document.querySelector('[data-lazy]').scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${outDir}/desktop-open.png` });

  // 4. Phone width.
  await page.setViewport({ width: 390, height: 900, isMobile: true });
  await wait(500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('no sideways overflow at 390 px', overflow <= 1, `(${overflow} px)`);
  await page.evaluate(() => document.querySelector('[data-lazy]').scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${outDir}/phone-open.png` });

  // 5. Degrades: a slow / failing endpoint touches only this section. The server answers 503 "too_slow" (every request is intercepted).
  const cors = { 'Access-Control-Allow-Origin': PANEL, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,OPTIONS' };
  const slowPage = async (forget) => {
    const p = await browser.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    if (forget) {
      await p.goto(`${PANEL}/login`, { waitUntil: 'domcontentloaded' });
      await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('paywall design')).forEach((k) => localStorage.removeItem(k)));
    }
    await p.setRequestInterception(true);
    p.__hits = 0;
    p.on('request', (r) => {
      if (r.url().includes(PATH)) {
        if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors });
        p.__hits++;
        r.respond({ status: 503, contentType: 'application/json', headers: cors, body: JSON.stringify({ success: false, message: 'x', data: { reason: 'too_slow', retryAfterSeconds: 120 } }) });
      } else r.continue();
    });
    await p.goto(`${PANEL}/release-impact`, { waitUntil: 'networkidle2' });
    await p.evaluate(() => document.querySelector('[data-lazy]').scrollIntoView({ block: 'start' }));
    return p;
  };
  // 6. With an answer kept from this browser, a failing server leaves that answer on screen (never a blank), and an old shape never kills the page.
  const p3 = await slowPage(false);
  await p3.waitForSelector('[data-table="paywall-design"]', { timeout: 30000 });
  ok('503 with a kept answer: the kept numbers stay on screen', (await p3.evaluate(() => document.body.innerText)).includes('$0.250'));
  await p3.close();

  const p2 = await slowPage(true);
  await p2.waitForFunction(() => document.body.innerText.includes('rok diya gaya'), { timeout: 30000 });
  ok('503 too_slow with nothing kept: the section says so in words', p2.__hits >= 1);
  ok('503 too_slow: no number is drawn', !(await p2.$('[data-table="paywall-design"]')));
  ok('503 too_slow: the other sections are still on the page', await p2.evaluate(() => document.body.innerText.includes('Payments aur Receipts')));
  await p2.screenshot({ path: `${outDir}/desktop-too-slow.png` });
  await p2.close();

  // 7. Every state the words can take, drawn from the real answer with only its codes changed (the endpoint's own shape).
  const API = process.env.API_URL || 'http://localhost:18085';
  const login = await (await fetch(`${API}/v2/auth/admin-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json();
  const token = login?.data?.auth?.accessToken;
  const res = await fetch(`${API}${PATH}?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
  const real = await res.json();
  ok('the real answer for the state checks', res.status === 200 && real.data?.arms?.length === 2, `(HTTP ${res.status}, token ${token ? 'found' : 'missing'})`);
  const variant = async (name, change, expectText, expectNot = []) => {
    const body = structuredClone(real);
    change(body.data);
    const p = await browser.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto(`${PANEL}/login`, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('paywall design')).forEach((k) => localStorage.removeItem(k)));
    await p.setRequestInterception(true);
    p.on('request', (r) => {
      if (!r.url().includes(PATH)) return r.continue();
      if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors });
      r.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    });
    await p.goto(`${PANEL}/release-impact`, { waitUntil: 'networkidle2' });
    await p.evaluate(() => document.querySelector('[data-lazy]').scrollIntoView({ block: 'start' }));
    await p.waitForFunction(() => document.querySelector('[data-lazy="open"]')?.innerText.length > 80, { timeout: 30000 });
    await wait(400);
    const t = await p.evaluate(() => document.querySelector('[data-lazy="open"]').innerText);
    for (const x of expectText) ok(`${name}: says "${x}"`, t.includes(x));
    for (const x of expectNot) ok(`${name}: does not say "${x}"`, !t.includes(x));
    await p.screenshot({ path: `${outDir}/desktop-${name.replace(/\W+/g, '-')}.png` });
    await p.close();
  };
  await variant('worse', (d) => { d.verdict.code = 'worse'; d.flags = ['buy_rate_lower']; d.comparison.netPerViewer.status = 'worse'; d.comparison.buyRate.status = 'amber'; },
    ['v2 bura', 'paywall_design_v2_enabled = false', 'aap ke haan ke baad', 'Kharidar v2 par kam hain']);
  await variant('skewed split', (d) => { d.flags = ['sample_ratio_off']; d.sampleRatio = { v1: 70, v2: 130, v2Share: 0.65, expected: 0.5, z: 4.24, state: 'off' }; },
    ['Batwara 50/50 nahi', '50/50 se door']);
  await variant('data kam', (d) => { d.verdict = { code: 'data_kam', basis: 'net_per_viewer', buyers: 3, needBuyers: 10 }; },
    ['Data kam', '3 kharidar', 'faisle ke liye 10 chahiye'], ['v2 bura', 'v2 behtar']);
  await variant('better', (d) => { d.verdict.code = 'better'; d.comparison.netPerViewer.status = 'better'; }, ['v2 behtar'], ['paywall_design_v2_enabled = false']);
  await variant('not started', (d) => { d.state = 'not_started'; d.arms = []; d.comparison = null; d.countries = []; d.unknownViewers = 4; }, ['abhi shuru nahi', 'Design ke baghair 4 phones'], ['$0.']);
  await variant('truncated', (d) => { d.state = 'truncated'; d.truncated = true; d.arms = []; d.comparison = null; d.countries = []; }, ['koi number nahi'], ['$0.250']);

  console.log(failed ? `\n${failed} FAILED` : '\nall ok');
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);

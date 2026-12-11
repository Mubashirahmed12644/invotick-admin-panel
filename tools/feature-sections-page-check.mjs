#!/usr/bin/env node
/**
 * The page leg of the data-travel test for the feature sections of decision 0265: a real Chrome signs in through the
 * panel's login page, opens /release-impact and checks that every card and row the two endpoints answered is on the page
 * with its own value and counts, on a desktop and at phone width (390 px). Screenshots go to the folder given.
 *
 * Needs: the branch backend with round 11 seeded (invotick-apis: RI_ONLY_R11=1 ops/harness/release-impact/run.sh <jar>
 * keep) and this panel built with NEXT_PUBLIC_API_BASE_URL pointing at it.
 *
 * Run: node tools/feature-sections-page-check.mjs <admin email> <password file> <screenshot folder> [panel] [api]
 * Output is ASCII only.
 */
import { readFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const [email, pwFile, outDir, PANEL = 'http://localhost:3000', API = 'http://localhost:18085'] = process.argv.slice(2);
if (!email || !pwFile || !outDir) {
  console.log('usage: feature-sections-page-check.mjs <email> <password file> <screenshot folder> [panel] [api]');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const password = readFileSync(pwFile, 'utf8').trim();

let failed = 0;
let passed = 0;
const ok = (name, cond, detail = '') => {
  if (cond) passed++;
  else failed++;
  if (!cond) console.log(`FAIL ${name} ${detail}`);
};

const login = await fetch(`${API}/v2/auth/admin-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }).then((r) => r.json());
const token = login.data.auth.accessToken;
const answer = async (path) => {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${API}/v1/webpanel/release-impact/${path}?platform=Android`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 200) return (await r.json()).data;
    await new Promise((res) => setTimeout(res, 3000));
  }
  throw new Error(`${path} gave no answer`);
};

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-first-run'] });
try {
  for (const [label, width, height] of [['desktop', 1440, 1000], ['phone', 390, 844]]) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewport({ width, height });
    await page.goto(`${PANEL}/login`, { waitUntil: 'networkidle0' });
    await page.type('input[type="email"]', email);
    await page.type('input[type="password"]', password);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => null), page.click('button[type="submit"]')]);
    await page.goto(`${PANEL}/release-impact`, { waitUntil: 'networkidle2', timeout: 120000 });

    for (const [section, path] of [['receipts', 'receipts'], ['itemsRemarks', 'items-remarks']]) {
      const data = await answer(path);
      const root = `section[aria-labelledby="ri-${section}"]`;
      await page.waitForSelector(root, { timeout: 60000 });
      if (data.state === 'running') await page.waitForSelector(`${root} article[data-card]`, { timeout: 90000 });
      await page.$$eval(`${root} details`, (all) => all.forEach((d) => (d.open = true)));
      const cards = await page.$$eval(`${root} article[data-card]`, (all) =>
        all.map((a) => ({
          id: a.dataset.card,
          text: a.innerText,
          rows: [...a.querySelectorAll('tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')),
        })),
      );
      ok(`${label} ${section}: one card per answered card`, cards.length === data.cards.length, `${cards.length} vs ${data.cards.length}`);
      for (const want of data.cards) {
        const got = cards.find((c) => c.id === want.id);
        ok(`${label} ${want.id} is on the page`, Boolean(got));
        if (!got) continue;
        if (want.state === 'no_data') {
          ok(`${label} ${want.id}: no data says so and prints no row`, /abhi data nahi/i.test(got.text) && got.rows.length === 0);
          continue;
        }
        ok(`${label} ${want.id}: every row is drawn`, got.rows.length === want.rows.length, `${got.rows.length} vs ${want.rows.length}`);
        const num = (n) => n.toLocaleString('en-US');
        for (const row of want.rows) {
          const cell = row.a;
          if (!cell || !cell.n) continue;
          const value = cell.value == null ? null : `${cell.value.toFixed(1)} ${row.unit === 'seconds' ? 's' : '%'}`;
          const count = row.unit === 'seconds' ? `n ${num(cell.n)}` : `${num(cell.x)} / ${num(cell.n)}`;
          ok(`${label} ${want.id}.${row.id}: value and count`, got.rows.some((t) => t.includes(value) && t.includes(count)), `${value} ${count}`);
        }
        for (const id of want.breached) ok(`${label} ${want.id}: a broken row is announced`, /Toota:/.test(got.text), id);
        if (want.switchKey) ok(`${label} ${want.id}: names its switch`, got.text.includes(want.switchKey), want.switchKey);
        if (want.id === 'deleted_slips') {
          // Decision 0266: the declared lines are data the page shows, and the version is said, never a bare build number.
          ok(`${label} deleted_slips: the declared expectation is on the card`, got.text.includes('Umeed: Restore'), got.text.slice(0, 200));
          for (const r of want.rows) {
            if (r.atLeast != null) ok(`${label} deleted_slips.${r.id}: floor is shown`, got.rows.some((t) => t.includes(`umeed: \u2265 ${r.atLeast} %`)), String(r.atLeast));
            if (r.atMost != null) ok(`${label} deleted_slips.${r.id}: ceiling is shown`, got.rows.some((t) => t.includes(`had: \u2264 ${r.atMost} %`)), String(r.atMost));
          }
          ok(`${label} deleted_slips: says version 1.6.1, not a bare build`, got.text.includes('1.6.1 (125)'), got.text.slice(0, 300));
        }
        if (want.id === 'receipt_switches' || want.id === 'share_as_pdf') {
          // Decisions 0267 and 0268: the declared expectation is on the card, with the version and not a bare build.
          ok(`${label} ${want.id}: the declared expectation is on the card`, got.text.includes(want.id === 'share_as_pdf' ? 'Umeed: PDF' : 'Nigrani:'), got.text.slice(0, 200));
          ok(`${label} ${want.id}: says version 1.6.2, not a bare build`, got.text.includes('1.6.2 (126)'), got.text.slice(0, 300));
        }
      }
      const el = await page.$(root);
      await el.screenshot({ path: `${outDir}/${label}-${section}.png` });
      await page.$$eval(`${root} details`, (all) => all.forEach((d) => (d.open = false)));
      await el.screenshot({ path: `${outDir}/${label}-${section}-closed.png` });
      const wide = await page.$eval(root, (s) => [...s.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length);
      ok(`${label} ${section}: nothing runs off the screen`, wide === 0, `${wide} elements`);
    }
    ok(`${label}: no console errors`, errors.length === 0, errors.slice(0, 3).join(' | ').replace(/[^\x20-\x7e]/g, '?'));
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`${passed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);

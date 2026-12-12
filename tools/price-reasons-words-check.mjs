#!/usr/bin/env node
/**
 * Checks the sentences and number formats of "Why the paywall showed no price" (`features/billing-health/priceReasonWords.ts`,
 * decision 0270) against INVENTED numbers with a known answer: the same set the backend's `PaywallPriceReportTest` counts by
 * hand (146 paywall views, 144 report their plans, 34 with a plan unpriced, 5 of them from a build that does not say why).
 *
 * The backend sends codes and counts; every sentence the owner reads is written here. A share without its denominator, a
 * label that states a cause, or a small country shown as a percentage would read as a fact and be acted on.
 *
 * Run: `npm run check:price-reasons`
 */
import { REASON_WORDS, countryReasons, countryShare, fmtInt, headline, ofLine, reasonWords, unknownLine } from '../features/billing-health/priceReasonWords.ts';

let failures = 0;
const ok = (name) => console.log(`  ok   ${name}`);
const fail = (name, detail) => {
  failures++;
  console.log(`  FAIL ${name}`);
  if (detail) console.log(`       ${detail}`);
};
function eq(name, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(name);
  else fail(name, `expected ${JSON.stringify(expected)}\n              got ${JSON.stringify(actual)}`);
}

const r = {
  from: '2026-12-01T00:00:00Z', to: '2026-12-31T00:00:00Z',
  views: { all: 146, reported: 144, noPrice: 34, noPriceWithReason: 29, noPriceReasonNotRecorded: 5 },
  noPriceSharePercent: 23.6, phonesAll: 51, phonesWithNoPrice: 19,
  byReason: [
    { reason: 'product_not_returned', views: 12, sharePercent: 35.3, phones: 6 },
    { reason: 'store_error', views: 12, sharePercent: 35.3, phones: 5 },
    { reason: 'not_recorded', views: 5, sharePercent: 14.7, phones: 3 },
  ],
  byCountry: [
    { country: 'PK', reported: 85, noPrice: 25, sharePercent: 29.4, byReason: { store_error: 12, product_not_returned: 8, not_recorded: 5 }, enoughData: true },
    { country: 'SD', reported: 4, noPrice: 4, sharePercent: null, byReason: { product_not_returned: 4 }, enoughData: false },
  ],
  minViews: 10, truncated: false, note: '',
};

eq('headline carries the number, its denominator and the share', headline(r),
  '34 of 144 (23.6 %) paywall views had a plan with no price; 19 of 51 phones.');
eq('headline with nothing reporting plans', headline({ ...r, views: { ...r.views, reported: 0, noPrice: 0 } }),
  '146 paywall view(s), none from a build that reports its plans: nothing to read yet.');
eq('headline with no view at all', headline({ ...r, views: { all: 0, reported: 0, noPrice: 0, noPriceWithReason: 0, noPriceReasonNotRecorded: 0 } }),
  'No paywall view in this range.');
eq('the unknown reasons are said plainly', unknownLine(r),
  '5 of 34 no-price views come from a build that does not say why. They shrink as phones update.');
eq('no unknown line when every reason is recorded', unknownLine({ ...r, views: { ...r.views, noPriceReasonNotRecorded: 0 } }), null);
eq('a reason row: views of the no-price views', ofLine(12, 34, 35.3), '12 of 34 (35.3 %)');
eq('a share with no denominator is never a percentage', ofLine(0, 0, null), '0 of 0');
eq('an enough-data country shows its share', countryShare(r.byCountry[0], 10), '25 of 85 (29.4 %)');
eq('a small country shows counts and says so', countryShare(r.byCountry[1], 10), '4 of 4 (under 10 views: not enough data)');
eq('a country lists its reasons biggest first, in words', countryReasons(r.byCountry[0].byReason),
  'The store answered with an error: 12; The store answered and left the plan out: 8; Not recorded (an older build): 5');
eq('no reasons is a dash', countryReasons({}), '—');
eq('an unknown code keeps its name', reasonWords('unknown_17'), 'unknown_17');
eq('thousands separators', fmtInt(12345), '12,345');

// Every code the app can send has a sentence, and none states a cause (AGENTS-EVENTS 1.14).
const codes = ['billing_not_connected', 'store_error', 'product_not_returned', 'offer_missing', 'network', 'no_answer_yet', 'not_recorded'];
eq('every reason has a sentence', codes.filter((c) => !(c in REASON_WORDS)), []);
eq('no sentence says "because" or names a country', codes.filter((c) => /because|country|blocked/i.test(REASON_WORDS[c])), []);

console.log(failures ? `\n${failures} check(s) failed` : '\nall price-reason words checks passed');
process.exit(failures ? 1 : 0);

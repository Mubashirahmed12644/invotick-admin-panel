#!/usr/bin/env node
/**
 * Checks the sentences and number formats of "Paywall: v1 vs v2" (`features/release-impact/paywallDesign.ts`, decision 0270).
 * The backend sends codes and numbers; every sentence the owner reads is written in the panel, so a wrong sign, a missing
 * word for an outcome, or a "worse" that does not name the switch would read as a fact.
 *
 * Run: `npm run check:paywall-design`
 */
import {
  DATA_ROW_WORDS,
  FLAG_WORDS,
  OUTCOME_WORDS,
  PW_EXPECTATION,
  PW_LEFT_OUT,
  ROW_NAMES,
  pctText,
  ptText,
  ratioWords,
  signed,
  usd,
  usdSigned,
  verdictChip,
  worseStrip,
} from '../features/release-impact/paywallDesign.ts';

let failed = 0;
const eq = (name, got, want) => {
  if (got !== want) {
    failed++;
    console.log(`FAIL ${name}\n  got:  ${got}\n  want: ${want}`);
  } else console.log(`ok   ${name}`);
};
const yes = (name, cond) => eq(name, Boolean(cond), true);

const resp = (code, buyers = 12, ratio = { state: 'ok', v1: 100, v2: 100, v2Share: 0.5, expected: 0.5, z: 0 }) => ({
  switchKey: 'paywall_design_v2_enabled',
  verdict: { code, basis: 'net_per_viewer', buyers, needBuyers: 10 },
  sampleRatio: ratio,
});

eq('a real minus sign', signed(-4), '−4.0');
eq('plus', signed(2), '+2.0');
eq('points', ptText(-0.91), '−0.9 pt');
eq('dollars per viewer', usd(0.0832, 3), '$0.083');
eq('no dollar value', usd(null), '—');
eq('signed dollars', usdSigned(-0.031), '−$0.031');
eq('signed dollars plus', usdSigned(0.17), '+$0.170');
eq('percent', pctText(55), '55.0 %');
eq('no percent', pctText(null), '—');

// Every row, outcome and flag the backend can send has a name.
for (const id of ['viewers', 'tappers', 'buyers', 'net', 'unloaded', 'failed']) yes(`row ${id}`, ROW_NAMES[id]?.name && ROW_NAMES[id]?.mean);
for (const o of ['success', 'user_cancelled', 'failed', 'pending', 'already_owned', 'launch_failed']) yes(`outcome ${o}`, OUTCOME_WORDS[o]);
for (const f of ['continue_lower', 'buy_rate_lower', 'failed_higher', 'prices_unloaded_higher', 'sample_ratio_off']) yes(`flag ${f}`, FLAG_WORDS[f]);
for (const d of ['mixed_designs', 'outside_range_v1', 'outside_range_v2', 'outside_range_unknown', 'buyers_without_account']) yes(`data row ${d}`, DATA_ROW_WORDS[d]);

// The verdict chip: plain words, the n beside it, no verdict under ten buyers.
eq('data kam word', verdictChip(resp('data_kam', 3)).word, 'Data kam');
yes('data kam says how many and how many are needed', verdictChip(resp('data_kam', 3)).small.includes('3 kharidar') && verdictChip(resp('data_kam', 3)).small.includes('10'));
eq('data kam is never coloured', verdictChip(resp('data_kam', 3)).tone, 'thin');
eq('better is good', verdictChip(resp('better')).tone, 'good');
eq('worse is bad', verdictChip(resp('worse')).tone, 'bad');
eq('no clear is neutral', verdictChip(resp('no_clear')).tone, 'neu');
yes('no clear keeps v1', verdictChip(resp('no_clear')).small.includes('v1 rakhein'));

// When v2 is worse the panel names the switch, and says it is a revert, never a weaker paywall.
const w = worseStrip(resp('worse'));
yes('the switch is named', w.includes('paywall_design_v2_enabled = false'));
yes('after the owner says yes', w.includes('aap ke haan ke baad'));
yes('a revert, not a weaker paywall', w.includes('purana paywall wapas'));

// The sample ratio sentence.
yes('ratio ok', ratioWords(resp('no_clear')).includes('50.0 %') && ratioWords(resp('no_clear')).includes('Theek hai'));
yes('ratio off', ratioWords(resp('no_clear', 12, { state: 'off', v1: 70, v2: 130, v2Share: 0.65, expected: 0.5, z: 4.24 })).includes('50/50 se door'));
yes('ratio too few', ratioWords(resp('no_clear', 12, { state: 'too_few', v1: 10, v2: 20, v2Share: 0.6667, expected: 0.5, z: 1.8 })).includes('jaancha nahi gaya'));

// The wording rules: kharidar, never "buyer" in a sentence the owner reads; no build numbers; the expectation is honest.
const all = JSON.stringify([ROW_NAMES, OUTCOME_WORDS, FLAG_WORDS, DATA_ROW_WORDS, PW_LEFT_OUT, PW_EXPECTATION]);
yes('says kharidar', all.includes('Kharidar'));
yes('no bare build number', !/\bbuild \d+/i.test(all));
yes('the expectation admits no lift was declared', PW_EXPECTATION.includes('izafe ka daawa nahi'));
yes('the expectation holds the ten-buyer rule', PW_EXPECTATION.includes('10 kharidar'));
yes('ads are said to be untouched', PW_LEFT_OUT.some((t) => t.includes('ads ko nahi chhoota')));

console.log(failed ? `\n${failed} FAILED` : '\nall ok');
process.exit(failed ? 1 : 0);

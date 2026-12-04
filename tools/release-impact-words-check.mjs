#!/usr/bin/env node
/**
 * Checks the sentences and number formats of the Release Impact page (`features/release-impact/words.ts`, decisions
 * 0228 and 0229). The backend sends codes and numbers; every sentence the owner reads is written in the panel, so a
 * wrong sign, a missing row name or a recommendation that tells him to remove an ad would read as a fact.
 *
 * Run: `npm run check:release-impact`
 */
import {
  ROW_WORDS,
  breachWords,
  cellValue,
  diffText,
  intervalText,
  recommendationWords,
  resultLine,
  secondInvoiceResult,
  secondInvoiceRowWords,
  MECHANISM_WORDS,
  SIGNUP_MECHANISM_WORDS,
  signupResult,
  signupRowWords,
  sg,
  GATE_OUTCOME_WORDS,
  gatePriceSentence,
  gateRecommendationWords,
  gateResult,
  gateRowWords,
  FORMS_STEP_WORDS,
  formsRecommendationWords,
  formsResult,
  formsRowWords,
  msText,
  SHORT_LABEL,
  shortLabel,
  verdictChip,
  sectionChip,
  deltaTone,
  LEDGER_ROW_WORDS,
  LEDGER_READING_WORDS,
  LEDGER_FUNNEL_WORDS,
  LEDGER_LEFT_OUT,
  ledgerRecommendationWords,
  ledgerResult,
  adsVerdictChip,
  FORMS_ARM_WORDS,
  adsRuleState,
  ADS_RULE_WORDS,
  diffStatus,
  STEP_157_WORDS,
  LEFT_OUT_157,
  secs,
  GUIDE_WORDS,
  GUIDE_LEFT_OUT,
  SPLASH_TEST_ARM,
  SPLASH_TEST_LEFT_OUT,
  splashTestSentence,
  SPLASH_FLOW_WORDS,
  splashFlowChip,
  splashFlowSentence,
} from '../features/release-impact/words.ts';

let failed = 0;
const eq = (name, got, want) => {
  if (got !== want) {
    failed++;
    console.log(`FAIL ${name}\n  got:  ${got}\n  want: ${want}`);
  } else console.log(`ok   ${name}`);
};
const yes = (name, cond) => eq(name, Boolean(cond), true);

// Every row the backend sends (ReleaseImpactReport.kpis) has a name and a meaning.
const IDS = ['g1_24h', 'g1_7d', 'pdf_24h', 'active_days', 'real_action_7d', 'uninstall_play', 'gone_14d', 'return_2_7', 'return_d7',
  'return_d30', 'ltv_phone_day', 'ad_phone_day', 'paywall_net_viewer', 'anr', 'crash', 'errors_seen', 'sync_defects', 'splash_pass',
  'second_7d', 'second_7d_sharers', 'second_24h', 'first_share_24h', 'duplicate_number'];
for (const id of IDS) yes(`words for ${id}`, ROW_WORDS[id]?.name && ROW_WORDS[id]?.mean);

eq('a real minus sign', sg(-4), '−4.0');
eq('plus', sg(2), '+2.0');
const k = { diff: -4.0, lo: -7.1, hi: 0.0, diffUnit: 'pp' };
eq('difference in points', diffText(k), '−4.0 pt');
eq('interval in points', intervalText(k), '−7.1 se 0.0 pt');
eq('per 1,000', cellValue('per1000', { value: 18.18 }), '18.2 / 1,000');
eq('dollars per phone-day', cellValue('usd', { value: 0.0037 }), '$0.0037');
eq('no value', cellValue('percent', null), '—');

// The monetisation rule: a fall in ad money is a question, never "remove an ad".
const q = breachWords('question_owner');
yes('ad breach is a question for the owner', q.includes('faisla aap ka'));
yes('ad breach never proposes removing an ad', q.includes("koi 'ad hata dein' ka mashwara nahi"));
eq('a Remote Config switch is named', breachWords('exit_question_enabled'), 'Band karne ke liye: Remote Config exit_question_enabled = false.');
yes('no switch: halt the staged rollout', breachWords('halt_staged_rollout').includes('staged rollout rok dein'));

const base = (rec, kpis = []) => ({ section: { recommendation: rec, kpis, currentName: '1.5.3' } });
const iterate = recommendationWords(base({ code: 'ITERATE', at: '7d', rows: ['return_d7'], switches: [], days: null }));
yes('ITERATE is a question', iterate.title.includes('aap se sawal'));
yes('ITERATE never proposes removing an ad or paywall', iterate.body.includes('Koi ad ya paywall hataane ka mashwara nahi'));
const wait = recommendationWords(base({ code: 'WAIT', at: '7d', rows: ['g1_24h'], switches: [], days: 17 }));
yes('WAIT says how many days', wait.body.includes('takreeban 17 din aur'));
eq('no read date, no recommendation', recommendationWords(base(null)), null);

const line = resultLine(base(null, [
  { id: 'g1_24h', status: 'thin', a: { n: 60 }, b: { n: 60 } },
  { id: 'anr', status: 'pending' },
  { id: 'crash', status: 'pending' },
]), 'g1_24h');
eq('result line, thin and pending', line, 'koi toota nahi. ASLI invoice, 24 ghante mein: data kam (n 60 · 60). 2 ka source baqi (Play).');

// Round 2 (decision 0227).
for (const k of ['card_shown', 'card_pressed', 'card_copy_saved', 'repeat_opened', 'repeat_failed', 'optin_shown', 'optin_on',
  'permission_denied', 'reminder_shared', 'reminder_stopped', 'second_repeat_origin']) yes(`mechanism words for ${k}`, MECHANISM_WORDS[k]?.name);
yes('goal rows read from the first invoice', secondInvoiceRowWords('return_2_7').mean.includes('pehli invoice'));
eq('the holdout switch is 100, never false', breachWords('nudges_holdout_percent'), 'Band karne ke liye: Remote Config nudges_holdout_percent = 100 (sab phone control mein, teeno nudge band).');
const ns = secondInvoiceResult({ state: 'not_started', kpis: [] });
yes('not started says no number', ns.includes('koi number nahi') && !/[0-9]/.test(ns));

// Round 3 (decision 0232).
for (const id of ['signup_14d', 'signup_7d', 'signup_1d', 'exit_confirmed', 'invoices_per_phone', 'shared_14d', 'paywall_seen', 'premium_net_phone',
  'merge_failed', 'errors_seen_phones', 'gone_14d', 'active_days', 'return_d7_signed', 'return_d30_signed', 'ltv_phone_day', 'ad_phone_day']) {
  yes(`signup words for ${id}`, signupRowWords(id).name && signupRowWords(id).mean);
}
for (const k of ['invite_shown', 'signin_pressed', 'signin_done', 'work_joined', 'stay_pressed', 'exit_pressed', 'cancelled', 'error']) yes(`signup step ${k}`, SIGNUP_MECHANISM_WORDS[k]);
eq('the signup switch', breachWords('signup_exit_invite_enabled'), 'Band karne ke liye: Remote Config signup_exit_invite_enabled = false (exit dialog purana ho jata hai).');
const sn = signupResult({ state: 'not_started', kpis: [] });
yes('signup not started says no number', sn.includes('koi number nahi') && !/[0-9]/.test(sn));

// Round 4 (decision 0233): the price is a question, never a verdict, and nothing says "remove the gate".
for (const id of ['g1_24h', 'created_24h', 'g1_7d', 'created_7d', 'return_d2_7', 'return_d7', 'errors_seen_phones', 'paywall_seen_7d',
  'premium_door_7d', 'buyers_7d', 'active_days', 'gone_14d', 'return_d30', 'ltv_phone_7d']) {
  yes(`gate words for ${id}`, gateRowWords(id).name && gateRowWords(id).mean);
}
for (const k of ['shown', 'ad_watched', 'premium_tapped', 'dismissed', 'not_reached']) yes(`gate outcome ${k}`, GATE_OUTCOME_WORDS[k]);
eq('the gate switch is 0, never false', breachWords('first_invoice_gate_move_percent'),
  'Wapas karne ke liye: Remote Config first_invoice_gate_move_percent = 0 (dialog phir save se pehle; ad wahi rehta hai, band nahi hota).');
const price = { horizonDays: 7, phonesMove: 400, phonesShow: 1600, adPhonesMove: 400, adPhonesShow: 1600, usdPer1000Move: 20, usdPer1000Show: 30,
  usdDiffPer1000: -10, usdDiffLo: -11.1, usdDiffHi: -8.9, capUsd: 0.04, sharesPer1000Move: 150, sharesPer1000Show: 90, extraSharesPer1000: 60,
  extraSharesLo: 25, extraSharesHi: 100.5, movedSeen: 300, movedOwed: 400, thin: false };
const ps = gatePriceSentence(price);
eq('the price sentence', ps, 'Move wale guroh ne har 1,000 naye phones par pehle 7 din mein ad se $10.00 kam kamaya (hadd −$11.10 se −$8.90) aur 60.0 pehle share zyada paaye (hadd +25.0 se +100.5). Kya ye sauda aap ko qubool hai? Faisla aap ka.');
yes('the price is a question to the owner', ps.includes('?') && ps.includes('Faisla aap ka'));
yes('the price never says remove', !/hata|remove|band kar/i.test(ps));
yes('a thin price makes no sentence of meaning', gatePriceSentence({ ...price, thin: true }).startsWith('Qeemat abhi dhundli'));
const gr = (code, rows = ['g1_24h'], switches = []) => gateRecommendationWords({ recommendation: { code, at: '7d', rows, switches, days: 12 } });
yes('gate ITERATE is the owner question', gr('ITERATE').title.includes('aap se sawal') && gr('ITERATE').body.includes('faisla aap ka'));
yes('gate ITERATE never proposes removing an ad', gr('ITERATE').body.includes('koi ad ya paywall hataane ka mashwara nahi') && !gr('ITERATE').body.includes('KEEP'));
yes('gate ROLL_BACK names the key = 0', gr('ROLL_BACK', ['return_d7'], ['first_invoice_gate_move_percent']).body.includes('first_invoice_gate_move_percent = 0'));
yes('gate WAIT says the days', gr('WAIT').body.includes('takreeban 12 din aur'));
const gn = gateResult({ state: 'not_started', kpis: [] });
yes('gate not started says no number', gn.includes('koi number nahi') && !/[0-9]/.test(gn));

// Round 5 (decision 0234).
for (const id of ['g1_24h', 'created_24h', 'g1_7d', 'created_7d', 'time_to_invoice', 'return_d2_7', 'errors_seen_phones', 'paywall_seen_7d', 'buyers_7d',
  'active_days', 'gone_14d', 'return_d30', 'ltv_phone_7d']) yes(`forms words for ${id}`, formsRowWords(id).name && formsRowWords(id).mean);
for (const k of ['typed', 'create_pressed', 'completed', 'save_pressed', 'invoice_created', 'g1']) yes(`forms step ${k}`, FORMS_STEP_WORDS[k]);
eq('the forms switch goes back to control, never false', breachWords('first_forms_order'),
  'Band karne ke liye: Remote Config first_forms_order = control (jo phone abhi pehli invoice tak nahi pahunche, aaj ki sheets par wapas).');
eq('the post switch goes back to today', breachWords('first_invoice_post_arm'), 'Band karne ke liye: Remote Config first_invoice_post_arm = today (preview khud nahi khulta, aaj jaisa).');
const fr = (code, switches = []) => formsRecommendationWords({ recommendation: { code, at: '24h', rows: ['g1_24h'], switches, days: 9 } });
yes('forms ROLL_BACK names first_forms_order = control', fr('ROLL_BACK', ['first_forms_order']).body.includes('first_forms_order = control'));
yes('forms WAIT says the days', fr('WAIT').body.includes('takreeban 9 din aur'));
const red = formsResult({ kpis: [{ id: 'g1_24h', status: 'red', diff: -9, lo: -12.8, hi: -5.4, diffUnit: 'pp', a: { value: 3, n: 400 }, b: { value: 12, n: 400 } }] });
yes('a G1 fall past -2 points is said as a breach', red.includes('toot') && red.includes('−9.0 pt'));
eq('ms as seconds', msText(1050), '1.1 s');
eq('ms as minutes', msText(300000), '5.0 min');

// The glance layer (owner, 2026-12-01): the verdict chip is the recommendation in plain Urdu, and a breach always overrides.
const vc = (code, extra = {}) => verdictChip(code ? { code, at: '7d', days: 118, ...extra } : null, false);
eq('KEEP reads RAKHEIN', vc('KEEP').word, 'RAKHEIN');
eq('ITERATE reads SUDHAAREIN and says it is a question', vc('ITERATE').small.includes('aap se sawal') && vc('ITERATE').word, 'SUDHAAREIN');
eq('ROLL_BACK reads WAPAS LEIN', vc('ROLL_BACK').word, 'WAPAS LEIN');
eq('WAIT reads INTEZAR with the days', vc('WAIT').small, 'din 7 ki parhai · takreeban 118 din aur');
eq('WAIT over a year says so', vc('WAIT', { days: 500 }).small.includes('ek saal se zyada'), true);
eq('no recommendation is not a colour', vc(null).tone, 'thin');
eq('a breach overrides a KEEP', verdictChip({ code: 'KEEP', at: '7d', days: null }, true).word, 'WAPAS LEIN');
eq('a breach overrides a missing recommendation', verdictChip(null, true).tone, 'bad');
eq('not started says so', sectionChip('not_started', null, false).word, 'ABHI SHURU NAHI');
eq('only the backend status colours a difference: thin stays neutral', deltaTone('thin'), 'neu');
eq('red is bad', deltaTone('red'), 'bad');
eq('amber is warn', deltaTone('amber'), 'warn');
eq('better is good', deltaTone('better'), 'good');
// Every row a tile shows has a short name, and the long name is still there for the tooltip and the table.
for (const id of ['g1_24h', 'g1_7d', 'created_24h', 'second_7d', 'second_7d_sharers', 'first_share_24h', 'duplicate_number', 'ad_phone_day', 'return_2_7', 'return_d2_7',
  'errors_seen', 'splash_pass', 'signup_14d', 'exit_confirmed', 'shared_14d', 'gone_14d', 'time_to_invoice']) {
  yes(`short label for ${id}`, SHORT_LABEL[id] && SHORT_LABEL[id].length <= 40);
}
eq('an unknown row falls back to its long name', shortLabel('nothing_like_this'), 'nothing_like_this');

// Round 6, the Ledgers section (0243, 0254): every row, control and funnel step the backend sends has words; a breach names the switch
// and never an ad; absent design is "unknown", never v1; the not-started state writes no number.
for (const id of ['page_phone_share', 'pages_per_phone', 'statement_open_share', 'statement_phone_share', 'statement_taps_per_open', 'statement_failed', 'errors_ledger']) {
  yes(`ledger words for ${id}`, LEDGER_ROW_WORDS[id]?.name && LEDGER_ROW_WORDS[id]?.mean && SHORT_LABEL[id] && SHORT_LABEL[id].length <= 40);
}
for (const key of ['filter_used', 'sort_used', 'search_cleared', 'filter_cleared', 'period_opened', 'period_preset', 'period_custom', 'rows_switch', 'back_to_picture', 'zoom_in', 'statement_button']) {
  yes(`ledger control words for ${key}`, LEDGER_READING_WORDS[key]?.name && LEDGER_READING_WORDS[key]?.band);
}
for (const key of ['list_opened', 'page_opened', 'statement_opened', 'statement_tapped']) yes(`ledger funnel words for ${key}`, LEDGER_FUNNEL_WORDS[key]);
for (const key of ['crash_anr', 'uninstall', 'retention', 'ad_money', 'g1', 'statement_shared_result']) yes(`ledger left-out reason for ${key}`, LEDGER_LEFT_OUT[key]);
const lb = breachWords('ledger_design_v2_enabled');
yes('ledger breach names both Remote Config keys', lb.includes('ledger_design_v2_enabled = false') && lb.includes('ledger_design_v2_percent = 0'));
yes('ledger breach never proposes removing an ad', !/ad hata|ads hata/i.test(lb));
const lr = (code, rows, extra = {}) => ledgerRecommendationWords({ recommendation: { code, at: '7d', rows, switches: ['ledger_design_v2_enabled'], days: null }, plan: { weeksMore: 3 }, ...extra });
yes('ledger ROLL_BACK names the switch', lr('ROLL_BACK', ['statement_phone_share']).body.includes('ledger_design_v2_enabled = false'));
yes('ledger WAIT says the weeks', lr('WAIT', ['page_phone_share']).body.includes('takreeban 3 hafte aur'));
yes('ledger no clear difference says keep today\'s look', lr('ITERATE', ['page_phone_share']).title.includes('koi saaf farq nahi'));
yes('ledger ITERATE names the control', lr('ITERATE', ['rows_switch']).body.includes('Picture se Rows'));
yes('ledger ITERATE never proposes removing an ad', lr('ITERATE', ['rows_switch']).body.includes('Koi ad ya paywall hataane ka mashwara nahi'));
eq('ledger not started writes no number', ledgerResult({ state: 'not_started', kpis: [] }).includes('koi number nahi'), true);
const lres = ledgerResult({ state: 'running', kpis: [{ id: 'page_phone_share', status: 'better', diff: 15, lo: 3, hi: 26.4, diffUnit: 'pp', a: { value: 60, n: 150 }, b: { value: 45, n: 120 } }] });
yes('ledger result prints both shares with n, the difference and its interval', lres.includes('60.0 %') && lres.includes('45.0 %') && lres.includes('n 150 · 120') && lres.includes('+15.0 pt') && lres.includes('+3.0 se +26.4 pt'));
eq('a mean per phone prints without a unit', diffText({ diff: 0.62, lo: 0.34, hi: 0.89, diffUnit: 'count' }), '+0.62');
eq('a mean per phone interval', intervalText({ diff: 0.62, lo: 0.34, hi: 0.89, diffUnit: 'count' }), '+0.34 se +0.89');

// 1.5.7: Ads SDK, Onboarding by arm, Splash instant start.
eq('ads HALT is a stop word naming Play Console', adsVerdictChip('running', 'HALT', 'fill_app_open').word, 'ROKEIN');
yes('ads HALT small says Play Console', adsVerdictChip('running', 'HALT', 'x').small.includes('Play Console'));
eq('ads not started is not started', adsVerdictChip('not_started', 'WAIT', 'no_nextgen_rows').word, 'ABHI SHURU NAHI');
yes('ads under 72 h waits and says why', adsVerdictChip('running', 'WAIT', 'under_72h').small.includes('72 ghante'));
eq('ads KEEP is keep', adsVerdictChip('running', 'KEEP', 'clean').word, 'RAKHEIN');
for (const id of ['paid_rows', 'fill_app_open', 'fill_interstitial', 'fill_banner', 'impressions_per_phone_day', 'money_per_phone_day', 'play_vitals', 'splash_timeout', 'app_open_latency']) yes(`ads rule words for ${id}`, ADS_RULE_WORDS[id]?.name && ADS_RULE_WORDS[id]?.limit);
eq('a breached ads rule is red', adsRuleState('breach').cls, 'red');
eq('a thin difference is data kam, never a colour', diffStatus('thin').word, 'data kam');
eq('a not-comparable step says so', diffStatus('none').word, 'arms mein milta nahi');
for (const k of ['dealt', 'business_form', 'business_saved', 'client', 'item', 'invoice', 'invoice_saved', 'press_1', 'press_4', 'forms_completed', 'opened', 'first_screen', 'invoice_screen', 'return_day1', 'return_day7', 'g1_24h', 'g1_7d', 'crash_anr_7d', 'usd_24h', 'usd_7d']) yes(`step words for ${k}`, STEP_157_WORDS[k]);
for (const k of ['business_not_comparable', 'steps_1_to_3_given', 'invoice_rung_counts_press', 'ads_money_elsewhere', 'ios_not_dealt', 'play_vitals_manual', 'splash_seconds_not_exposed', 'not_eligible_not_compared', 'decision_pending', 'admob_money_truth', 'meta_tROAS', 'latency_rule_whole_range', 'ios_not_in_it', 'uninstall_play_only', 'money_by_format_elsewhere']) yes(`left-out words for ${k}`, LEFT_OUT_157[k]);
yes('the forms section names the inline arm (0252)', FORMS_ARM_WORDS?.inline);
for (const k of ['invoice_24h', 'invoice_7d', 'g1_24h', 'g1_7d', 'left_on_splash', 'return_day1', 'return_day7', 'crash_anr_7d', 'paywall_7d', 'dealt', 'shown', 'step_business', 'step_client', 'step_item', 'step_invoice', 'start_tapped', 'left_app', 'killed', 'stood_down', 'unknown']) yes(`splash guide words for ${k}`, GUIDE_WORDS[k]);
for (const k of ['killed_app_from_stamp', 'app_paused_left_out', 'play_vitals_manual', 'uninstall_play_only', 'ring_has_no_road', 'first_open_build_switch']) yes(`splash guide left-out words for ${k}`, GUIDE_LEFT_OUT[k]);
eq('milliseconds print as seconds', secs(1840), '1.8 s');
// 0259: the two splash tests. The ad test is always the owner's question; it never proposes removing an ad.
{
  const cmp = [{ rows: [{ key: 'invoice_24h', a: { share: 20 }, b: { share: 10 }, diff: 10, lo: 2.5, hi: 18 }], money: { diff: -11.57, lo: -12, hi: -11 } }];
  for (const v of ['ITERATE', 'QUESTION']) {
    const s = splashTestSentence({ key: 'ad', verdict: v, switch: 'splash_ad_hold_percent', compares: cmp });
    yes(`ad test ${v} is a question`, s.includes('?') && s.includes('Faisla aap ka hai'));
    yes(`ad test ${v} never proposes removing an ad`, !/ad hata|ads hata|remove/i.test(s));
    yes(`ad test ${v} prints the price with its sign`, s.includes('\u221211.57 $'));
  }
  const rb = splashTestSentence({ key: 'ad', verdict: 'ROLL_BACK', switch: 'splash_ad_hold_percent', compares: cmp });
  yes('ad test ROLL_BACK stops the hold (everyone sees the ad) and names the switch', rb.includes('splash_ad_hold_percent = 0') && rb.includes('sab ko ad'));
  yes('mode test ROLL_BACK names its switch', splashTestSentence({ key: 'mode', verdict: 'ROLL_BACK', switch: 'splash_howto_manual_percent', compares: cmp }).includes('splash_howto_manual_percent = 0'));
  yes('a broken deal says do not read', splashTestSentence({ key: 'ad', verdict: 'BALANCE_BROKEN', switch: 'x', compares: cmp }).includes('nateeja na parhein'));
  yes('no clear ad difference keeps show', splashTestSentence({ key: 'ad', verdict: 'CONTROL', switch: 'x', compares: cmp }).includes('Show (aaj wala) hi rakhein'));
  for (const k of ['hold', 'show', 'manual', 'auto']) yes(`splash test arm words for ${k}`, SPLASH_TEST_ARM[k]);
  // the three flows (owner 2026-12-04)
  for (const k of ['control', 'auto', 'manual']) yes(`flow words for ${k}`, SPLASH_FLOW_WORDS[k]);
  eq('a broken 50/25/25 split hides the flow verdict', splashFlowChip('auto', 'KEEP', true).word, 'ABHI NAHI');
  eq('a flow roll back reads WAPAS LEIN', splashFlowChip('manual', 'ROLL_BACK', false).word, 'WAPAS LEIN');
  const row = { a: { share: 14.4 }, b: { share: 5.9 }, diff: 8.5, lo: 3.9, hi: 13.5 };
  yes('a flow roll back names its switch', splashFlowSentence('manual', 'ROLL_BACK', 'splash_howto_manual_percent', row, null).includes('splash_howto_manual_percent = 0'));
  const it = splashFlowSentence('auto', 'ITERATE', 'splash_howto_percent', row, -3.2);
  yes('a flow money trade is a question and never proposes removing an ad', it.includes('?') && it.includes('Faisla aap ka hai') && !/ad hata|ads hata|remove/i.test(it));
  for (const k of ['interactions_not_computed', 'landing_resume_impressions_by_path', 'ad_clicks', 'uninstall_proxy', 'sync_failed', 'premium_views', 'time_to_first_tap_any', 'seven_day_rows', 'pill_no_before', 'play_vitals_manual', 'first_open_build_switch']) yes(`splash tests left-out words for ${k}`, SPLASH_TEST_LEFT_OUT[k]);
}

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\nall release-impact word checks passed');

/* review-rules-matrix.test.js — مصفوفة مستويات لكل قاعدة تحليل.
   الاختبار ده بيثبت عيوب مكتشفة في المراجعة، فبيفشل لحد ما تتصلح. مش بيعدّل أي كود.
   المستويات: (١) القاعدة لوحدها على أول قيمة بتشغّلها، (٢) الحدود — كل قيمة ممكنة للسؤال،
   (٣) المحور ناقص خالص، (٤) قائمة فاضية، (٥) عميل واقعي. */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const P = require('./_paths');
const UI = P.uiDir;

function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  const store = {};
  ctx.localStorage = { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}

const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js']);
const R = ctx.RakzaRules, E = ctx.RakzaEngine, L = ctx.RakzaLib;

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

/* فهرس الأسئلة */
const Q = {};
function addQ(list) { (list || []).forEach(function (q) { if (q && q.id) Q[q.id] = q; }); }
addQ(E.BANK); addQ(E.CONTEXT);
Object.keys(E.TYPE_QUESTIONS).forEach(function (k) { addQ(E.TYPE_QUESTIONS[k]); });
addQ(L.learnerQuestions());
const METRIC = { q_money_revenue: 'revenue', t_owner_rev: 'revenue', t_free_income: 'revenue', t_owner_active: 'clients', t_owner_capacity: 'clients', t_pre_paid: 'clients', q_team_count: 'sellers', t_small_reps: 'sellers', t_small_leads: 'leads' };

function optionsOf(id) {
  const q = Q[id];
  if (!q) return null;
  if (q.type === 'scale') return [1, 2, 3, 4, 5];
  if (q.type === 'multi') return (q.options || []).map(function (o) { return [o]; });
  return (q.options || []).slice();
}
function firstValue(cond) {
  if (cond.in) return cond.in[0];
  if (cond.bandLow || cond.bandHigh) { const l = E.bandLabels(cond.q); return l.length ? (cond.bandLow ? l[0] : l[l.length - 1]) : undefined; }
  if (cond.scaleLow) return 1;
  if (cond.scaleHigh) return 5;
  if (cond.multiMax) return [optionsOf(cond.q)[0]];
  if (cond.notEmpty) return optionsOf(cond.q)[0];
  return undefined;
}
function fires(answers) { return (R.analyze(answers, { at: '2026-12-12T00:00:00.000Z' }).fired || []).map(function (f) { return f.id; }); }
function warm() {
  Object.keys(E.TYPE_BANDS).forEach(function (t) {
    Object.keys(METRIC).forEach(function (qid) { E.registerBands(qid, E.bandsFor(METRIC[qid], t)); });
  });
}
warm();

/* ---------- ١. كل قاعدة بتشتغل لوحدها على أول قيمة ---------- */
const dead = [];
R.RULES.forEach(function (r) {
  const a = {};
  (r.when || []).forEach(function (c) { const v = firstValue(c); if (v !== undefined) a[c.q] = v; });
  if (fires(a).indexOf(r.id) < 0) dead.push(r.id);
});
ok(dead.length === 0, 'قواعد مش بتشتغل على تركيبة إجابات كاملة: ' + dead.join('، '));
console.log('  القواعد الحيّة: ' + (R.RULES.length - dead.length) + '/' + R.RULES.length);

/* ---------- ٢. كل قيمة في شرط لازم تكون اختيار موجود فعلاً ---------- */
const badValue = [];
R.RULES.forEach(function (r) {
  (r.when || []).forEach(function (c) {
    const q = Q[c.q];
    if (!q) { badValue.push(r.id + ': السؤال ' + c.q + ' مش في المكتبة'); return; }
    (c.in || []).forEach(function (v) { if ((q.options || []).indexOf(v) < 0) badValue.push(r.id + ': «' + v + '» مش اختيار في ' + c.q); });
  });
});
ok(badValue.length === 0, 'قيم في القواعد مش موجودة في اختيارات الأسئلة: ' + badValue.join(' | '));

/* ---------- ٣. الحدود: لكل قاعدة، جدول القيم اللي بتشغّل ولّي لأ ---------- */
let noBoundary = 0;
const boundaryNotes = [];
R.RULES.forEach(function (r) {
  let tested = 0;
  (r.when || []).forEach(function (cond) {
    const opts = optionsOf(cond.q);
    if (!opts) return;
    tested++;
    const hit = opts.filter(function (v) {
      const a = {};
      (r.when || []).forEach(function (cc) { if (cc.q !== cond.q) { const vv = firstValue(cc); if (vv !== undefined) a[cc.q] = vv; } });
      a[cond.q] = v;
      return fires(a).indexOf(r.id) >= 0;
    });
    /* الحد لازم يكون متصل: القيم اللي بتشغّل القاعدة لازم تكون أول كذا قيمة أو آخرها أو اللي في `in` */
    if (cond.in) {
      const want = cond.in.slice().sort().join('|'), got = hit.slice().sort().join('|');
      if (want !== got) boundaryNotes.push(r.id + ' على ' + cond.q + ': متوقع ' + want + ' وطلع ' + got);
    }
  });
  if (!tested) noBoundary++;
});
ok(noBoundary === 0, 'قواعد مالهاش أي شرط على سؤال موجود: ' + noBoundary);
ok(boundaryNotes.length === 0, 'حدود القواعد مش مطابقة لشرطها: ' + boundaryNotes.join(' | '));

/* ---------- ٤. المحور ناقص خالص: القاعدة مايصحّش تشتغل ---------- */
const onMissing = [];
R.RULES.forEach(function (r) {
  (r.when || []).forEach(function (cond) {
    const a = {};
    (r.when || []).forEach(function (cc) { if (cc.q !== cond.q) { const v = firstValue(cc); if (v !== undefined) a[cc.q] = v; } });
    if (fires(a).indexOf(r.id) >= 0) onMissing.push(r.id + ' من غير ' + cond.q);
  });
});
ok(onMissing.length === 0, 'قواعد بتشتغل وإجابة شرطها مش موجودة: ' + onMissing.join('، '));

/* ---------- ٥. قائمة فاضية = مفيش دليل، مش «قناة واحدة» ---------- */
const onEmpty = [];
R.RULES.forEach(function (r) {
  (r.when || []).forEach(function (cond) {
    if (!cond.multiMax) return;
    const a = {};
    (r.when || []).forEach(function (cc) { const v = firstValue(cc); if (v !== undefined) a[cc.q] = v; });
    a[cond.q] = [];
    if (fires(a).indexOf(r.id) >= 0) onEmpty.push(r.id + ' على ' + cond.q);
  });
});
ok(onEmpty.length === 0, 'قواعد بتشتغل على إجابة فاضية (قائمة من غير أي اختيار): ' + onEmpty.join('، '));

/* ---------- ٦. عميل واقعي: كل حكم لازم يبقى معاه دليل ---------- */
const realistic = {
  q_offer_what: 'خدمة', q_offer_price_vs: 'أغلى', q_offer_objection: 'بقلل السعر', q_offer_diff: 1, q_offer_sentence: 'بصعوبة',
  q_team_who: 'أنا لوحدي', q_team_level: 'مبتدئين', q_team_training: 'مرة', q_team_turnover: '١ – ٢', q_team_measure: 1,
  q_proc_channels: ['واتساب'], q_proc_followup_who: 'مفيش حد', q_proc_followup_when: 'لما العميل يرد', q_proc_win: '١ – ٢',
  q_proc_cycle: '١ – ٣ شهور', q_proc_drop: 'بعد عرض السعر', q_proc_file: 'لأ، كله في دماغي',
  q_prob_shape: 'بنقفل بسعر قليل', q_prob_stage: 'السعر', q_prob_impact: 5, q_prob_tried: 'تدريب',
  q_money_revenue: 'أقل من ١٠٠ ألف جنيه', q_money_target: 'الضعف', q_money_margin: 'أقل من ١٠٪', q_money_cac: 'لأ',
  q_buyer_who: 'مش واضح', q_buyer_delay: 'الثقة فينا', q_buyer_type: 'شركات', q_buyer_concentration: 'أكثر من ٥٠٪'
};
const A = R.analyze(realistic, { at: 'x' });
const noEv = A.fired.filter(function (f) { return !f.evidence || !f.evidence.length || f.evidence.some(function (e) { return e.value === undefined || e.value === null || String(e.value).trim() === ''; }); });
ok(noEv.length === 0, 'أحكام من غير دليل: ' + noEv.map(function (f) { return f.id; }).join('، '));
ok(A.verdicts.every(function (v) { return v.confidence >= 0 && v.confidence <= 3; }), 'ثقة برة المدى ٠–٣');

/* ---------- ٧. أسئلة بتتسأل ومالهاش أي أثر على حكم ---------- */
const ref = {};
R.RULES.forEach(function (r) { (r.when || []).forEach(function (c) { ref[c.q] = 1; }); });
const asked = ['q_offer_what', 'q_offer_price_vs', 'q_offer_objection', 'q_offer_diff', 'q_offer_sentence', 'q_offer_competitors',
  'q_team_who', 'q_team_count', 'q_team_level', 'q_team_training', 'q_team_turnover', 'q_team_measure',
  'q_proc_channels', 'q_proc_followup_who', 'q_proc_followup_when', 'q_proc_win', 'q_proc_cycle', 'q_proc_drop', 'q_proc_file',
  'q_prob_shape', 'q_prob_stage', 'q_prob_impact', 'q_prob_tried',
  'q_money_revenue', 'q_money_target', 'q_money_margin', 'q_money_cac',
  'q_buyer_who', 'q_buyer_delay', 'q_buyer_type', 'q_buyer_concentration',
  't_owner_rev', 't_owner_active', 't_owner_repeat', 't_owner_capacity', 't_owner_source',
  't_free_income', 't_free_concentration', 't_free_referral', 't_free_win', 't_free_collection',
  't_pre_paid', 't_pre_price', 't_pre_runway', 't_pre_channel', 't_pre_hours',
  't_small_leads', 't_small_win', 't_small_cycle', 't_small_reps', 't_small_turnover',
  't_large_coverage', 't_large_win', 't_large_cycle', 't_large_attainment', 't_large_ramp', 't_large_retention',
  'rank_ten'];
const useless = asked.filter(function (id) { return !ref[id] && !/^learn_/.test(id); });
ok(useless.length === 0, 'أسئلة بتتسأل في الفورم ومالهاش أي قاعدة تحكم عليها (' + useless.length + '): ' + useless.join('، '));

if (fail) { console.log('review-rules-matrix.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('review-rules-matrix.test.js: ' + pass + ' تحقق');

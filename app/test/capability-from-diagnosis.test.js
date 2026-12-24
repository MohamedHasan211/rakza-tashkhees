/* capability-from-diagnosis.test.js — المحوّل بين التشخيص والنواة الحسابية.
   المشكلة: النواة بتقرا سجل قياس، والتشخيص بيطلّع أحكام، ومفيش حاجة بتوصلهم —
   فالتقدير بيقف على «مفيش قياس» أو على رقم مكتوب بإيد. الاختبار ده بيثبت:
   ١) سجل كامل بإيد → ١٩ جلسة (زي ما كان قبل المحوّل).
   ٢) عميل مقاس بالكامل → ٠ جلسة.
   ٣) مفيش قياس ومفيش أحكام → رفض بسبب، مش رقم.
   ٤) أحكام من غير مرصد → صفوف noAngoff (مش صفر ومش افتراضي)، وavailable: 0 ظاهر.
   ٥) بند مرصد مستقل مربوط بمؤشر → السقف بيتحدد والصف يبقى محسوب.
   ٦) مدة الجلسة والتقسيم ماتغيّروش. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const UI = P.uiDir;
const ctx = { console: { log() {}, error() {}, warn() {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
['core.js', 'capability.js', 'engine.js', 'rules.js', 'training.js', 'claim.js'].forEach(function (f) {
  try { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); } catch (e) {}
});
const C = ctx.RakzaCore, CAP = ctx.RakzaCapability, TR = ctx.RakzaTraining, R = ctx.RakzaRules, E = ctx.RakzaEngine;

const A = { c_hours_week: 'أقل من ساعتين', c_session_len: '٦٠ دقيقة', c_deadline: 'أسبوعين',
  q_prob_shape: 'مفيش عملاء جدد', q_prob_stage: 'السعر', q_offer_price_vs: 'أرخص',
  q_proc_followup_when: 'لما العميل يرد', q_buyer_concentration: 'أكثر من ٥٠٪', q_team_measure: 1,
  t_owner_repeat: 'أقل من ١٠٪', t_owner_source: 'ترشيح', rank_ten: '١ — الأقل فيهم', client_type: 'owner' };
const an = R.analyze(A, { at: '2026-12-17T00:00:00Z' });

function fillAll(pt, pv) {
  const rec = CAP.empty();
  (C.CAPABILITIES || []).forEach(function (cap) {
    (C.INDICATORS[cap.id] || []).forEach(function (ind) { rec.points[ind.id] = pt; rec.p[ind.id] = pv; });
  });
  return rec;
}

/* ١) سجل مكتوب بإيد: ١٩ جلسة */
{
  const out = CAP.compute(fillAll(1, 4), { sessionMinutes: 60, weeklyHours: 2 });
  ok(out.totalSessions === 19, 'السجل الكامل: ' + out.totalSessions + ' جلسة بدل ١٩');
  ok((out.units || []).length === 6, 'السجل الكامل: وحدات ' + (out.units || []).length + ' بدل ٦');
}
/* ٢) عميل مقاس بالكامل: ٠ جلسة */
{
  const out = CAP.compute(fillAll(2, 4), { sessionMinutes: 60, weeklyHours: 2 });
  ok(out.totalSessions === 0, 'العميل المقاس بالكامل: ' + out.totalSessions + ' جلسة بدل ٠');
}
/* ٣) مفيش قياس ومفيش أحكام: رفض بسبب */
{
  const p = TR.buildPlan({ verdicts: [], dims: [] }, A, {});
  ok(p.totalSessions === null, 'من غير قياس: totalSessions = ' + p.totalSessions + ' — لازم null');
  /* السعر خارج الأداة بقرار ٢٤ ديسمبر: مفيش حقل سعر أصلًا */
  ok(!('price' in p) && !('priceReason' in p), 'من غير قياس: الخطة لسه فيها حقول سعر');
  ok(/no_measurement/.test(String(p.priceReason) + JSON.stringify(p.core && p.core.reason)), 'من غير قياس: السبب مش مكتوب: ' + p.priceReason);
}
/* ٤) أحكام من غير مرصد: noAngoff مش صفر، وavailable ظاهر */
{
  const rec = CAP.fromDiagnosis(an.verdicts, null, null);
  ok(rec.computedFrom === 'diagnosis', 'السجل مابيقولش إنه محسوب من التشخيص');
  ok(rec.marsad && rec.marsad.available === 0, 'غياب مرصد مش ظاهر: ' + JSON.stringify(rec.marsad));
  const pts = Object.keys(rec.points || {}).map(function (k) { return rec.points[k]; });
  const notNull = pts.filter(function (x) { return x !== null; });
  /* قاعدة ٢٤ ديسمبر: حكم المحور مابيديش نقطة للمؤشر. النقطة null، والإشارة بتتسجل موروثة. */
  ok(notNull.length === 0, 'حكم المحور لسه بيدّي نقاط مؤشرات: ' + JSON.stringify(pts.slice(0, 8)));
  const inh = Object.keys(rec.inherited || {}).filter(function (k) { return rec.inherited[k]; });
  ok(inh.length > 0, 'الإشارة الجاية من حكم المحور ضاعت بدل ما تتسجل موروثة');
  ok(pts.some(function (x) { return x === null; }), 'محور من غير حكم أخد نقطة بدل null: ' + JSON.stringify(pts.slice(0, 8)));
  const ps = Object.keys(rec.p || {}).map(function (k) { return rec.p[k]; });
  ok(ps.every(function (x) { return x === null; }), 'فيه سقف من غير بند مرصد: ' + JSON.stringify(ps.slice(0, 6)));
  const prov = Object.keys(rec.provenance || {}).map(function (k) { return rec.provenance[k]; });
  ok(prov.every(function (x) { return x === 'inherited' || x === 'none'; }), 'مصدر الصف مش مكتوب صح: ' + JSON.stringify(prov.slice(0, 4)));
  ok(prov.some(function (x) { return x === 'none'; }), 'صفوف من غير دليل مابتقولش none: ' + JSON.stringify(prov.slice(0, 6)));
  const p = TR.buildPlan(an, A, {});
  const rows = (p.core && p.core.rows) || [];
  ok(rows.length === 6 && rows.every(function (r) { return r.noAngoff === true; }), 'صفوف من غير سقف مكتوب عليها noAngoff؟ ' + JSON.stringify(rows.map(function (r) { return r.id + ':' + r.noAngoff; })));
  ok(rows.every(function (r) { return r.score !== 0; }), 'فيه صف اتحسب صفر من غير قياس');
  const notes = (p.notes || []).join(' | ');
  ok(/محسوب من التشخيص/.test(notes), 'التقرير مابيقولش إن السجل محسوب');
  ok(/مفيش سقف/.test(notes) || /بند مرصد مستقل/.test(notes), 'التقرير مابيقولش أنهي قدرات من غير دليل');
  ok(/available ٠|اتسأل ومالقاش/.test(notes), 'التقرير مابيفرّقش بين «اتسأل ومالقاش» و«مااتسألش»');
}
/* ٥) بند مرصد مستقل مربوط بمؤشر: السقف بيتحدد */
{
  const item = { indicator: 'c1i1', independent: true, targetPct: 80, url: 'https://ex.example/a', text: '٨٠٪ من الشركات الصغيرة' };
  const rec = CAP.fromDiagnosis(an.verdicts, null, { available: 1, items: [item] });
  ok(rec.p.c1i1 === 0.8, 'السقف من البند مش ٠٫٨: ' + rec.p.c1i1);
  ok(rec.provenance.c1i1 === 'evidence', 'مصدر الصف مش evidence (قياس المؤشر لسه موروث): ' + rec.provenance.c1i1);
  const out = CAP.compute(rec, { sessionMinutes: 60, weeklyHours: 2 });
  const c1 = (out.rows || []).filter(function (r) { return r.id === 'c1'; })[0];
  /* السقف بيتطلب كل مؤشرات القدرة: مؤشر واحد بس مربوط = القدرة لسه noAngoff */
  ok(c1 && c1.noAngoff === true, 'قدرة بمؤشر واحد مربوط اتحسبت كاملة');
  const all5 = CAP.fromDiagnosis(an.verdicts, null, { available: 5, items: ['c1i1', 'c1i2', 'c1i3', 'c1i4', 'c1i5'].map(function (id) {
    return { indicator: id, independent: true, targetPct: 80, url: 'https://ex.example/' + id };
  }) });
  const out5 = CAP.compute(all5, { sessionMinutes: 60, weeklyHours: 2 });
  const c1b = (out5.rows || []).filter(function (r) { return r.id === 'c1'; })[0];
  ok(c1b && c1b.noAngoff === false, 'كل مؤشرات القدرة مربوطة وبرضه noAngoff');
  const bad = CAP.fromDiagnosis(an.verdicts, null, { available: 1, items: [Object.assign({}, item, { independent: false })] });
  ok(bad.p.c1i1 === null, 'بند غير مستقل اتحسب سقف');
  const noInd = CAP.fromDiagnosis(an.verdicts, null, { available: 1, items: [{ independent: true, targetPct: 80 }] });
  ok(noInd.p.c1i1 === null, 'بند مش مربوط بمؤشر اتحسب سقف');
}
/* ٦) غياب مرصد في التحليل: available ٠ مش null */
{
  const a2 = E.analyzeClient({ id: 'c', name: 'n', answers: A }, { sections: [] }, []);
  ok(a2.marsad && a2.marsad.available === 0, 'التحليل من غير مرصد: ' + JSON.stringify(a2.marsad));
}
/* ٧) مدة الجلسة والتقسيم ماتغيّروش */
{
  const p = TR.buildPlan(an, A, {});
  ok(p.split.minutes === 60 && p.split.practice === 30 && p.split.practiceShare === 50,
    'التقسيم اتغيّر: ' + JSON.stringify({ m: p.split.minutes, pr: p.split.practice, sh: p.split.practiceShare }));
  const p180 = TR.buildPlan(an, Object.assign({}, A, { c_session_len: '١٨٠ دقيقة' }), {});
  ok(p180.split.minutes === 180, 'مدة الجلسة من الفورم اتغيّرت: ' + p180.split.minutes);
}

if (fail) { console.log('capability-from-diagnosis.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('capability-from-diagnosis.test.js: ' + pass + ' تحقق');

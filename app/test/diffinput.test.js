/* diffinput.test.js — عميلين مختلفين خالص لازم يطلعوا أسئلة وأحكام وبنود اختبار مختلفة.
   أي صف طلع زي بعضه في العميلين بيتسمّى في رسالة الفشل، عشان يبقى واضح أنهي سطر لسه ثابت. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
const MODS = ['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js',
  'training.js', 'design.js', 'followq.js', 'synthesis.js', 'roast.js', 'test.js', 'gates.js'];

function fresh() {
  const ctx = { console: { log() {}, error() {}, warn() {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  MODS.forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
  });
  return ctx;
}

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

/* عميل أ: صاحب شغل لوحده، مفيش متابعة، سعره أغلى، مش حاطط هدف، بيسيب الصفقة بعد السعر */
const A = {
  q_offer_price_vs: 'أغلى',
  q_proc_followup_when: 'مفيش متابعة',
  q_proc_followup_who: 'مفيش حد',
  q_proc_drop: 'بعد عرض السعر',
  q_team_who: 'أنا لوحدي',
  q_prob_shape: 'مفيش عملاء جدد',
  q_money_target: 'مش محدد'
};
/* عميل ب: فريق محترفين بس بيدور، سعره أرخص وبيقلل السعر، بيدور على المشكلة الغلط، مش عارف الهامش */
const B = {
  q_offer_price_vs: 'أرخص',
  q_offer_objection: 'بقلل السعر',
  q_team_level: 'محترفين',
  q_team_turnover: 'أكثر من ٥',
  q_prob_shape: 'بنقفل بسعر قليل',
  q_buyer_who: 'مش واضح',
  q_money_margin: 'مش عارف',
  q_proc_cycle: 'أكثر من ٣ شهور'
};

const ctx = fresh();
const E = ctx.RakzaEngine, R = ctx.RakzaRules, T = ctx.RakzaTest;

function templateFor() {
  const qs = Object.keys(A).concat(Object.keys(B)).map(function (k) {
    return { id: k, type: 'choice', q: 'سؤال ' + k, options: [A[k] || B[k], 'حاجة تانية'], required: true };
  });
  return { version: 2, sections: [{ id: 'sec', title: 'أسئلة', questions: qs }] };
}
const tpl = templateFor();

function rows(answers) {
  const an = R.analyze(answers, { at: '2026-12-10T00:00:00.000Z' });
  const verdicts = (an.verdicts || []).map(function (v) {
    return {
      key: 'حكم ' + v.dim + ' | ' + v.why + ' | ' + (v.evidence || []).map(function (e) { return e.q + '=' + e.value; }).sort().join('، '),
      dim: v.dim
    };
  });
  const questions = (E.designStage2({ answers: answers }, tpl) || []).map(function (q) {
    return { key: 'سؤال ' + (q.question || q.asks), dim: q.from && q.from.q };
  });
  const items = ((T.build(an) || {}).items || []).map(function (it) {
    return { key: 'بند اختبار ' + it.q + ' | ' + (it.from ? it.from.value : ''), dim: it.dim };
  });
  return { verdicts: verdicts, questions: questions, items: items };
}

const ra = rows(A), rb = rows(B);

/* ١) كل ناتج موجود في الاتنين — مش واحد فاضي والاختبار بيعدّي */
ok(ra.verdicts.length > 0 && rb.verdicts.length > 0, 'أحكام ناقصة: أ=' + ra.verdicts.length + ' ب=' + rb.verdicts.length);
ok(ra.questions.length > 0 && rb.questions.length > 0, 'أسئلة مرحلة تانية ناقصة: أ=' + ra.questions.length + ' ب=' + rb.questions.length);
ok(ra.items.length > 0 && rb.items.length > 0, 'بنود اختبار ناقصة: أ=' + ra.items.length + ' ب=' + rb.items.length);

/* ٢) مفيش صف متطابق بين العميلين */
function identical(xs, ys) {
  const set = {};
  xs.forEach(function (x) { set[x.key] = true; });
  return ys.filter(function (y) { return set[y.key]; }).map(function (y) { return y.key; });
}
const sameV = identical(ra.verdicts, rb.verdicts);
const sameQ = identical(ra.questions, rb.questions);
const sameI = identical(ra.items, rb.items);
ok(sameV.length === 0, 'أحكام طلعت زي بعضها للعميلين (' + sameV.length + '): ' + sameV.join(' || '));
ok(sameQ.length === 0, 'أسئلة طلعت زي بعضها للعميلين (' + sameQ.length + '): ' + sameQ.join(' || '));
ok(sameI.length === 0, 'بنود اختبار طلعت زي بعضها للعميلين (' + sameI.length + '): ' + sameI.join(' || '));

/* ٣) كل حكم في أ بيقتبس إجابة أ، وكل حكم في ب بيقتبس إجابة ب — مفيش تبادل */
function quotes(rs, answers) {
  return rs.verdicts.every(function (v) {
    return Object.keys(answers).some(function (k) { return v.key.indexOf(k + '=' + answers[k]) >= 0; });
  });
}
ok(quotes(ra, A), 'فيه حكم في العميل أ مش مقتبس من إجاباته');
ok(quotes(rb, B), 'فيه حكم في العميل ب مش مقتبس من إجاباته');

/* ٤) الأسئلة مختلفة في الشكل مش بس في الاقتباس: مفيش نص سؤال متكرر بين الاتنين */
const qa = ra.questions.map(function (x) { return x.key.replace(/^سؤال إنت قلت «[^»]*» — /, ''); });
const qb = rb.questions.map(function (x) { return x.key.replace(/^سؤال إنت قلت «[^»]*» — /, ''); });
const sameShape = qa.filter(function (x) { return qb.indexOf(x) >= 0; });
ok(sameShape.length === 0, 'نفس صيغة السؤال اتنين لعملاء مختلفين (' + sameShape.length + '): ' + sameShape.join(' || '));

/* ٥) الحكم في نفس المحور مختلف نصًا: أ وب مختلفين في كل محور مشترك */
const shared = ra.verdicts.filter(function (v) { return rb.verdicts.some(function (w) { return w.dim === v.dim; }); });
const sameWhy = shared.filter(function (v) {
  return rb.verdicts.some(function (w) { return w.dim === v.dim && w.key === v.key; });
});
ok(sameWhy.length === 0, 'محور مشترك وفيه حكم واحد بنفس النص للعميلين: ' + sameWhy.map(function (v) { return v.dim; }).join('، '));

if (fail) { console.log('diffinput.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('diffinput.test.js: ' + n + ' تحقق — ' + ra.verdicts.length + '/' + rb.verdicts.length + ' حكم، ' +
  ra.questions.length + '/' + rb.questions.length + ' سؤال، ' + ra.items.length + '/' + rb.items.length + ' بند اختبار، صفر صف متطابق');

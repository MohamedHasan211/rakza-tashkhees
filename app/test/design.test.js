/* design.test.js — بوابة فئة «تصميم التدريب»: كل قاعدة علم بمصدرين مستقلين، ومفيش قاعدة مرفوضة. */
const P = require('./_paths');
const path = require('path');
'use strict';
const assert = require('assert');
const store = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.localStorage = store;
global.window = { localStorage: store };
require(path.join(P.uiDir, 'design.js'));
const D = window.RakzaDesign;
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }

const g = D.gate();
ok(g.rejected.length === 0, 'قواعد مرفوضة: ' + JSON.stringify(g.rejected));
ok(g.accepted.length >= 60, 'عدد القواعد المقبولة ' + g.accepted.length + ' أقل من ٣٠');

const science = g.accepted.filter(r => r.kind === 'science');
ok(science.length >= 50, 'قواعد العلم ' + science.length + ' أقل من ٢٨');
science.forEach(r => {
  const firsts = {};
  r.sources.forEach(s => { firsts[s.first] = true; });
  ok(Object.keys(firsts).length >= 2, r.id + ': مصدرين من نفس المؤلف');
  r.sources.forEach(s => {
    ok(s.a && s.y && s.t, r.id + ': مصدر ناقص بيانات');
    ok(!/^\s*$/.test(s.t), r.id + ': عنوان فاضي');
  });
});

/* كل قاعدة بتحكم مفتاح معروف في GOV_AR، وإلا المكتبة هتعرض مفتاح إنجليزي */
const govAr = D.GOV_AR || {};
g.accepted.forEach(r => (r.governs || []).forEach(k => ok(govAr[k], r.id + ': مفتاح مش مترجم ' + k)));

/* كل قاعدة مقبولة ليها مثال تدريب — قاعدة من غير مثال مش بتتطبق */
g.accepted.forEach(r => ok(r.ex && r.ex.trim().length > 15, r.id + ': مفيش مثال'));
g.candidates.forEach(c => ok(c.ex && c.ex.trim().length > 10, c.id + ': مفيش مثال للمرشح'));

/* الحساب: لو محمّد شال قاعدة، الرقم اللي بتحكم فيه مابيتفرضش ومابيتعدّاش — بيتسجل بلا سند */
function mkPlan() {
  return { tracks: [1, 2, 3].map(i => ({ name: 'مسار ' + i, state: [{ text: 'x', proof: 'y' }], theoryPct: 50, hoursPerDay: 2, days: 4, followUp: { weeks: 4, hours: 8 }, conditions: ['a', 'b', 'c', 'd'], guarantee: { what: 'w', retake: 'r' }, price: null, margin: null })) };
}
const base = D.apply(mkPlan(), { gate: D.gate() });
ok(base.ok === false, 'النظري ٥٠٪ لازم يبقى مخالفة والقاعدة شغالة');
ok(base.violations.filter(v => v.text.indexOf('النظري') >= 0).length === 3, 'مخالفة النظري مش متسجلة ٣ مرات');
ok(base.unbacked.length === 0, 'فيه بنود بلا سند من غير ما حد يشيل قاعدة');

D.setOff(['d-own-3']);
const off3 = D.apply(mkPlan(), { gate: D.gate() });
ok(off3.ok === true, 'بعد شيل قاعدة النظري لسه بيتفرض السقف');
ok(off3.violations.filter(v => v.text.indexOf('النظري') >= 0).length === 0, 'السقف اتحسب والقاعدة متشالة');
ok(off3.unbacked.filter(v => v.text.indexOf('النظري') >= 0).length === 3, 'البند مش مسجل بلا سند');
D.setOff([]);

D.setOff(['d-own-2']);
const off2 = D.apply(mkPlan(), { gate: D.gate() });
ok(off2.unbacked.filter(v => v.text.indexOf('اليوم') >= 0).length === 3, 'شيل قاعدة طول اليوم مش مسجل بلا سند');
ok(off2.unbacked.filter(v => v.text.indexOf('أيام') >= 0).length === 3, 'شيل قاعدة الأيام مش مسجل بلا سند');
D.setOff([]);

/* القاعدة المتشالة بتخرج من المقبول */
D.setOff && D.setOff(['d-retrieval']);
const g2 = D.gate();
ok(!g2.accepted.some(r => r.id === 'd-retrieval'), 'قاعدة متشالة فضلت مقبولة');
ok(g2.rejected.some(r => r.id === 'd-retrieval'), 'قاعدة متشالة مش مسجلة كمرفوضة');
D.setOff && D.setOff([]);

console.log('design.test.js: ' + n + ' تحقق');

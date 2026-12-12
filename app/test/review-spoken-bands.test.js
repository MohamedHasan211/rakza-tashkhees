/* review-spoken-bands.test.js — المدى الرقمي اللي بيتولّد من الفويس نوت.
   بيثبت عيوب:
   (١) أول رقم في الكلام بيبني المدى، حتى لو كان سنة أو رقم تليفون أو رقم مش مبيعات.
   (٢) نفس الرقم بيبني مدى فيه خانة فاضية («٢ ألف – ٢ ألف جنيه»).
   (٣) الأرقام العربية بفاصلة عشرية أو فاصلة آلاف بتتقري غلط. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const P = require('./_paths'); const UI = P.uiDir;
function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  const store = {};
  ctx.localStorage = { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
const ctx = fresh(['library.js', 'engine.js']);
const E = ctx.RakzaEngine;
const revQ = E.BANK.filter(function (q) { return q.id === 'q_money_revenue'; })[0];
const teamQ = E.BANK.filter(function (q) { return q.id === 'q_team_count'; })[0];

/* (١) سنة في الكلام */
const yearText = 'فتحت المحل سنة ٢٠١٩ والمبيعات حوالي ٥٠ ألف في الشهر';
const yearOpts = E.numericOptions(revQ, 'owner', E.spokenNumbers(yearText));
ok(yearOpts.indexOf('أقل من ١ ألف جنيه') < 0,
  'سنة ٢٠١٩ في الفويس نوت بتبني مدى الإيراد: ' + JSON.stringify(yearOpts));
const teamOpts = E.numericOptions(teamQ, 'owner', E.spokenNumbers(yearText));
ok(teamOpts.indexOf('أقل من ١ ألف') < 0,
  'سنة ٢٠١٩ بتبني كمان مدى عدد المندوبين: ' + JSON.stringify(teamOpts));

/* (٢) خانة فاضية: الطرفين نفس الرقم */
function degenerate(opts) {
  const bad = [];
  (opts || []).forEach(function (o) {
    const m = String(o).replace(/ جنيه$/, '').match(/^(.+) – (.+)$/);
    if (m && m[1] === m[2]) bad.push(o);
  });
  return bad;
}
const d2019 = degenerate(E.numericOptions(revQ, 'owner', [2019]));
ok(d2019.length === 0, 'مدى فيه خانة فاضية (من رقم ليه نفس الرقم): ' + d2019.join('، ') + ' — المدى كله ' + JSON.stringify(E.numericOptions(revQ, 'owner', [2019])));
const d1200 = degenerate(E.numericOptions(revQ, 'owner', [1200]));
ok(d1200.length === 0, 'مدى ١٢٠٠ فيه خانة فاضية: ' + d1200.join('، '));

/* (٣) الأرقام العربية */
ok(E.spokenNumbers('٢٠٠،٠٠٠')[0] === 200000, 'الرقم ٢٠٠،٠٠٠ اتقري ' + JSON.stringify(E.spokenNumbers('٢٠٠،٠٠٠')) + ' بدل ٢٠٠٠٠٠');
ok(E.spokenNumbers('١٫٥ مليون')[0] === 1500000, 'الرقم ١٫٥ مليون اتقري ' + JSON.stringify(E.spokenNumbers('١٫٥ مليون')) + ' بدل ١٥٠٠٠٠٠');

/* (٥) نفس الرقم بيتبني بيه كل الأسئلة الرقمية، مش السؤال اللي الرقم بيخصه */
const mixed = E.spokenNumbers('المبيعات ٢٠٠ ألف في الشهر');
const sellers = E.numericOptions(teamQ, 'owner', mixed);
ok(sellers.indexOf('أقل من ١٠٠ ألف') < 0,
  'رقم المبيعات (٢٠٠ ألف) اتبنى بيه سؤال عدد المندوبين: ' + JSON.stringify(sellers));

/* (٤) الترتيب: الخانات لازم تطلع تصاعدي ومفيش تراكب */
const b = E.numericOptions(revQ, 'owner', [5000]);
ok(b.length === 5, 'عدد خانات المدى مش ٥: ' + b.length);

if (fail) { console.log('review-spoken-bands.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('review-spoken-bands.test.js: ' + pass + ' تحقق');

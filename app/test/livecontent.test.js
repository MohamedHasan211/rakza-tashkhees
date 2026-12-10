/* livecontent.test.js — مفيش محتوى ميت.
   ١) كل قاعدة تحليل لازم تشتغل على تركيبة إجابات واحدة على الأقل، وإلا تبقى قاعدة ميتة.
   ٢) كل سؤال في بنك الأسئلة لازم يتختار لما كلام العميل فيه كلماته.
   ٣) كل قاعدة تصميم مقبولة لازم يكون ليها أثر: تتشال → الحكم على الملف يتغيّر.
   اللي مالوش أثر بيطلع بالاسم، والبيلد بيبقى أحمر. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  const store = {};
  ctx.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}

const LIVE = {};
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
/* الأرقام دي بتتكتب من الاختبارات نفسها، مش بإيد — ولو الاختبار فشل مش بتتكتب */
function writeHealth(part) {
  const p = path.join(UI, 'health.js');
  let cur = {};
  try {
    const s = fs.readFileSync(p, 'utf8');
    const m = s.match(/window\.RAKZA_HEALTH = (\{[\s\S]*\});/);
    if (m) cur = JSON.parse(m[1]);
  } catch (e) {}
  Object.assign(cur, part);
  cur.at = new Date().toISOString();
  fs.writeFileSync(p, '/* مولّد من الاختبارات — مفيش تعديل بإيد */\nwindow.RAKZA_HEALTH = ' + JSON.stringify(cur, null, 1) + ';\n');
}


/* ---------- ١. قواعد التحليل ---------- */
{
  const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js']);
  const R = ctx.RakzaRules, E = ctx.RakzaEngine;
  ok(R.RULES.length > 0, 'مفيش قواعد محمّلة');

  function answerFor(c) {
    if (!c) return undefined;
    if (c.in && c.in.length) return c.in[0];
    if (c.bandLow) { const l = E.bandLabels(c.q); return (l && l.length) ? l[0] : '١'; }
    if (c.bandHigh) { const l = E.bandLabels(c.q); return (l && l.length) ? l[l.length - 1] : '٩'; }
    if (c.scaleLow) return 1;
    if (c.scaleHigh) return 5;
    if (c.multiMax) return ['أ'];
    if (c.notEmpty) return 'قيمة';
    if (c.notIn) return 'قيمة-أخرى';
    return undefined;
  }

  const dead = [];
  R.RULES.forEach(function (r) {
    const answers = {};
    (r.when || []).forEach(function (c) { const v = answerFor(c); if (v !== undefined) answers[c.q] = v; });
    const a = R.analyze(answers, { at: '2026-12-10T00:00:00.000Z' });
    const ids = (a.fired || []).map(function (f) { return f.id || f.rule || f; });
    if (ids.indexOf(r.id) < 0) dead.push(r.id);
  });
  ok(dead.length === 0, 'قواعد تحليل ميتة (عمرها ما اشتغلت): ' + dead.join('، ') + ' — ' + dead.length + ' من ' + R.RULES.length);
  ok(R.RULES.length >= 37, 'عدد قواعد التحليل قل: ' + R.RULES.length);
  console.log('  قواعد التحليل: ' + (R.RULES.length - dead.length) + '/' + R.RULES.length + ' حيّة');
  LIVE.rules = { live: R.RULES.length - dead.length, total: R.RULES.length };
}

/* ---------- ٢. بنك الأسئلة ---------- */
{
  const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js']);
  const E = ctx.RakzaEngine;
  const bank = E.BANK || [];
  ok(bank.length > 0, 'بنك الأسئلة فاضي');
  const never = [];
  bank.forEach(function (it) {
    const txt = (it.kw || []).join(' ') + ' كلمة زيادة عشان النص يبقى كلام';
    const scored = E.scoreBank(txt, bank);
    const hit = scored.filter(function (s) { return s.item.id === it.id; })[0];
    if (!hit || hit.score <= 0) never.push(it.id);
  });
  ok(never.length === 0, 'أسئلة في البنك عمرها ما بتتختار: ' + never.join('، '));
  console.log('  بنك الأسئلة: ' + (bank.length - never.length) + '/' + bank.length + ' بيتختار');
  LIVE.bank = { live: bank.length - never.length, total: bank.length };
}

/* ---------- ٣. قواعد التصميم ---------- */
{
  const ctx = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js', 'training.js', 'design.js']);
  const D = ctx.RakzaDesign;
  const g = D.gate();
  const accepted = g.accepted || [];
  ok(accepted.length > 0, 'مفيش قواعد تصميم مقبولة');

  /* ملف مخالف لكل شرط: عشان كل قاعدة تبان في الحكم لو ليها أثر */
  const violating = { tracks: [{ name: 'مسار', state: [{ text: 'حالة', proof: '' }], theoryPct: 90, hoursPerDay: 5, days: 1,
    followUp: { weeks: 1, hours: 0 }, conditions: [], guarantee: null, price: null }] };
  const base = JSON.stringify(D.apply(violating, {}));
  const dead = [];
  accepted.forEach(function (r) {
    D.setOff([r.id]);
    const now = JSON.stringify(D.apply(violating, {}));
    D.setOff([]);
    if (now === base) dead.push(r.id);
  });
  ok(dead.length === 0, 'قواعد تصميم مقبولة مالها أثر على الحكم (' + dead.length + ' من ' + accepted.length + '): ' + dead.join('، '));
  console.log('  قواعد التصميم: ' + (accepted.length - dead.length) + '/' + accepted.length + ' ليها أثر');
  LIVE.design = { live: accepted.length - dead.length, total: accepted.length };
}

if (fail) { console.log('livecontent.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
writeHealth(LIVE);
console.log('livecontent.test.js: ' + pass + ' تحقق');

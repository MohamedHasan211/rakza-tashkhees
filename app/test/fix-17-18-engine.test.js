/* fix-17-18-engine.test.js — اتنين من عيوب المراجعة المستقلة على 1.2.41:
   #١٧: تقاعد الأسئلة بالعدّاد (qlog) كان متسجل ومش متطبق — runDesign مكانش بيبعت qlog،
        والفورم كان بيسأل أسئلة البنك والقياسات من غير ما يشوف التقاعد خالص.
   #١٨: خمس كلمات إيقاف (على، الى، إلى، أكثر، بقى) كانت بتتخزن بحروفها الأصلية والمقارنة بعد التطبيع،
        فكانت بتفضل كلمات مفتاحية في اختيار الأسئلة. */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
function fresh(mods) {
  const ctx = { console: { log: function () {}, error: function () {}, warn: function () {} } };
  vm.createContext(ctx);
  vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
  mods.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const c = fresh(['library.js', 'purpose.js', 'definition.js', 'signals.js', 'engine.js', 'rules.js', 'qlog.js']);
const E = c.RakzaEngine, Q = c.RakzaQlog;

/* ---------- #١٨ ---------- */
const toks = E.tokens('الكلام ده على العميل الى أكثر من كده وبقى');
['علي', 'الي', 'اكتر', 'بقي'].forEach(function (w) {
  ok(toks.indexOf(w) < 0, '#١٨: «' + w + '» لسه كلمة مفتاحية بعد التطبيع: ' + toks.join('، '));
});
ok(toks.indexOf('العميل') >= 0 && toks.indexOf('الكلام') >= 0, '#١٨: التطبيع شال كلمات حقيقية: ' + toks.join('، '));

/* ---------- #١٧ ---------- */
const TXT = 'أنا ببيع مضخات للشركات الصغيرة وأنا لوحدي في الشغل. المشكلة إن المندوب بيسيب العميل بعد عرض السعر ومفيش متابعة. السعر أغلى من المنافس ومفيش فرق واضح. عندي ٣ عملاء وصفقة واحدة في الشهر.';
const DEF = { field: 'ببيع مضخات', experience: '٥ سنين', daily: 'بزور عملاء', size: '٣ عملاء', buyer: 'صاحب المصنع', evidence: {} };
function qidsOf(form) {
  return ((form.template || {}).sections || []).reduce(function (a, s) { return a.concat((s.questions || []).map(function (q) { return q.id; })); }, []);
}
const plain = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2 });
const plainIds = qidsOf(plain);
/* السؤال ده جاي من البنك، مش من السياق الثابت — وده اللي كان بيخلّي التقاعد مش شغال */
ok(plainIds.indexOf('q_money_revenue') >= 0, '#١٧: سؤال القياس مش في الفورم أصلاً، الاختبار مش هيقيس حاجة');

const st = {};
['unclear', 'unclear', 'unclear'].forEach(function () { Q.log(st, 'q_money_revenue', 'unclear', { at: 'x' }); });
ok(st.qlog.q_money_revenue.retired === true, '#١٧: السؤال مش اتقاعد بعد ٣ فشل من ٥');
const retired = E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2, qlog: st.qlog });
const retiredIds = qidsOf(retired);
ok(retiredIds.indexOf('q_money_revenue') < 0, '#١٧: السؤال المتقاعد لسه بيتسأل في الفورم (' + retiredIds.length + ' سؤال)');
ok(retiredIds.length === plainIds.length - 1, '#١٧: التقاعد شال أكتر أو أقل من سؤال واحد: ' + plainIds.length + ' → ' + retiredIds.length);
ok(retired && !retired.refused, '#١٧: الفورم اترفض بعد التقاعد');

/* نفس الحكاية على سؤال الترتيب الثابت */
const st2 = {};
['unclear', 'unclear', 'unclear'].forEach(function () { Q.log(st2, 'rank_ten', 'unclear', { at: 'x' }); });
const noRank = qidsOf(E.designForm(TXT, { definition: DEF, library: null, clientType: 'owner', perDimension: 2, qlog: st2.qlog }));
ok(noRank.indexOf('rank_ten') < 0, '#١٧: سؤال الترتيب المتقاعد لسه بيتحط في كل فورم');

/* ---------- الربط بين الواجهة والمحرك ---------- */
const uiSrc = fs.readFileSync(path.join(UI, 'ui.js'), 'utf8');
ok(/qlog: \(state\.qlog && typeof state\.qlog === 'object'\)/.test(uiSrc),
  '#١٧: runDesign لسه مابيبعتش qlog للمحرك، فالتقاعد مش هيشتغل من الشاشة');

if (fail) { console.log('fix-17-18-engine.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('fix-17-18-engine.test.js: ' + pass + ' تحقق');

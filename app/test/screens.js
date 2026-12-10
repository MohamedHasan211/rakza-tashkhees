/* screens.js — مشغّل اختبار الشاشات: بيجهّز بيانات كاملة وبيانات فاضية، وبيشغّل إلكترون مرتين،
   وبيقارن عدد الصفوف. لو الصفوف مااختفتش مع اختفاء المصدر، الاختبار بيفشل.
   ملاحظة: محتاج شاشة (xvfb على لينكس) وإلكترون مثبّت — عشان كده مش جوه test/run.js. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const ELECTRON = process.env.RAKZA_ELECTRON || path.join(os.homedir(), 'rk', 'node_modules', '.bin', 'electron');
if (!fs.existsSync(ELECTRON)) {
  console.log('screens.js: إلكترون مش موجود على الجهاز ده (' + ELECTRON + ') — الاختبار ده بيتشغّل على جهاز التطوير بس.');
  process.exit(2);
}

const DATA = path.join(os.homedir(), '.config', 'Rakza', 'rakza-data.json');
const backup = fs.existsSync(DATA) ? fs.readFileSync(DATA) : null;

const tpl = { version: 2, title: 'فورم اختبار', sections: [{ id: 'sec', title: 'أسئلة', questions: [
  { id: 'q_offer_price_vs', type: 'choice', q: 'سعرك مقارنة بالمنافس؟', options: ['أرخص', 'أغلى'], required: true },
  { id: 'q_proc_followup_when', type: 'choice', q: 'المتابعة بعد العرض؟', options: ['مفيش متابعة', 'في نفس اليوم'], required: true }
] }] };

function dataWith(answers) {
  const base = { version: 3, library: {}, clients: [{ id: 'c1', name: 'عميل اختبار', phone: '', type: 'owner', answers: answers, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }],
    template: tpl, formMaps: {}, design: { text: '', type: '', learner: true, last: null }, definition: {}, harvest: null };
  return base;
}

function run(scenario, data) {
  fs.writeFileSync(DATA, JSON.stringify(data));
  const raw = execFileSync('xvfb-run', ['-a', ELECTRON, path.join(__dirname, 'screens.electron.js')],
    { env: Object.assign({}, process.env, { SCENARIO: scenario }), encoding: 'utf8', timeout: 120000 });
  const line = raw.split('\n').filter(function (l) { return l.indexOf('RESULT ') === 0; })[0];
  if (!line) throw new Error('مفيش نتيجة من إلكترون: ' + raw.slice(-400));
  return JSON.parse(line.slice(7));
}

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

try {
  const full = run('full', dataWith({ q_offer_price_vs: 'أغلى', q_proc_followup_when: 'مفيش متابعة' }));
  const empty = run('empty', dataWith({}));

  ok(full.answers.questionCards > 0, 'شاشة الإجابات مفيش فيها ولا سؤال للبيانات الكاملة');
  ok(empty.answers.questionCards === full.answers.questionCards, 'شاشة الإجابات: الأسئلة مش مربوطة بالفورم المحفوظ');

  ok(full.result.verdicts > 0, 'شاشة التحليل مفيش فيها ولا حكم للبيانات الكاملة');
  ok(empty.resultGuard.length > 0 || empty.resultToast.indexOf('ناقص') >= 0, 'شاشة التحليل للبيانات الفاضية مابقتش بتقول الناقص');
  ok(empty.result.verdicts === 0, 'شاشة التحليل الفاضية فيها أحكام');

  ok(full.gaps.cards > 0, 'شاشة الفجوة فاضية للبيانات الكاملة');
  ok(empty.gapsToast.indexOf('ناقص') >= 0 || empty.gaps.cards < full.gaps.cards, 'شاشة الفجوة مابتنقصش لما البيانات تنقص');

  ok(full.settings.healthRows >= 4, 'لوحة الحيوية مش ظاهرة في الإعدادات (' + full.settings.healthRows + ' صف)');
  ok(full.marsad.indexOf('آخر قراءة مسجلة') >= 0, 'كارت مرصد مابيقولش عمر آخر قراءة: ' + full.marsad.slice(0, 120));

  console.log('screens.js: ' + pass + ' تحقق');
} catch (e) {
  fail++; console.log('FAIL: ' + e.message);
} finally {
  if (backup) fs.writeFileSync(DATA, backup);
}
if (fail) { console.log('screens.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }

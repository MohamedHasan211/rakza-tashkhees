/* pack.test.js — الحزمة الموقّعة مابتفلتش.
   البرنامج بيقفل التحليل لو ui/pack.json مش مطابق لـ ui/rules.js، فالتطابق ده لازم
   يتفرض في الاختبارات كمان مش في ملاحظة. الاختبار بيفشل لو:
   ١) البصمة أو التوقيع مش مطابقين (بيشغّل signing/verify-pack.js زي الوركفلو بالظبط)
   ٢) أرقام الحزمة (٣٧ قاعدة، ٧ أزواج، ٣ تأكيدات) مش زي rules.js
   ٣) الإصدار في الحزمة مش زي أول سطر في changelog
   ٤) المفتاح الخاص رجع متتبَّع في git أو مش مغطّى بـ .gitignore
   ٥) المفتاح العام في main.js أو verify-pack.js مش زي signing/pack-key.pub.b64 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

/* ١: نفس الأمر اللي الوركفلو بيشغّله */
let verifyOut = '';
try {
  verifyOut = execFileSync(process.execPath, [path.join(ROOT, 'signing', 'verify-pack.js')], { encoding: 'utf8' });
  ok(true, '');
} catch (e) {
  ok(false, 'verify-pack.js فشل: ' + String((e.stdout || '') + (e.stderr || '')).trim());
}
ok(verifyOut.indexOf('الحزمة سليمة وموقّعة') >= 0, 'verify-pack ماطبعش إن الحزمة سليمة');

/* ٢: أرقام الحزمة زي rules.js */
const rulesSrc = fs.readFileSync(path.join(ROOT, 'ui', 'rules.js'), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(rulesSrc, sandbox, { filename: 'rules.js' });
const R = sandbox.window.RakzaRules;
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'ui', 'pack.json'), 'utf8'));
ok(man.rulesTotal === R.RULES.length, 'rulesTotal في الحزمة ' + man.rulesTotal + ' ومش زي rules.js (' + R.RULES.length + ')');
ok(man.pairsTotal === (R.PAIRS || []).length, 'pairsTotal مش مطابق');
ok(man.confirmsTotal === (R.CONFIRMS || []).length, 'confirmsTotal مش مطابق');

/* ٣: الإصدار زي changelog */
const changelog = JSON.parse(fs.readFileSync(path.join(ROOT, 'signing', 'changelog.json'), 'utf8'));
ok(man.version === R.VERSION, 'إصدار الحزمة (' + man.version + ') مش زي إصدار rules.js (' + R.VERSION + ')');
ok(man.version === changelog[0].version, 'إصدار الحزمة مش زي أول سطر في changelog');

/* ٤: المفتاح الخاص مش متتبَّع ومغطّى */
let tracked = '';
try {
  tracked = execFileSync('git', ['ls-files', 'signing/pack-key.json'], { cwd: ROOT, encoding: 'utf8' }).trim();
} catch (e) { tracked = ''; }
ok(tracked === '', 'المفتاح الخاص متتبَّع في git: ' + tracked);
const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
ok(ignore.indexOf('signing/pack-key.json') >= 0, 'signing/pack-key.json مش في .gitignore');
ok(!fs.existsSync(path.join(ROOT, 'signing', 'pack-key.json')), 'ملف المفتاح الخاص لسه موجود جوّه الريبو');

/* ٥: المفتاح العام واحد في التلات أماكن */
const pub = fs.readFileSync(path.join(ROOT, 'signing', 'pack-key.pub.b64'), 'utf8').trim();
const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
const vpSrc = fs.readFileSync(path.join(ROOT, 'signing', 'verify-pack.js'), 'utf8');
const mMain = mainSrc.match(/PACK_PUB_B64 = '([^']+)'/);
const mVp = vpSrc.match(/PUB_B64 = '([^']+)'/);
ok(!!mMain && mMain[1] === pub, 'المفتاح العام في main.js مش زي signing/pack-key.pub.b64');
ok(!!mVp && mVp[1] === pub, 'المفتاح العام في verify-pack.js مش زي signing/pack-key.pub.b64');

console.log('pack.test.js: ' + n + ' تحقق');
if (fail) process.exit(1);

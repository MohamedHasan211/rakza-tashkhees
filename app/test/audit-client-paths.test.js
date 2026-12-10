/* فحص المسارات: أي مكان بيولّد نص للعميل لازم يعدّي على نقطة العبور (cross/clientGate).
   الاختبار بيدوّر في الكود نفسه، فأي مسار جديد يتضاف بعد كده بيتلقط لوحده. */
const P = require('./_paths');
const fs = require('fs');
const path = require('path');

const UI = P.uiDir;
const files = fs.readdirSync(UI).filter(f => f.endsWith('.js') && f !== 'crossing.js');

/* الدوال اللي بتطلّع نص للعميل */
const GENERATORS = [
  { re: /RakzaReports\.toHtml\s*\(/, name: 'تقرير HTML' },
  { re: /PF\.toHtml\s*\(/, name: 'ملف تدريب HTML' },
  { re: /PF\.trackText\s*\(/, name: 'نص مسار' },
  { re: /RakzaScript\.clientText\s*\(/, name: 'نص البداية' },
  { re: /RakzaReports\.clientText\s*\(/, name: 'تقرير العميل نص' }
];

const WINDOW = 18;   /* عدد السطور اللي بندوّر فيها حوالين النداء */
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

/* الموديولات اللي بتعمل cross جوه الدالة نفسها مش محتاجة بوابة عند النداء */
const SELF_GATING = {};
['script.js', 'reports.js', 'planfile.js'].forEach(f => {
  const src = fs.readFileSync(path.join(UI, f), 'utf8');
  SELF_GATING[f] = /RakzaCrossing\.cross\(/.test(src);
});

const violations = [];
files.forEach(f => {
  const lines = fs.readFileSync(path.join(UI, f), 'utf8').split('\n');
  lines.forEach((line, i) => {
    GENERATORS.forEach(g => {
      if (!g.re.test(line)) return;
      /* الاستثناء الوحيد: نداء داخلي صريح */
      if (/mode:\s*'internal'/.test(line)) return;
      const from = Math.max(0, i - WINDOW), to = Math.min(lines.length, i + 4);
      const around = lines.slice(from, to).join('\n');
      if (/clientGate\s*\(|RakzaCrossing/.test(around)) return;
      const owner = (line.match(/Rakza(Script|Reports|PlanFile)\./) || [])[1];
      const ownerFile = owner === 'Script' ? 'script.js' : (owner === 'Reports' ? 'reports.js' : 'planfile.js');
      if (owner && SELF_GATING[ownerFile]) return;
      violations.push(f + ':' + (i + 1) + ' — ' + g.name + ' من غير بوابة');
    });
  });
});

ok(violations.length === 0, 'مسارات بتولّد نص للعميل من غير بوابة:\n  ' + violations.join('\n  '));

/* نص البداية لازم يعدّي بنفسه كمان، مش بالنداء بس */
const script = fs.readFileSync(path.join(UI, 'script.js'), 'utf8');
ok(/RakzaCrossing\.cross\(\s*'begin-message'/.test(script), 'نص البداية بيعمل cross بنفسه');

/* البوابة لازم تكون متحملة قبل أي حاجة بتستخدمها */
const html = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
const iCross = html.indexOf('src="crossing.js"');
const iUi = html.indexOf('src="ui.js"');
ok(iCross >= 0 && iUi >= 0 && iCross < iUi, 'crossing.js متحمّل قبل ui.js');
['script.js', 'planfile.js', 'reports.js'].forEach(f => {
  const i = html.indexOf('src="' + f + '"');
  ok(i >= 0 && iCross < i, 'crossing.js متحمّل قبل ' + f);
});

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

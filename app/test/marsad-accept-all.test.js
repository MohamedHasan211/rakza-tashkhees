/* marsad-accept-all.test.js — ضغطة واحدة تقبل كل البنود المستنية في شاشة المرصد.
   محمد (١٧ ديسمبر ٢٠٢٦): «دول كتير اوووووووي، عايز اوبشن اوافق علي كله بضغطه».
   الشروط اللي الاختبار بيمسكها:
   - الزرار موجود، ومابيظهرش وهو فيه بند واحد بس.
   - مابيلمسش بنود اتقرر فيها، ومابيرفضش حاجة، ومابيحوّلش رفض لقبول.
   - الضغطة الأولى بتفتح تأكيد مكتوب فيه العدد وسبب الانتظار — مش بتنفّذ على طول.
   - النتيجة بتتكتب بالعدد: كام اتقبل من كام، وكام ماتحفظش.
   - البند بيفضل بيتحفظ بقراره لوحده (نفس decide(id,'accept') بتاع زرار البند). */
'use strict';
const P = require('./_paths');
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

const ui = fs.readFileSync(path.join(P.uiDir, 'ui.js'), 'utf8');
const anchor = ui.indexOf('مستني قرارك: ');
const start = ui.indexOf("'data-marsad': 'accept-all'");
ok(start > 0, 'مفيش زرار «اقبل الكل» في الشاشة');
/* البلوك كله: من أول الزرار لحد آخر سطر النتيجة */
const end = ui.indexOf('data-marsad-bulk-result', start);
ok(end > start, 'مفيش سطر نتيجة لضغطة القبول الجماعي');
const block = ui.slice(anchor > 0 ? anchor : start, end + 400);

ok(ui.indexOf("'data-marsad': 'accept-all-confirm'") > 0, 'مفيش خطوة تأكيد قبل التنفيذ');
ok(block.indexOf('rv.items.filter(function (it) { return !it.decision; })') >= 0,
  'القبول الجماعي مابيفلترش البنود اللي اتقرر فيها — ممكن يقلب قرار قديم');
ok(block.indexOf('pendingItems.length > 1') >= 0, 'الزرار بيظهر حتى لو فيه بند واحد');
ok(/decide\(id, 'accept'\)/.test(block), 'القبول الجماعي مابيستخدمش نفس قرار البند الواحد');
ok(block.indexOf("decide(id, 'reject')") < 0, 'القبول الجماعي بيرفض — ده مش قبول');
ok(block.indexOf('singleCount') >= 0 && block.indexOf('مصدر واحد بس، مفيش تأكيد مستقل') >= 0,
  'التأكيد مابيقولش إن كل بند مصدر واحد من غير تأكيد مستقل');
ok(block.indexOf('reasonCount') >= 0 && block.indexOf('× ') >= 0,
  'التأكيد مابيفصّلش أسباب الانتظار وعدد كل سبب');
ok(block.indexOf('اتقبل ') >= 0 && block.indexOf('ماتحفظوش') >= 0,
  'النتيجة مابتقولش كام اتقبل وكام فشل');
ok(block.indexOf('كل بند اتحفظ كقرار لوحده') >= 0, 'النتيجة مابتقولش إن كل بند اتحفظ لوحده');
ok(ui.indexOf("toast('اتقبل ودخل')") >= 0, 'زرار البند الواحد اتغيّر أو اتشال');

/* المسار الحقيقي للحفظ: قرار لكل بند، والقرار بيتكتب على حدة في review.json */
/* المرصد تحت app/ في نسخة الريبو، وجنب ui/ في نسخة الشغل — بنجيبها من مكان ui */
const appRoot = path.dirname(P.uiDir);
const Store = require(path.join(appRoot, 'marsad', 'store.js')).Store;
const os = require('os');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marsad-bulk-'));
const jobDir = path.join(tmp, 'job-1');
fs.mkdirSync(jobDir, { recursive: true });
const gate = [
  { state: 'pooled', scene: 1, start: 0, end: 2, text: 'أ', reasons: ['مصدر واحد بس، مفيش تأكيد مستقل — بيروح بركة الانتظار'] },
  { state: 'escalate', scene: 2, start: 2, end: 4, text: 'ب', reasons: ['مصدر واحد بس، مفيش تأكيد مستقل — بيروح بركة الانتظار'] }
];
fs.writeFileSync(path.join(jobDir, 'gate.json'), JSON.stringify(gate));
fs.writeFileSync(path.join(tmp, 'queue.json'), JSON.stringify({ jobs: [{ id: 'job-1', sourceUrl: 'x.mp4', kind: 'local-video', state: 'done', artifacts: { gate: path.join(jobDir, 'gate.json') } }] }));
const store = new Store(tmp);
const before = store.review();
ok(before.waiting === 2, 'الطابور التجريبي مش مبني صح: waiting=' + before.waiting);
const ids = before.items.map(function (x) { return x.id; });
ids.forEach(function (id) { store.decide(id, 'accept'); });
const after = store.review();
ok(after.waiting === 0, 'القرارات ماحفظتش للبنود: waiting=' + after.waiting);
ok(after.items.every(function (x) { return x.decision && x.decision.action === 'accept'; }), 'فيه بند اتسجل بغير accept');
ok(after.items.every(function (x) { return (x.decision.reasons || []).length > 0; }),
  'القرار مابيسجلش سبب الانتظار — يعني القبول الجماعي بيضيّع الحقيقة');
fs.rmSync(tmp, { recursive: true, force: true });

if (fail) { console.log('marsad-accept-all.test.js: ' + fail + ' فشل من ' + (pass + fail)); process.exit(1); }
console.log('marsad-accept-all.test.js: ' + pass + ' تحقق');

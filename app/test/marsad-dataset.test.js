/* marsad-dataset.test.js — قرار المراجعة سجل كامل (بيانات تدريب مستقبلية):
   المشهد وتوقيته، النص، أرقام المحاور الخمسة لو موجودة، القاعدة اللي رفعته، القرار، والوقت.
   اللي مش موجود بيتكتب null — مش بنخترع رقم. ومفيش أي تدريب ولا استخدام دلوقتي. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-'));
  const s = new Store(root);
  const job = s.addJob({ source: '/tmp/v.mp4', kind: 'local-video' });
  const tdir = path.join(root, 'text', job.id);
  fs.mkdirSync(tdir, { recursive: true });
  const gate = path.join(tdir, 'gate.json');
  fs.writeFileSync(gate, JSON.stringify([
    { scene: 2, start: 26, end: 32, text: 'الجملة اللي اترفعت', state: 'escalate', reasons: ['مصدر واحد: محتاج تأكيد تاني'] },
    { scene: 3, start: 32, end: 36, text: 'بند تاني', state: 'pooled', reasons: ['مصدر واحد بس'] }
  ]));
  const tl = path.join(tdir, 'timeline.json');
  fs.writeFileSync(tl, JSON.stringify({
    schema: 'rakza-timeline/1', duration: 75, coverageGap: -0.001,
    scenes: [{ id: 2, start: 26, end: 32, transcript: 'الجملة اللي اترفعت', ocr: '', motionAvg: 1.35, motionMax: 46.37 }]
  }));
  const axes = path.join(tdir, 'axes.json');
  fs.writeFileSync(axes, JSON.stringify({
    schema: 'rakza-axes/1',
    scenes: [{ id: 2, axes: { image: { brightness: 145.7, contrast: 232, sharpnessEdge: 6.93 }, colour: { saturationPct: 10, temperatureRB: 7 } } }]
  }));
  const q = s.queue();
  q.jobs[0].artifacts = { gate: gate, timeline: tl, axes: axes };
  s.saveQueue(q);
  return { root: root, s: s };
}

{
  const f = fixture();
  const rev = f.s.review();
  ok(rev.count === 2, 'عدد البنود ' + rev.count);
  const item = rev.items.filter(function (x) { return x.scene === 2; })[0];
  const rec = f.s.decide(item.id, 'accept', 'كلامه واضح');
  ok(rec.schema === 'rakza-review/1', 'السجل من غير رقم سكيما');
  ok(rec.action === 'accept' && rec.note === 'كلامه واضح', 'القرار مش مكتوب');
  ok(rec.at && /T/.test(rec.at), 'الوقت مش مكتوب');
  ok(rec.jobId === item.jobId && rec.scene === 2, 'الشغلانة أو المشهد مش مكتوبين');
  ok(rec.start === 26 && rec.end === 32, 'توقيت المشهد مش مكتوب');
  ok(rec.text === 'الجملة اللي اترفعت', 'نص المشهد مش مكتوب');
  ok(rec.state === 'escalate', 'حالة البند مش مكتوبة');
  ok(rec.reasons.length === 1 && /مصدر واحد/.test(rec.reasons[0]), 'القاعدة اللي رفعته مش مكتوبة');
  ok(rec.source === '/tmp/v.mp4', 'المصدر مش مكتوب');
  ok(rec.measured && rec.measured.motionAvg === 1.35 && rec.measured.motionMax === 46.37, 'أرقام الحركة مش مكتوبة');
  ok(rec.measured.transcript === 'الجملة اللي اترفعت', 'التفريغ مش مكتوب');
  ok(rec.measured.axes && rec.measured.axes.image.brightness === 145.7, 'أرقام المحاور مش مكتوبة');
  ok(rec.measured.gaps === -0.001, 'فجوة التغطية مش مكتوبة');

  /* القرار بيعيش بعد إعادة فتح المخزن */
  const again = new Store(f.root).review().items.filter(function (x) { return x.scene === 2; })[0];
  ok(again.decision && again.decision.action === 'accept', 'القرار ماعاشش بعد إعادة الفتح');
  ok(again.decision.measured && again.decision.measured.axes, 'الأرقام ضاعت بعد إعادة الفتح');
}

/* مشهد من غير أرقام: الحقول null، مفيش اختراع */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ds2-'));
  const s = new Store(root);
  const job = s.addJob({ source: '/tmp/x.mp4', kind: 'local-video' });
  const tdir = path.join(root, 'text', job.id);
  fs.mkdirSync(tdir, { recursive: true });
  const gate = path.join(tdir, 'gate.json');
  fs.writeFileSync(gate, JSON.stringify([{ scene: 0, start: 0, end: 5, text: 'بند', state: 'pooled', reasons: [] }]));
  const q = s.queue(); q.jobs[0].artifacts = { gate: gate }; s.saveQueue(q);
  const item = s.review().items[0];
  const rec = s.decide(item.id, 'reject');
  ok(rec.measured.axes === null, 'اخترع أرقام محاور مش موجودة');
  ok(rec.measured.motionAvg === null, 'اخترع رقم حركة مش موجود');
  ok(rec.measured.transcript === null, 'اخترع تفريغ مش موجود');
  ok(rec.note === '', 'ملاحظة فاضية اتحولت لحاجة');
}

/* مفيش تدريب ولا استخدام للبيانات: السجل بيتكتب ومش بيتقرا في أي حكم */
{
  const src = fs.readFileSync(path.join(PATHS.marsadDir, 'store.js'), 'utf8');
  ok(src.indexOf('rakza-review/1') >= 0, 'السجل من غير رقم سكيما');
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(!/decisions/.test(worker), 'العامل بيستخدم قرارات المراجعة في حكم — المفروض لأ');
  const gate = fs.readFileSync(path.join(PATHS.marsadDir, 'gate.js'), 'utf8');
  ok(!/review|decisions/.test(gate), 'البوابة بتقرا قرارات المراجعة — المفروض لأ');
}

if (fail) { console.log('marsad-dataset.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-dataset.test.js: ' + n + ' تحقق');

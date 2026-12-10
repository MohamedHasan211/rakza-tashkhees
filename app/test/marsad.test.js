/* marsad.test.js — مرصد: الطابور والنبضة على القرص.
   لو marsad/store.js اتشال، الاختبار بيفشل. وبيتأكد إن النبضة بتتكتب بالشكل اللي
   المشرف بيقراه (ts + state) — يعني الحالة اللي الكارت بيعرضها ليها مصدر حقيقي. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./_paths');
const path0 = require('path');
const { Store } = require(path0.join(P.marsadDir, 'store.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'marsad-test-'));
const store = new Store(root);

/* الطابور: إضافة شغلانة، وبعدها nextJob بيرجّعها، وبعد ما تخلص مابتترجعش تاني */
const job = store.addJob({ source: 'f.mp4', kind: 'local-video', sourceUrl: '' });
ok(job && job.id, 'الشغلانة اتضافت من غير معرّف');
const next = store.nextJob();
ok(next && next.id === job.id, 'nextJob مارجّعش الشغلانة اللي اتضافت');
store.updateJob(job.id, { state: 'done' });
ok(store.nextJob() === null, 'شغلانة خلصت رجعت تاني في الطابور');

/* النبضة: الملف اللي المشرف بيقراه */
store.heartbeat({ state: 'idle', job: null });
const hb = JSON.parse(fs.readFileSync(path.join(root, 'heartbeat.json'), 'utf8'));
ok(hb.state === 'idle', 'النبضة مش مسجلة الحالة');
ok(typeof hb.ts === 'string' && !isNaN(new Date(hb.ts).getTime()), 'النبضة من غير وقت صالح');
ok(typeof hb.pid === 'number', 'النبضة من غير رقم العملية');

/* المكتبة: ملف منفصل عن الطابور، وبيتقري زي ما هو */
store.saveItems({ items: [{ id: 'i1', title: 'مصدر' }] });
ok(store.items().items.length === 1, 'المكتبة مش محفوظة');

fs.rmSync(root, { recursive: true, force: true });
if (fail) { console.log('marsad.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad.test.js: ' + n + ' تحقق');

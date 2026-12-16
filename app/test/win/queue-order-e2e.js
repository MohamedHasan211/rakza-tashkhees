/* queue-order-e2e.js — الترتيب وهو بيتغيّر والعامل شغال، وبعد إعادة التشغيل.

   بيتشغّل كعملية لوحده (من marsad-queue-progress.test.js) لأنه محتاج async حقيقي:
   سيرفر محلي بيرد ببطء، وعامل حقيقي بياخد الشغلانة، وإحنا بنقدّم شغلانة في النص.

   بيطبع سطور PASS/FAIL، وآخر سطر «queue-order-e2e: N تحقق»، وبيرجع 1 لو فيه فشل. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const APP_DIR = path.resolve(__dirname, '..', '..');
const { Store } = require(path.join(APP_DIR, 'marsad', 'store.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) { n++; console.log('PASS  ' + m); } else { fail++; console.log('FAIL  ' + m); } }
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

(async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-qorder-'));
  const rolePath = path.join(dir, 'role.json');
  fs.writeFileSync(rolePath, JSON.stringify({ name: 'rakza', storage: './data', browserProfile: './prof', collectors: ['books'], measures: [] }));
  const root = path.join(dir, 'data');
  const body = Buffer.from('فقرة أولى فيها كلام كتير عن حاجة مهمة في الموضوع ده.\n\nفقرة تانية فيها كلام تاني خالص عن حاجة تانية تماماً ومختلفة.');

  const server = http.createServer(function (req, res) {
    setTimeout(function () {
      res.writeHead(200, { 'content-type': 'text/plain', 'content-length': String(body.length) });
      res.end(body);
    }, 2500);
  });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  const port = server.address().port;

  const store = new Store(root);
  const mk = function (i) {
    const u = 'http://127.0.0.1:' + port + '/book' + i + '.txt';
    return store.addJob({ kind: 'book', source: u, sourceUrl: u, title: 'كتاب ' + i });
  };
  const first = mk(1), second = mk(2), urgent = mk(3);
  ok(store.queue().jobs.map(function (j) { return j.id; }).join(',') === [first.id, second.id, urgent.id].join(','),
    'الطابور اتبني بالترتيب: ' + [first.id, second.id, urgent.id].join(','));

  const worker = spawn(process.execPath, [path.join(APP_DIR, 'marsad', 'worker.js'), rolePath], { stdio: 'ignore' });
  const waitFor = async function (fn, ms) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(150); }
    return false;
  };
  try {
    ok(await waitFor(function () { return store.queue().jobs.some(function (j) { return j.state === 'running'; }); }, 20000),
      'العامل الحقيقي بدأ شغلانة');
    const runningNow = store.queue().jobs.filter(function (j) { return j.state === 'running'; })[0];
    ok(runningNow && runningNow.id === first.id, 'بدأ بالأول في الترتيب (' + (runningNow && runningNow.id) + ')');

    const before = store.queue().jobs.filter(function (j) { return j.state === 'queued'; }).map(function (j) { return j.id; });
    store.prioritize(urgent.id);
    const after = store.queue().jobs.filter(function (j) { return j.state === 'queued'; }).map(function (j) { return j.id; });
    ok(after[0] === urgent.id, 'التقديم أثناء الشغل حط العاجلة أول المستنية (' + before.join(',') + ' → ' + after.join(',') + ')');
    ok(store.getJob(runningNow.id).state === 'running', 'والشغلانة اللي بتشتغل مالمستهاش');

    const reopened = new Store(root);
    const q2 = reopened.queue().jobs.filter(function (j) { return j.state === 'queued'; });
    ok(q2.length && q2[0].id === urgent.id, 'الترتيب عاش بعد إعادة التشغيل (Store جديد على نفس الملف)');

    ok(await waitFor(function () {
      return store.queue().jobs.filter(function (j) { return j.state === 'done' || j.state === 'awaiting_review'; }).length >= 3;
    }, 120000), 'التلاتة خلصوا بعد التقديم');

    const logTxt = (function () { try { return fs.readFileSync(path.join(root, 'worker.log'), 'utf8'); } catch (e) { return ''; } })();
    const order = [];
    logTxt.split('\n').forEach(function (line) {
      const m = /"event":"book-fetched","job":"(job-[^"]+)"/.exec(line);
      if (m) order.push(m[1]);
    });
    ok(order.length >= 2 && order[0] === first.id && order[1] === urgent.id,
      'العامل خد العاجلة بعد اللي كانت شغالة، وقبل التانية اللي كانت قبلها (' + order.join(',') + ')');

    /* الشغل اللي خلص محفوظ: إعادة تشغيل العامل مابتلمسش الشغل المخلص */
    const doneStates = store.queue().jobs.filter(function (j) { return j.state === 'done' || j.state === 'awaiting_review'; }).length;
    ok(doneStates === 3, 'التلاتة حالتهم النهائية محفوظة (' + doneStates + '/3)');
  } finally {
    try { worker.kill('SIGKILL'); } catch (e) {}
    try { server.close(); } catch (e) {}
  }

  console.log('');
  console.log('queue-order-e2e: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.log('FAIL  انفجار: ' + String(e && e.message || e));
  process.exit(1);
});

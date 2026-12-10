/* اختبار تنزيل الموديل: بيقطع النت في النص، ويتأكد إنه بيكمّل من حيث وقف
   (طلب Range) وإن المقاس النهائي مطابق. الكود اللي بيتاخد هو نفسه اللي في main.js. */
const P = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const src = fs.readFileSync(P.mainFile, 'utf8');
const start = src.indexOf('function download(url, dest, onProgress, expectedBytes) {');
const tail = '  })();\n}\n';
const end = src.indexOf(tail, start) + tail.length;
if (start < 0 || end <= start) { console.log('FAIL: download() مش موجود في main.js'); process.exit(1); }
const body = src.slice(start, end);
const factory = new Function('https', 'fs', 'log', 'path', body + '\nreturn download;');
const logs = [];
const download = factory({ get: (u, o, cb) => http.get(u, o, cb) }, fs, (m) => logs.push(m), path);

const SIZE = 2 * 1024 * 1024;
const payload = Buffer.alloc(SIZE);
for (let i = 0; i < SIZE; i++) payload[i] = i % 251;

let rangeRequests = [];
let hits = 0;
const server = http.createServer((req, res) => {
  hits++;
  const range = req.headers.range;
  if (range) rangeRequests.push(range);
  let from = 0;
  if (range) { const m = range.match(/bytes=(\d+)-/); if (m) from = Number(m[1]); }
  if (from >= SIZE) { res.writeHead(416); return res.end(); }
  res.writeHead(from > 0 ? 206 : 200, {
    'Content-Length': String(SIZE - from),
    'Content-Range': 'bytes ' + from + '-' + (SIZE - 1) + '/' + SIZE
  });
  if (hits === 1) {
    /* أول محاولة: نبعت 600 كيلو ونقطع الاتصال زي ما النت بيقطع */
    res.write(payload.slice(from, from + 600 * 1024), () => setTimeout(() => res.destroy(), 30));
  } else {
    res.end(payload.slice(from));
  }
});

function ok(c, n) { if (c) { console.log('ok  ' + n); } else { console.log('FAIL ' + n); fails++; } }
let fails = 0;

server.listen(0, async () => {
  const port = server.address().port;
  const dest = path.join(os.tmpdir(), 'rakza-dl-test.bin');
  try { fs.unlinkSync(dest); } catch (e) {}
  try { fs.unlinkSync(dest + '.part'); } catch (e) {}
  let lastPct = 0;
  const t0 = Date.now();
  try {
    const r = await download('http://127.0.0.1:' + port + '/ggml-small.bin', dest, (p) => { if (p.total) lastPct = Math.round(p.received / p.total * 100); }, SIZE);
    ok(fs.statSync(dest).size === SIZE, 'المقاس النهائي ' + SIZE);
    ok(fs.readFileSync(dest).equals(payload), 'المحتوى مطابق بايت ببايت');
    ok(rangeRequests.length >= 1, 'طلب Range واحد على الأقل (' + rangeRequests.join(',') + ')');
    ok(r.attempts >= 2, 'عدّد المحاولات بعد القطع: ' + r.attempts);
    ok(!fs.existsSync(dest + '.part'), 'مفيش ملف ناقص بعد النجاح');
    console.log('     وقت التنزيل ' + (Date.now() - t0) + 'ms، آخر نسبة معروضة ' + lastPct + '٪');
  } catch (e) {
    ok(false, 'التنزيل كمّل: ' + e.message);
  }
  /* مقاس غلط لازم يفشل */
  try { fs.unlinkSync(dest); } catch (e) {}
  try {
    await download('http://127.0.0.1:' + port + '/ggml-small.bin', dest, () => {}, SIZE + 10);
    ok(false, 'المقاس الغلط المفروض يفشل');
  } catch (e) {
    ok(true, 'المقاس الغلط اتفشل: ' + String(e.message).slice(0, 40));
  }
  server.close();
  console.log(fails ? fails + ' failed' : 'كل الاختبارات عدّت');
  process.exit(fails ? 1 : 0);
});

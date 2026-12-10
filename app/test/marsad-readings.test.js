/* marsad-readings.test.js — المرصد بيسجّل قراءة حقيقية على القرص، والكارت بيقيس عمرها.
   لو marsad-supervisor.js مالوش قراءات، الاختبار بيفشل. ولو القراءة القديمة مبتتحسبش «متوقف»، بيفشل. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./_paths');
const { createSupervisor } = require(path.join(P.appDir, 'marsad-supervisor.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'marsad-read-'));
const sup = createSupervisor({ app: { on: function () {} }, userDir: userDir, appDir: P.root, log: function () {} });

ok(sup.READING_INTERVAL_MS === 60000, 'الفترة مش ٦٠ ثانية: ' + sup.READING_INTERVAL_MS);

sup.start();
const file = path.join(userDir, 'marsad-data', 'rakza', 'readings.json');
ok(fs.existsSync(file), 'مفيش ملف قراءات على القرص بعد التشغيل');

const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
ok(Array.isArray(doc.readings) && doc.readings.length >= 1, 'مفيش قراءة واحدة مسجلة');
ok(doc.readings[0].kind === 'app-start', 'أول قراءة مش مسجلة كبداية تشغيل: ' + doc.readings[0].kind);
ok(typeof doc.readings[0].ts === 'string' && !isNaN(new Date(doc.readings[0].ts).getTime()), 'القراءة من غير وقت صالح');

const fresh = sup.readings();
ok(fresh.stalled === false, 'قراءة جديدة اتحسبت متوقفة');
ok(fresh.ageMs !== null && fresh.ageMs < 60000, 'عمر القراءة غلط: ' + fresh.ageMs);

/* قراءة قديمة (٣ ساعات) = متوقف */
const old = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
doc.readings.push({ ts: old, kind: 'tick', state: 'running', pid: null, restarts: 0, heartbeatAgeMs: 0, heartbeatState: 'idle', note: '' });
fs.writeFileSync(file, JSON.stringify(doc));
const stalled = sup.readings();
ok(stalled.stalled === true, 'قراءة عمرها ٣ ساعات ماحسبتش متوقفة');
ok(stalled.sinceTs === old, 'وقت التوقف مش وقت آخر قراءة');

sup.stop();
const after = JSON.parse(fs.readFileSync(file, 'utf8'));
ok(after.readings.some(function (r) { return r.kind === 'app-stop'; }), 'مفيش قراءة إقفال مسجلة');

fs.rmSync(userDir, { recursive: true, force: true });
if (fail) { console.log('marsad-readings.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-readings.test.js: ' + n + ' تحقق');

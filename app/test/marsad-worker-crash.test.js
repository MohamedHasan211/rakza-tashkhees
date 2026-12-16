/* marsad-worker-crash.test.js — العامل اللي بيموت من غير سطر.

   من جهاز محمد (١٦ ديسمبر): worker.log فيه ٤٩ سطر كلهم «بدأ العامل»، ٨ بدايات في
   أقل من ثانية، وولا سطر نتيجة ولا خطأ، وworker.stdout صفر بايت. يعني العامل بيقوم
   ويموت فورًا، والسبب مش متسجل. الاختبار ده بيثبت إن الموت بقى ليه سطر: انفجار
   وقت التحميل، وانفجار في الشغل، ونتيجة لكل محاولة سحب. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const PATHS = require('./_paths');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const WORKER = path.join(PATHS.marsadDir, 'worker.js');
function fixture(role) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-crash-'));
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad-data', 'rakza'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify(role));
  return t;
}
function run(t, env) {
  try {
    execFileSync(process.execPath, [WORKER, path.join(t, 'marsad', 'role.json'), 'once'],
      { encoding: 'utf8', timeout: 30000, env: Object.assign({}, process.env, env || {}) });
  } catch (e) { /* الخروج بغير صفر هو المتوقع في حالات العطل */ }
  /* انفجار التحميل بيتكتب جنب ملف الدور (قبل ما نعرف مجلد البيانات)، وانفجار
     الشغل بيتكتب في مجلد البيانات. بنقرا الاتنين. */
  return [path.join(t, 'marsad-data', 'rakza', 'worker.log'), path.join(t, 'marsad', 'worker.log')]
    .filter(function (p) { return fs.existsSync(p); })
    .map(function (p) { return fs.readFileSync(p, 'utf8'); }).join('');
}

/* ---------- ١) انفجار وقت التحميل: ملف دور ناقص ---------- */
{
  const t = fixture({ name: 'rakza', storage: '../marsad-data/rakza', collectors: [], measures: [] });
  const log = run(t, { RAKZA_WORKER_FAULT: '1' });
  ok(/worker-boot-crash/.test(log), 'انفجار وقت التحميل ماسجّلش سطر: ' + log.slice(0, 120));
  ok(/browserProfile|الدور ناقص/.test(log), 'سبب انفجار التحميل مش مكتوب');
  ok(/"stack"/.test(log), 'مفيش stack — السبب مش هيتعرف');
  ok(new RegExp('"pid":\\d+').test(log), 'مفيش pid في سطر الانفجار');
}

/* ---------- ٢) انفجار في الشغل بعد ما العامل بدأ ---------- */
{
  const t = fixture({ name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza', collectors: [], measures: [] });
  const log = run(t, { RAKZA_WORKER_FAULT: '1' });
  ok(/worker-started/.test(log), 'العامل مابدأش أصلاً');
  ok(/worker-crash/.test(log), 'انفجار بعد البداية ماسجّلش سطر');
  ok(/عطل محقون|worker-crash/.test(log) && /"stack"/.test(log), 'سبب الانفجار مش مكتوب');
}

/* ---------- ٣) نتيجة لكل محاولة سحب ---------- */
{
  const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-attempts-'));
  const file = path.join(t, 'collector.json');
  fs.writeFileSync(file, JSON.stringify({
    sources: [{ url: 'https://example.org/feed/', kind: 'feed', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0 }],
    requests: []
  }));
  const events = [];
  const src = createSources({
    root: t, file: file, log: function (o) { events.push(o); },
    get: async function () { throw Object.assign(new Error('boom'), { code: 'ECONNRESET' }); }
  });
  src.cycle({}).then(function () {
    const att = events.filter(function (e) { return e.event === 'fetch-attempt'; });
    ok(att.length === 1, 'مفيش سطر نتيجة للمحاولة (' + att.length + ')');
    ok(att[0] && att[0].ok === false && /اتقطع/.test(att[0].why), 'نتيجة المحاولة مش بتقول فشلت وليه');
    ok(events.some(function (e) { return e.event === 'collect-cycle'; }), 'مفيش سطر نهاية دورة');
    const w = fs.readFileSync(WORKER, 'utf8');
    ok(/event: 'collect-done'/.test(w), 'مفيش سطر نهاية سحب في العامل');
    console.log('marsad-worker-crash.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
    if (fail) process.exit(1);
  }).catch(function (e) { console.log('FAIL: ' + (e && e.message)); process.exit(1); });
}

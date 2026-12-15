/* marsad-tools.test.js — مرصد مايسكتش:
   ١) أداة ناقصة (ffmpeg/ffprobe/whisper/tesseract) بترجع سبب عربي + الأماكن اللي دوّرنا فيها + فين يحطها.
   ٢) العامل بيفشل الشغلانة برسالة، مش بيطلّع ناتج فاضي.
   ٣) OCR بيرمي لو الأداة مش موجودة (مش يرجّع نص فاضي).
   ٤) المراجعة: بنود مستنية قرار بتتحفظ على القرص، والقرار بيتحفظ ومابيتوهش. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const B = require(path.join(PATHS.marsadDir, 'binaries.js'));
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));

/* ١) كل حاجة ناقصة: رسالة عربي فيها مكان الحط */
{
  const r = B.resolve({ appDir: '/nonexistent', userDir: '/tmp/nouser', env: { PATH: '/nonexistent' } });
  ok(r.canRun === false, 'قال إنه شغال وهو مفيش أدوات');
  const tools = r.missing.map(function (m) { return m.tool; });
  ['ffmpeg', 'ffprobe', 'whisper', 'whisper-model'].forEach(function (t) {
    ok(tools.indexOf(t) >= 0, 'أداة ناقصة مش مذكورة: ' + t);
  });
  r.missing.forEach(function (m) {
    ok(typeof m.why === 'string' && /[\u0600-\u06FF]/.test(m.why), 'سبب ناقص مش عربي: ' + m.tool);
    ok(typeof m.fix === 'string' && m.fix.length > 5, 'مكان الحط ناقص: ' + m.tool);
    ok(Array.isArray(m.tried) && m.tried.length > 0, 'الأماكن اللي دوّرنا فيها ناقصة: ' + m.tool);
  });
}

/* ٢) أدوات موجودة: بتتقرا وبتتحط في بيئة العامل */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bins-'));
  const dir = path.join(tmp, 'vendor', 'ffmpeg');
  fs.mkdirSync(dir, { recursive: true });
  ['ffmpeg', 'ffprobe', 'tesseract'].forEach(function (t) {
    fs.writeFileSync(path.join(dir, t + (process.platform === 'win32' ? '.exe' : '')), '#!/bin/sh\n');
  });
  const r = B.resolve({ appDir: tmp, userDir: tmp, env: { PATH: '/nonexistent' } });
  ok(r.canRun === true, 'الأدوات موجودة وقال مش قادر يشغّل');
  const env = B.envFor(r);
  ok(env.MARSAD_FFMPEG === r.ffmpeg && env.MARSAD_FFPROBE === r.ffprobe, 'الأدوات مش داخلة بيئة العامل');
  ok(env.MARSAD_TESSERACT === r.tesseract, 'tesseract مش داخل بيئة العامل');
  ok(r.missing.every(function (m) { return m.tool !== 'ffmpeg' && m.tool !== 'ffprobe'; }), 'قال ffmpeg ناقص وهو موجود');
}

/* ٣) OCR بيرمي بدل ما يرجّع فاضي */
{
  const src = fs.readFileSync(path.join(PATHS.marsadDir, 'ingest.js'), 'utf8');
  const block = src.slice(src.indexOf('async function ocr('), src.indexOf('function overlap('));
  ok(block.indexOf('return \'\'') < 0, 'OCR لسه بيرجّع نص فاضي لما يفشل');
  ok(block.indexOf('await run(') >= 0, 'OCR مش بينادي الأداة');
  const wsrc = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(wsrc.indexOf('missingTools') >= 0 && wsrc.indexOf("state: 'failed'") >= 0, 'العامل مابيفشلش الشغلانة لما الأدوات ناقصة');
  ok(wsrc.indexOf('toolsMessage') >= 0, 'مفيش رسالة عربي للأدوات الناقصة');
}

/* ٤) المراجعة على القرص */
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'marsad-rev-'));
  const s = new Store(root);
  const job = s.addJob({ source: '/tmp/v.mp4', kind: 'local-video', sourceUrl: 'https://ex.com/v' });
  const textDir = path.join(root, 'text', job.id);
  fs.mkdirSync(textDir, { recursive: true });
  const gatePath = path.join(textDir, 'gate.json');
  fs.writeFileSync(gatePath, JSON.stringify([
    { scene: 1, start: 0, end: 4, text: 'بند محتاج قرار', state: 'escalate', reasons: ['مصدر واحد'] },
    { scene: 2, start: 4, end: 9, text: 'بند عادي', state: 'accepted', reasons: [] }
  ]));
  const q = s.queue();
  q.jobs[0].artifacts = { gate: gatePath };
  s.saveQueue(q);

  /* البوابة بقت إعداد مفتوح: المقبول بيظهر في الشاdة كمان (عشان يشوف اللي دخل منين)،
     بس «مستني قرارك» بيفضل البنود اللي محتاجة قراره بس. */
  const rev = s.review();
  ok(rev.count === 2, 'عدد بنود المراجعة ' + rev.count + ' مش ٢');
  ok(rev.items[0].source === 'https://ex.com/v', 'مصدر البند مش مكتوب');
  ok(rev.items[0].state === 'escalate', 'حالة البند مش زي البوابة');
  ok(rev.items.some(function (x) { return x.state === 'accepted'; }), 'البند المقبول مش ظاهر في المراجعة');
  ok(rev.waiting === 1, 'مفيش بند مستني');

  s.decide(rev.items[0].id, 'accept', 'يدخل');
  const again = new Store(root).review();
  ok(again.items[0].decision && again.items[0].decision.action === 'accept', 'القرار ماحفظش على القرص');
  ok(again.waiting === 0, 'البند لسه مستني بعد القرار');
  ok(again.items[0].decision.at, 'القرار من غير وقت');
}


/* ٥) التايم لاين بيقول نسخته: عقد السكيما محتاج رقم */
{
  const src = fs.readFileSync(path.join(PATHS.marsadDir, 'ingest.js'), 'utf8');
  ok(/schema:\s*'rakza-timeline\/1'/.test(src), 'التايم لاين مش بيحمل رقم السكيما rakza-timeline/1');
}

if (fail) { console.log('marsad-tools.test.js: ' + fail + ' فشل من ' + (n + fail)); process.exit(1); }
console.log('marsad-tools.test.js: ' + n + ' تحقق');

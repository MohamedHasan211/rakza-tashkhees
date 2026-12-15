/* marsad-tray.test.js — أيقونة التربيز: الحالة بكلام، وقرار الإغلاق، والتوصيل.

   السبب: من 1.2.53 البرنامج بيفضل عايش في التربيز بعد ما النافذة تتخفي، والأيقونة
   هي سطح التحكم الوحيد. لو الأيقونة كدبت (قالت «شغال» والعامل ميت) محمد مش هيعرف
   إلا لما يفتح النافذة، وده بالظبط اللي بنحاول نمنعه.

   الاختبار بيفشل لو: الحالة اتجملت، أو «اقفل» مابقاش يفضل قافل (wanted)، أو
   النافذة رجعت تقفل بدل ما تتخفي، أو التوصيل نفسه اتشال من main/preload/ui. */
'use strict';
const fs = require('fs');
const path = require('path');
const PATHS = require('./_paths');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const T = require(path.join(PATHS.marsadDir, 'tray.js'));

/* ---------- ١) الحالة بكلام: الحقيقة مش التجamel ---------- */
{
  ok(T.stateWord({ state: 'running', heartbeat: { fresh: true, job: 'job-7' } }) === 'شغالة على شغلانة',
    'شغالة على شغلانة لازم تتقال كده');
  ok(T.stateWord({ state: 'running', heartbeat: { fresh: true, job: null } }) === 'شغالة ومستنية شغل',
    'شغالة من غير شغلانة = مستنية');
  ok(T.stateWord({ state: 'running', heartbeat: { fresh: false } }) === 'شغالة بس مش بتبعت نبضة',
    'شغالة ونبضتها واقفة لازم تتقال صريح — مش تتجمل');
  ok(T.stateWord({ state: 'running', heartbeat: null }) === 'شغالة بس مش بتبعت نبضة',
    'من غير نبضة خالص = مش بتبعت نبضة');
  ok(T.stateWord({ state: 'failed' }) === 'وقعت', 'الحالة الفاشلة تتقال «وقعت»');
  ok(T.stateWord({ state: 'stopped' }) === 'واقفة', 'الواقفة تتقال «واقفة»');
  ok(T.stateWord({ state: 'off' }) === 'مقفولة', 'المقفولة من الإعدادات تتقال «مقفولة»');
  ok(T.title({ state: 'failed' }).indexOf('وقعت') >= 0, 'عنوان الأيقونة بيحمل الحالة');
}

/* ---------- ٢) القائمة: كل اللي محتاجه موجود، وبيتنفّذ ---------- */
{
  let called = {};
  const actions = {
    pause: function () { called.pause = true; },
    resume: function () { called.resume = true; },
    open: function () { called.open = true; },
    quitMarsad: function () { called.quitMarsad = true; },
    quitApp: function () { called.quitApp = true; }
  };
  const running = T.menuTemplate({ state: 'running', heartbeat: { fresh: true, job: 'j1' }, pid: 4242, queue: { pending: 3 } }, actions);
  const labels = running.map(function (i) { return String(i.label || i.type || ''); }).join(' | ');
  ok(/شغالة على شغلانة/.test(labels), 'القائمة بتقول الحالة: ' + labels);
  ok(/مستني: 3/.test(labels), 'القائمة بتقول كام مستني');
  ok(/PID 4242/.test(labels), 'القائمة بتقول PID');
  ok(/إيقاف مرصد/.test(labels), 'لما شغالة: زرار إيقاف');
  ok(/اقفل مرصد/.test(labels) && /اقفل راكزا/.test(labels), 'الخروجين موجودين ومفصولين');
  ok(/افتح راكزا/.test(labels), 'زرار فتح النافذة');
  running.filter(function (i) { return i.click; }).forEach(function (i) { i.click(); });
  ok(called.pause && called.open && called.quitMarsad && called.quitApp, 'كل زرار بينفّذ اللي مكتوب عليه: ' + JSON.stringify(called));

  const stopped = T.menuTemplate({ state: 'stopped' }, actions);
  const sl = stopped.map(function (i) { return String(i.label || ''); }).join(' | ');
  ok(/تشغيل مرصد/.test(sl) && !/إيقاف مرصد/.test(sl), 'لما واقفة: زرار تشغيل بس');
}

/* ---------- ٣) قرار الإغلاق ---------- */
{
  ok(T.decideClose({ quitting: false, background: true }) === 'hide', 'الإعداد شغال: الإغلاق بيخفي');
  ok(T.decideClose({ quitting: false, background: false }) === 'quit', 'الإعداد مقفول: الإغلاق بيقفل زي الأول');
  ok(T.decideClose({ quitting: true, background: true }) === 'quit', 'الخروج الصريح بيقفل حتى لو الإعداد شغال');
  ok(T.decideClose({}) === 'hide', 'الافتراضي: يخفي');
}

/* ---------- ٤) التوصيل نفسه: الحارس اللي بيفشل لو اتشال ---------- */
{
  const main = fs.readFileSync(path.join(PATHS.appDir, 'main.js'), 'utf8');
  ok(/new Tray\(/.test(main), 'مفيش أيقونة تربيز في main');
  ok(/tray\.setContextMenu\(/.test(main), 'الأيقونة من غير قائمة = مفيش تحكم');
  ok(/win\.on\('close'/.test(main) && /e\.preventDefault\(\)/.test(main), 'الإغلاق مابقاش يخفي النافذة');
  ok(/TRAY\.decideClose\(/.test(main), 'قرار الإغلاق مش من الدالة المتختبرة');
  ok(/--background/.test(main), 'مفيش بداية في الخلفية من ويندوز');
  ok(/setLoginItemSettings/.test(main), 'مفيش تسجيل مع ويندوز');
  ok(/marsadWanted/.test(main), '«اقفل مرصد» مش محفوظ — هيرجع لوحده');
  ok(/marsadBackground/.test(main) && /marsadStartWithWindows/.test(main), 'الإعدادين مش موجودين');
  ok(/marsad:bg-state/.test(main) && /marsad:bg'/.test(main), 'مفيش مسار للواجهة تقرا/تكتب الإعدادين');

  const preload = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
  ok(/bgState:/.test(preload) && /bg:/.test(preload), 'الواجهة مابتوصلش لإعدادات الخلفية');

  const uiParts = fs.readdirSync(path.join(PATHS.appDir, 'ui', '_parts')).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); });
  const ui = uiParts.map(function (f) { return fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', f), 'utf8'); }).join('\n');
  ok(/مرصد يبدأ مع ويندوز/.test(ui), 'مفتاح «يبدأ مع ويندوز» مش ظاهر للمستخدم');
  ok(/يكمّل والبرنامج مقفول/.test(ui), 'مفتاح «يكمّل والبرنامج مقفول» مش ظاهر للمستخدم');
  ok(/مايرجعش لوحده/.test(ui), 'مفيش كلام بيقول إن «اقفل» قافل فعلاً');

  const pkg = JSON.parse(fs.readFileSync(path.join(PATHS.appDir, 'package.json'), 'utf8'));
  ok(/^1\.2\./.test(String(pkg.version)), 'الإصدار لازم يكون 1.2.x (طلع ' + pkg.version + ')');
}

console.log('marsad-tray.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);

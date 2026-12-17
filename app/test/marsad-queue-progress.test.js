/* marsad-queue-progress.test.js — الترتيب في إيد محمد، والتقدّم من الشغل اللي خلص فعلاً.

   طلبه (١٦ ديسمبر): «اريد ان اتحكم في ترتيب المصادر والطابور الذي يقرأه… عند اضافه
   مصدر واريده عاجل يمكنني تقديمه بشكل يدوي» + «اريد رؤية شريط عن تقدم عمل مرصد
   لاتأكد انه يعمل، بشرط الا يكون هناك خداع او غش».

   يعني اختبارين مختلفين:
   ١) الطابور: العامل بياخد اللي محمد قدّمه، والشغلانة اللي بتشتغل مابتتقطعش.
   ٢) التقدّم: النسبة بتتحسب من الخطوات اللي خلصت في سجل الشغلانة، ومفيش نسبة لما
      الإجمالي مش معروف. الاختبار بيفشل لو ظهر رقم من غير خطوات وراه. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
const progress = require(path.join(PATHS.marsadDir, 'progress.js'));

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }
const tmp = function () { return fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-q-')); };

/* ---------- ١) التقديم للدور الجاي ---------- */
{
  const store = new Store(tmp());
  const a = store.addJob({ kind: 'local-video', source: 'a.mp4' });
  const b = store.addJob({ kind: 'local-video', source: 'b.mp4' });
  const c = store.addJob({ kind: 'book', source: 'c.pdf' });
  ok(store.nextJob().id === a.id, 'من غير تقديم: أول واحد في الطابور');

  const moved = store.prioritize(c.id);
  ok(moved && moved.id === c.id, 'التقديم رجّع الشغلانة');
  ok(store.nextJob().id === c.id, 'بعد التقديم: العامل بياخد اللي محمد قدّمه (' + store.nextJob().id + ')');
  const q = store.queue().jobs.map(function (j) { return j.id; });
  ok(q[0] === c.id, 'والمقدَّمة بقت أول الطابور فعلاً: ' + q.join(','));
  ok(store.getJob(c.id).priorityAt, 'ووقت التقديم متسجل — الشاشة بتقول «مقدَّمة» من السجل مش من الذاكرة');

  /* التقديم مابيقطعش الشغلانة الشغالة */
  store.updateJob(a.id, { state: 'running', stage: 'probe' });
  store.prioritize(b.id);
  const running = store.queue().jobs.filter(function (j) { return j.state === 'running'; })[0];
  ok(running && running.id === a.id && running.stage === 'probe', 'الشغلانة اللي بتشتغل مابتتلمسش بالتقديم');
  ok(store.queue().jobs.filter(function (j) { return j.state === 'queued'; })[0].id === b.id,
    'والمقدَّمة بقت أول المستنية، والعامل هياخدها بعد الحالية');

  /* تحريك خطوة بين المستنية */
  const d = store.addJob({ kind: 'local-video', source: 'd.mp4' });
  const before = store.queue().jobs.filter(function (j) { return j.state === 'queued'; }).map(function (j) { return j.id; });
  store.moveJob(d.id, 'up');
  const after = store.queue().jobs.filter(function (j) { return j.state === 'queued'; }).map(function (j) { return j.id; });
  ok(after.indexOf(d.id) === before.indexOf(d.id) - 1, 'التحريك لفوق بيقدّم خطوة واحدة: ' + before.join(',') + ' → ' + after.join(','));
  store.moveJob(d.id, 'down');
  const back = store.queue().jobs.filter(function (j) { return j.state === 'queued'; }).map(function (j) { return j.id; });
  ok(back.join(',') === before.join(','), 'والتحريك لتحت بيرجّعه');
  ok(store.moveJob(a.id, 'up') === null || store.queue().jobs.filter(function (j) { return j.id === a.id; })[0].state === 'running',
    'شغلانة بتشتغل مابتتحركش في الطابور');
}

/* ---------- ٢) التقدّم: من الخطوات اللي خلصت، مش من الساعة ---------- */
{
  const base = { id: 'j1', kind: 'local-video', state: 'running', stage: 'scenes', done: { probe: 1, captions: 1 } };
  const p1 = progress.progressOf(base);
  ok(p1.known === true && p1.total === 8, 'الفيديو المحلي: ٨ خطوات معروفة (' + p1.total + ')');
  ok(p1.done === 3, 'خلص probe + captions (بياخدوا مكان audio/transcribe) + scenes الجارية لأ — طلع ' + p1.done);
  ok(p1.percent === 38, 'النسبة من الخطوات: ٣ من ٨ = ٣٨٪ (' + p1.percent + ')');
  ok(/خطوات خلصت: 3 من 8/.test(p1.label), 'الكلام بيقول الخطوة والإجمالي: ' + p1.label);

  const p2 = progress.progressOf({ id: 'j2', kind: 'local-video', state: 'running', stage: 'scenes', done: { probe: 1, audio: 1, transcribe: 1 } });
  ok(p2.done === 3, 'مسار التفريغ (audio+transcribe) بياخد نفس عدد خطوات مسار الكابشنز — النسبة ماتتغيرش عشان الملف كان معاه ترجمة');

  const finished = progress.progressOf({ id: 'j3', kind: 'book', state: 'done', done: { fetch: 1 } });
  ok(finished.percent === 100, 'شغلانة خلصت = ١٠٠٪ من غير ما نخمّن باقي الخطوات');

  /* البسط = اللي خلص، مش رقم المرحلة: شغلانة واقفة على «scenes» خلّصت خطوتين
     (probe + كابشنز) بتقول ٢، والمرحلة الجارية ماتتحسبش. */
  const atScenes = progress.progressOf({ id: 'j8', kind: 'local-video', state: 'running', stage: 'scenes', done: { probe: 1, captions: 1 } });
  ok(atScenes.done === 3 && atScenes.label.indexOf('خطوات خلصت: 3') === 0,
    'البسط خطوات خلصت فعلاً، مش ترتيب المرحلة (' + atScenes.label + ')');

  /* اللي وقف مابيوصلش ١٠٠٪ ومابيتقالش عليه شريط شغال */
  const failed = progress.progressOf({ id: 'j9', kind: 'local-video', state: 'failed', stage: 'scenes', done: { probe: 1, captions: 1, scenes: 1, motion: 1, ocr: 1, timeline: 1, axes: 1 } });
  ok(failed.stopped === true, 'الشغلانة الفاشلة بتتعلم إنها وقفت');
  ok(failed.percent < 100, 'الفاشلة مابتوصلش ١٠٠٪ (' + failed.percent + ')');
  ok(/وقفت عند خطوة/.test(failed.label), 'والكلام بيقول وقفت عند خطوة: ' + failed.label);
  const cappedJob = progress.progressOf({ id: 'j10', kind: 'book', state: 'capped', done: { fetch: 1, extract: 1 } });
  ok(cappedJob.stopped === true && cappedJob.percent < 100, 'اللي وقف عند السقف زي الفاشلة');

  const unknown = progress.progressOf({ id: 'j4', kind: 'something-new', state: 'running', stage: 'x', done: {} });
  ok(unknown.known === false && unknown.percent === null, 'نوع مش معروف = مفيش نسبة خالص (' + unknown.percent + ')');

  const queued = progress.progressOf({ id: 'j5', kind: 'book', state: 'queued', done: {} });
  ok(queued.percent === 0 && queued.known === true, 'مستنية = ٠٪ بخطوات معروفة');

  /* مفيش «باقي كام دقيقة» في أي مكان: الوقت مش معروف */
  const src = fs.readFileSync(path.join(PATHS.marsadDir, 'progress.js'), 'utf8');
  ok(!/minutes?|ETA|باقي|دقيقة/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'فيه تخمين وقت في progress.js');

  /* الحالة الحالية: من إمتى وهو في المرحلة دي */
  const now = Date.now();
  const line = progress.currentLine({ id: 'j6', state: 'running', stage: 'scenes', stageStartedAt: new Date(now - 65000).toISOString() }, now);
  ok(/scenes/.test(line) && /65 ثانية/.test(line), 'السطر بيقول المرحلة وعمرها: ' + line);
  ok(/مستنية/.test(progress.currentLine({ id: 'j7', state: 'queued' }, now)), 'المستنية بتتقال مستنية');
}

/* ---------- ٢ب) الترتيب أثناء ما العامل بياخد شغلانة، وبعد إعادة التشغيل ----------
   السيناريو ده محتاج async حقيقي (سيرفر بيرد ببطء + عامل حقيقي + تقديم في النص)،
   فبيتشغّل كعملية لوحده، ونتايجه بتتقرا هنا. */
{
  const { execFileSync } = require('child_process');
  let out = '';
  try {
    out = execFileSync(process.execPath, [path.join(PATHS.appDir, 'test', 'win', 'queue-order-e2e.js')], { encoding: 'utf8', timeout: 180000 });
  } catch (e) { out = String((e && e.stdout) || '') + String((e && e.stderr) || ''); }
  const pass = (out.match(/^PASS/gm) || []).length;
  const fails = (out.match(/^FAIL.*$/gm) || []);
  ok(pass >= 7 && fails.length === 0, 'السيناريو الحقيقي للترتيب عدّى (' + pass + ' PASS' + (fails.length ? ' · ' + fails.join(' | ') : '') + ')');
  ok(!/انفجار/.test(out), 'السيناريو مافيهوش انفجار');
}

/* ---------- ٣) التوصيل: وقت المرحلة بيتكتب لوحده، والمسار والواجهة ---------- */
{
  const store = new Store(tmp());
  const j = store.addJob({ kind: 'book', source: 'x.pdf' });
  store.updateJob(j.id, { state: 'running', stage: 'extract' });
  const t1 = store.getJob(j.id).stageStartedAt;
  ok(!!t1, 'وقت بداية المرحلة اتكتب مع تغيير المرحلة');
  store.updateJob(j.id, { stage: 'extract', note: 'نفس المرحلة' });
  ok(store.getJob(j.id).stageStartedAt === t1, 'تحديث تاني في نفس المرحلة مابيصفّرش الوقت');
  /* وقت قديم باليد، وبعدها مرحلة جديدة: لازم يتكتب وقت جديد (مقارنة مباشرة
     بين وقتين في نفس الملّي ثانية كانت هتطلع متساوية وتفشل الاختبار ظلم). */
  store.updateJob(j.id, { stageStartedAt: new Date(Date.now() - 60000).toISOString() });
  store.updateJob(j.id, { stage: 'timeline' });
  ok(new Date(store.getJob(j.id).stageStartedAt).getTime() > Date.now() - 5000,
    'مرحلة جديدة = وقت جديد (' + store.getJob(j.id).stageStartedAt + ')');

  const mainSrc = fs.readFileSync(path.join(PATHS.appDir, 'main.js'), 'utf8');
  ok(/marsad:prioritize/.test(mainSrc) && /marsad:move-job/.test(mainSrc), 'مفيش مسار للترتيب في main');
  /* الشكل اللي الشاشة بتقراه بقى بيتجمّع في marsad/view.js، وmain.js بيناديها.
     الاختبار بيسأل الدالة نفسها على طابور حقيقي، مش بيدوّر على نص في ملف. */
  const view = require(path.join(PATHS.marsadDir, 'view.js'));
  ok(/view\.queueView\(/.test(mainSrc), 'main.js مابيبعتش الطابور من marsad/view.js');
  const qv = view.queueView({ store: store, root: store.root, worker: { alive: false } });
  const qrow = qv.jobs.filter(function (x) { return x.id === j.id; })[0];
  ok(!!qrow && !!qrow.progress && qrow.progress.known === true, 'الطابور مابيبعتش التقدّم للواجهة');
  const preload = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
  ok(/prioritize:/.test(preload) && /moveJob:/.test(preload), 'الواجهة مابتوصلش للترتيب');

  const ui = fs.readdirSync(path.join(PATHS.appDir, 'ui', '_parts')).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
    .map(function (f) { return fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', f), 'utf8'); }).join('\n');
  ok(/قدّمه للدور الجاي/.test(ui), 'زرار التقديم مش في الشاشة');
  ok(/الشغل الحالي/.test(ui), 'مفيش سطر بيقول الشغل الحالي');
  ok(/مفيش نسبة/.test(ui), 'الشاشة مابتقولش ليه مفيش نسبة لما الإجمالي مجهول');
  ok(/مش وقت متوقع/.test(ui), 'الشاشة مابتفرّقش بين نسبة الخطوات ووقت متوقع');
}

/* ---------- ٣ب) كارت التقدّم في شاشة مرصد نفسها، وفوق كروت الإعداد ----------
   أول رندر حقيقي كشف ده: الكارت كان في كارت الحالة (marsadCard) وشاشة مرصد — اللي
   محمد بيفتحها — مكانتوش فيه، فكان التقدّم غير موجود في المكان اللي بيدور فيه. */
{
  const ui4 = fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', 'ui.4.txt'), 'utf8');
  const screen = ui4.slice(ui4.indexOf('function screenMarsad'), ui4.indexOf('function marsadCard'));
  ok(screen.indexOf('s.appendChild(marsadNowCard())') >= 0, 'كارت التقدّم مش مركّب في شاشة مرصد');
  const iNow = screen.indexOf('s.appendChild(marsadNowCard())');
  const iQueue = screen.indexOf('s.appendChild(qcard)');
  const iTools = screen.indexOf('s.appendChild(tcard)');
  ok(iNow >= 0 && iQueue > iNow, 'الطابور مش بعد كارت الحالة');
  ok(iTools > iQueue, 'الطابور لسه تحت كروت الإعداد — لازم فوقهم');
  const defs = (ui4.match(/function marsadNowCard\(\)/g) || []).length;
  ok(defs === 1, 'نسخة واحدة بس من كارت التقدّم (لقيت ' + defs + ')');
  ok(ui4.indexOf('card.appendChild(marsadNowCard())') >= 0, 'كارت الحالة مابيعيدش استخدام نفس الكارت');
  ok(!/paintProgress/.test(ui4), 'لسه فيه نسخة تانية من رسم التقدّم (paintProgress)');
  ok(/مفيش نسبة مكتملة/.test(ui4), 'الشاشة مابتقولش للواقف إن مفيش نسبة مكتملة');
  ok(/وقفت عند: ' \+ marsadStage/.test(ui4), 'سطر «وقفت عند» مش موجود في صف الفاشل');
}

/* ---------- ٤) الشاشة مابتخلطش التلاتة (من صور محمد، ١٦ ديسمبر) ---------- */
{
  const ui = fs.readdirSync(path.join(PATHS.appDir, 'ui', '_parts')).filter(function (f) { return /^ui\.\d+\.txt$/.test(f); })
    .map(function (f) { return fs.readFileSync(path.join(PATHS.appDir, 'ui', '_parts', f), 'utf8'); }).join('\n');
  /* المصادر: إعداد ≠ شغال دلوقتي ≠ آخر محاولة */
  ok(/السحب من النت:/.test(ui), 'حالة الإعداد (السحب) مش ظاهرة لوحدها');
  ok(/آخر محاولة نجحت/.test(ui) && /آخر محاولة فشلت/.test(ui), 'نتيجة آخر محاولة مش مكتوبة كحقيقة تاريخية');
  ok(/دلوقتي: ' \+ \(live \? 'بيتقرا' : 'مفيش شغل عليه'\)/.test(ui), 'الحالة اللحظية للمصدر مش منفصلة ومسمّاة صريح');
  ok(/fmtDate\(at\)/.test(ui) && /x\.lastAttempt/.test(ui), 'وقت آخر محاولة مش ظاهر من آخر محاولة نفسها');
  /* الطابور: اسم مفهوم + رقم الدور + مسار مختصر + وقت المحاولة الفاشلة */
  ok(/text: String\(j\.name \|\| ''\)/.test(ui), 'الصف مابيعرضش اسم مفهوم');
  ok(/queuedPos/.test(ui), 'مفيش رقم دور ظاهر في الطابور');
  ok(/j\.shortSource/.test(ui), 'المسار لسه بيتعرض كامل ومقصوص');
  ok(/محاولة سابقة فشلت/.test(ui) && /fmtDate\(j\.updatedAt\)/.test(ui), 'الفشل المحفوظ مابيبانش إنه محاولة سابقة ووقتها إمتى');

  const mainSrc = fs.readFileSync(path.join(PATHS.appDir, 'main.js'), 'utf8');
  /* الاسم والمسار المختصر بقوا بيتجمّعوا في marsad/view.js، وmain.js بيناديها */
  const viewMod = require(path.join(PATHS.marsadDir, 'view.js'));
  const vstore = new Store(tmp());
  const vjob = vstore.addJob({ kind: 'book', source: '/x/y.pdf', title: 'كتاب تجربة' });
  const vq = viewMod.queueView({ store: vstore, root: vstore.root, worker: { alive: false } });
  const vrow = vq.jobs.filter(function (x) { return x.id === vjob.id; })[0];
  ok(!!vrow && !!vrow.name && typeof vrow.shortSource === 'string', 'الطابور مابيبعتش الاسم والمسار المختصر');
  ok(/view\.queueView\(/.test(mainSrc), 'main.js مابيبعتش الطابور من marsad/view.js');
}

/* ---------- ٥) مفيش مسار جهاز في العيّنة اللي بتتحفظ ---------- */
{
  const seedSrc = fs.readFileSync(path.join(PATHS.appDir, 'test', 'win', 'seed-marsad.js'), 'utf8');
  ok(seedSrc.indexOf('AppData') < 0 && !/C:\\\\Users/.test(seedSrc) && seedSrc.indexOf('/tmp/') < 0,
    'العيّنة فيها مسار جهاز أو مجلد مستخدم');
}

console.log('marsad-queue-progress.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);

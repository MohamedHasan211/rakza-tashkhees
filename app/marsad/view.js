/* مرصد — الشاشة بتقرا من هنا.

   العيب اللي الملف ده بيقفله (١٧ ديسمبر، من كلام محمد): «المصادر والطابور مابيتقدموش
   ولا بيورّوا فشل — قاعدين زي ما هم». السبب إن الشاشة كان عندها تلات قراءات بس:
   نجحت / فشلت / «لسه ما اتحاولتش»، ومفيش ولا واحدة فيهم معناها «حاجة ماتعملتش
   والسبب كذا» ولا «مفيش عامل شغال أصلاً فمفيش حاجة هتتحرك». الصف كان بيفضل يقول
   نفس الكلام للأبد، وده بالظبط اللي بيتقري «مش شغال».

   القاعدة هنا: كل صف في الشاشة ليه:
   - نتيجة آخر مرة اتشاف فيها (نجح / فشل / ماتحاولش وليه / لسه ما اتشافش)،
   - وقت آخر مرة اتشاف فيها (مش وقت آخر نجاح بس)،
   - سبب مسمّى: من السجل لو السجل فيه سطر للمحاولة دي.
   ومكتوب فوق الصفين حالة العامل نفسه، لأن الصف اللي مستني ومفيش عامل شغال
   لازم يقول إن اللي ناقص هو العامل، مش إن المصدر «واقف».

   الموديول ده مابيعرفش Electron ولا واجهة: بياخد مجلد البيانات وحالة العامل
   وبيرجّع الشكل اللي main.js بيبعته للشاشة — عشان الاختبار يمشي على نفس الطريق. */
'use strict';
const fs = require('fs');
const path = require('path');
const workerLock = require('./workerlock');
const progress = require('./progress');

/* الرسالة العامة القديمة («حصل خطأ تقني») مابتسمّيش حاجة. لو هي المسجّلة،
   السبب الحقيقي بيتاخد من سطر المحاولة في سجل العامل. */
const GENERIC = /^(فشل الطلب:\s*)?حصل خطأ تقني( \([A-Za-z_]+\))?( — التفاصيل في السجل)?$/;

/* العامل بيكتب نبضة كل ٥ ثواني. قفل ماسكه عملية مابتكتبش نبضة من دقيقة =
   إما عملية واقفة (deadlock، أداة خارجية معلّقة) أو pid اتعاد استخدامه. الحالتين
   «مفيش شغل بيتحرك»، وممنوع تتقال «شغال» — ده نفس العيب اللي الشاشة كانت بتعمله. */
const HEARTBEAT_STALE_MS = 60 * 1000;
const LOG_TAIL_BYTES = 512 * 1024;
const LOG_SCAN_LINES = 4000;

/* آخر سطور سجل العامل، الأحدث الأول. الملف بيتقرا من آخره: العامل بيكتب فيه
   من غير سقف، وقراءة الملف كله كل ما الشاشة تتحدّث مش مناسبة. */
/* سجل التحميل بيتكتب جنب role.json (مجلد الدور)، مش في مجلد البيانات: العامل
   بيكتبه قبل ما يعرف مجلد البيانات أصلاً. الاتنين بيتقروا، والأحدث هو اللي بيتقال —
   من غير كده «وقع قبل ما يبدأ» بيبان كإنه مفيش سبب. */
function bootLogPath(root) {
  return path.resolve(String(root || ''), '..', '..', 'marsad', 'worker.log');
}

function logLines(root) {
  const file = path.join(String(root || ''), 'worker.log');
  let buf = '';
  try {
    const st = fs.statSync(file);
    const start = Math.max(0, st.size - LOG_TAIL_BYTES);
    const fd = fs.openSync(file, 'r');
    try {
      const len = st.size - start;
      const b = Buffer.alloc(len);
      fs.readSync(fd, b, 0, len, start);
      buf = b.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch (e) { return []; }
  const out = [];
  const lines = buf.split('\n');
  for (let i = lines.length - 1; i >= 0 && out.length < LOG_SCAN_LINES; i--) {
    const s = lines[i].trim();
    if (!s) continue;
    try { out.push(JSON.parse(s)); } catch (e) { /* سطر مقطوع: بيتعدى */ }
  }
  return out;
}

function lastLogLine(root) {
  const a = logLines(root);
  const b = logLines(path.resolve(String(root || ''), '..', '..', 'marsad'));
  const newest = function (x, y) {
    if (!x) return y; if (!y) return x;
    return new Date(y.ts || 0).getTime() >= new Date(x.ts || 0).getTime() ? y : x;
  };
  return newest(a.length ? a[0] : null, b.length ? b[0] : null);
}

/* سبب المحاولة من السجل: بنبص على سطور المحاولة اللي العامل بيكتبها بنفسه
   (`fetch-attempt` لكل مصدر، `job-failed` لكل شغلانة).

   قاعدتين، وكل واحدة اتكسرت قبل كده:
   ١) بناخد **أحدث** سطر للمصدر/الشغلانة ده، مش أحدث سطر فاشل. لو أحدث سطر نجاح،
      يبقى مفيش سبب فشل أحدث — وممنوع ننزل لسطر فشل أقدم ونقدّمه كإنه سبب المحاولة دي.
   ٢) السطر لازم يكون بعد المحاولة اللي بنشرحها (`after`). سطر أقدم من المحاولة
      بيوصف حاجة تانية، وممنوع يتقال كإنه سببها.

   اللي فاضل: بيرجّع فاضي، واللي فوق بيقول «مفيش سبب متسجل» بصراحة. */
const CAUSE_TOLERANCE_MS = 2000;
function causeFromLog(root, match) {
  const m = match || {};
  const after = m.after ? new Date(m.after).getTime() : null;
  const fresh = function (o) {
    if (after === null || !isFinite(after)) return true;
    const t = new Date(o.ts || 0).getTime();
    if (!isFinite(t)) return false;
    return t >= after - CAUSE_TOLERANCE_MS;
  };
  const lines = logLines(root);
  for (let i = 0; i < lines.length; i++) {
    const o = lines[i];
    if (m.url && o.event === 'fetch-attempt' && o.url === m.url) {
      /* أول سطر للمصدر ده = الأحدث. لو مش فشل، مفيش سبب فشل أحدث من المحاولة. */
      if (o.ok !== false) return '';
      if (!fresh(o)) return '';
      return String(o.why || '');
    }
    if (m.job && (o.event === 'job-failed' || o.event === 'job-failed-unrecorded') && o.job === m.job) {
      if (!fresh(o)) return '';
      return String(o.reason || o.why || '');
    }
  }
  return '';
}

/* السبب اللي بيتقال لما مفيش سبب متسجل للمحاولة نفسها. جملة واحدة، ومكتوب فيها
   إن اللي ناقص هو السطر — مش «نوع الخطأ مش معروف» ولا سبب قديم متنكر. */
const NO_CAUSE = 'مفيش سبب متسجل للمحاولة دي — مفيش سطر فشل بعدها في سجل العامل';

/* حالة العامل: القفل + النبضة + آخر سطر في سجله. المصدر الواحد للحقيقة هو القفل
   (العامل عملية مستقلة)، والقراءة وقت السؤال — مش آخر حاجة عرفناها. */
function workerState(root, status) {
  const st = status || null;
  let held = null;
  try { held = workerLock.readLock(root); } catch (e) { held = null; }
  let lockAlive = false;
  try { lockAlive = !!(held && held.pid && workerLock.alive(held.pid)); } catch (e) { lockAlive = false; }
  let hb = null;
  try {
    const h = JSON.parse(fs.readFileSync(path.join(String(root || ''), 'heartbeat.json'), 'utf8'));
    hb = {
      state: h.state || '', job: h.job || null, ts: h.ts || null,
      ageMs: h.ts ? Math.max(0, Date.now() - new Date(h.ts).getTime()) : null
    };
  } catch (e) { hb = null; }
  const last = lastLogLine(root);
  /* «شغال» = القفل ماسكه عملية حية *و* فيه نبضة جديدة. القفل لوحده مش دليل:
     عملية ميتة سايبة القفل، أو عملية واقفة مابتكتبش، الاتنين بيقولوا «شغال» وهما
     مش بيعملوا حاجة — وده بالظبط اللي محمد شافه. */
  const hbAge = hb ? hb.ageMs : null;
  const wedged = lockAlive && (hbAge === null || hbAge > HEARTBEAT_STALE_MS);
  const alive = lockAlive && !wedged;
  return {
    alive: alive,
    wedged: wedged,
    lockAlive: lockAlive,
    pid: lockAlive ? held.pid : 0,
    staleLockPid: (!lockAlive && held && held.pid) ? held.pid : 0,
    supervisor: st ? String(st.state || '') : '',
    wanted: st ? st.wanted !== false : true,
    lastError: st ? String(st.lastError || '') : '',
    heartbeat: hb,
    lastEvent: last ? String(last.event || '') : '',
    lastTs: last ? String(last.ts || '') : '',
    lastPid: last ? Number(last.pid || 0) : 0,
    /* السبب اللي العامل مات بيه (لو آخر سطر سبب). الشاشة بتقوله بدل «وقع» وبس. */
    lastCrash: (last && /crash|stream-write-failed/.test(String(last.event || ''))) ? String(last.error || '') : '',
    logPath: path.join(String(root || ''), 'worker.log'),
    bootLogPath: bootLogPath(root)
  };
}

function newer(a, b) {
  const ta = a ? new Date(a).getTime() : -1;
  const tb = b ? new Date(b).getTime() : -1;
  return ta >= tb;
}

/* صف مصدر واحد. الترتيب بين المحاولة والتخطّي بالوقت: الأحدث هو اللي بيتقال،
   والقديم بيتذكر معاه — مفيش واحدة بتغطي التانية في السكات. */
function sourceReport(root, rec, nowMs) {
  const r = rec || {};
  const att = r.lastAttempt || null;
  const skip = r.lastSkip || null;
  const lookedAt = r.lastLookedAt || null;
  const out = {
    state: 'never',
    tone: 'neutral',
    word: 'لسه ما اتحاولتش',
    at: null,
    /* since = وقت ما المصدر دخل القايمة. الصف اللي لسه ما اتشافش لسه له وقت
       في الشاشة، عشان مايبقاش كلام من غير تاريخ. */
    since: r.addedAt || null,
    lookedAt: lookedAt,
    why: '',
    whyFrom: '',
    tried: Number(r.tries || 0),
    lookedMsAgo: lookedAt ? Math.max(0, nowMs - new Date(lookedAt).getTime()) : null
  };
  if (skip && (!att || newer(skip.at, att.at))) {
    out.state = 'skipped';
    /* التخطّي المتعمَّد مش عطل: لونه محايد في الشاشة، والأحمر للفشل الحقيقي بس. */
    out.tone = 'neutral';
    out.word = 'آخر دورة: ماتحاولش';
    out.at = skip.at || null;
    out.why = String(skip.why || '');
    out.whyFrom = 'record';
    if (att) { out.previous = { at: att.at || null, ok: att.ok, why: String(att.why || '') }; }
    return out;
  }
  if (!att) {
    /* مصدر اتشاف في دورة ومااتحاولش ولا مرة: بنقول امتى اتشاف، عشان الصف
       مايفضلش بنفس الكلام من غير وقت. */
    if (lookedAt) out.why = String(r.lastSkip && r.lastSkip.why || '');
    return out;
  }
  out.at = att.at || r.lastFetchAt || null;
  /* «اتقرت ومفيش فيها حاجة تتقرا»: الصفحة رجعت ٢٠٠ والقراية نجحت، بس مفيش مادة.
     مش نجاح (علامة خضرا على لا شيء) ومش فشل (الموقع شغال) — حالة تالتة بجملتها،
     ونفس الجملة بتتكتب في سطر المحاولة في السجل. */
  if (att.empty === true) {
    out.state = 'empty';
    out.tone = 'neutral';
    out.word = 'اتقرت ومفيش فيها حاجة تتقرا';
    out.why = String(att.why || r.reason || '');
    out.whyFrom = out.why ? 'record' : '';
    out.op = String(att.op || '');
    out.code = String(att.code || '');
    out.status = (att.status === undefined ? null : att.status);
    return out;
  }
  if (att.ok === true) { out.state = 'ok'; out.tone = 'ok'; out.word = 'آخر محاولة نجحت'; return out; }
  if (att.ok === false) { out.state = 'fail'; out.tone = 'bad'; out.word = 'آخر محاولة فشلت'; }
  else { out.state = 'unknown'; out.tone = 'bad'; out.word = 'آخر محاولة: مش معروفة'; }
  out.why = String(att.why || r.reason || r.lastError || '');
  out.whyFrom = out.why ? 'record' : '';
  /* التفاصيل اللي بتخلّي السطر يجاوب: نوع المحاولة، كود الخطأ، وحالة الموقع */
  out.op = String(att.op || '');
  out.code = String(att.code || '');
  out.status = (att.status === undefined ? null : att.status);
  if (!out.why || GENERIC.test(out.why.trim())) {
    /* السطر لازم يكون بعد المحاولة نفسها — سطر أقدم بيوصف حاجة تانية */
    const fromLog = causeFromLog(root, { url: r.url, after: out.at });
    if (fromLog) { out.why = fromLog; out.whyFrom = 'log'; }
    else { out.why = NO_CAUSE; out.whyFrom = 'none'; }
  }
  return out;
}

/* أرقام عربية في الهيدر (الشاشة بتقرا أرقام عربية) */
function arNum(x) {
  return String(x).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
}

/* سطر عدّاد المصادر. مهم: الأرقام دي **تقسيم** لقايمة المصادر نفسها — كل مصدر
   في خانة واحدة بس — فمجموعها بيساوي عدد المصادر بالضرورة. قبل كده الشاشة كانت
   بتحسب تلات عدّادات لوحدها من نفس المصفوفة، ومحمد شاف «٤٠ مصدر · ٣٤ نجحت ·
   ٢٠ فشلت» ومجموعهم ٥٤ — رقم مستحيل، ورقم مالوش معنى أسوأ من مفيش رقم. */
function sourcesHeader(opts) {
  const o = opts || {};
  const s = o.summary || {};
  const total = Number(s.total || 0);
  const bits = ['السحب من النت: ' + (o.fetchOn === false ? 'مقفول من الإعدادات' : 'شغال')];
  bits.push(arNum(total) + ' مصدر في القايمة');
  bits.push('آخر محاولة نجحت: ' + arNum(s.ok || 0));
  bits.push('فشلت: ' + arNum(s.fail || 0));
  if (s.empty) bits.push('اتقرت ومفيش فيها حاجة: ' + arNum(s.empty));
  if (s.skipped) bits.push('اتخطّت: ' + arNum(s.skipped));
  if (s.unknown) bits.push('مش معروفة: ' + arNum(s.unknown));
  if (s.never) bits.push('لسه ما اتحاولتش: ' + arNum(s.never));
  return bits.join(' · ');
}

/* سطر «دلوقتي»: من progress.json اللي العامل بيكتبه وقت كل خطوة. لو العامل
   واقف بيقول كده؛ ولو مستني بيقول مستني إيه؛ ولو بيشتغل بيقول الخطوة والمصدر
   وعمرها. مفيش نسبة مئوية هنا لأنها مش من خطوات حقيقية. */
/* العمر بالكلام: «من ٤ ثواني» مش «من 4213 مللي». الدالة دي كانت في سطر الدورة اللي
   مابقاش في الشجرة، وسطر «دلوقتي» بيستعملها. */
function agoText(ms) {
  if (ms === null || ms === undefined) return '';
  const s = Math.round(ms / 1000);
  if (s < 90) return arNum(s) + ' ثانية';
  const m = Math.round(s / 60);
  if (m < 90) return arNum(m) + ' دقيقة';
  const h = Math.round(m / 60);
  if (h < 48) return arNum(h) + ' ساعة';
  return arNum(Math.round(h / 24)) + ' يوم';
}

const PHASE_AR = { robots: 'بيتحقق من robots.txt', fetch: 'بيقرا الصفحة', parse: 'بيقرأ اللي رجع', idle: 'خلص دورة' };
function progressLine(root, worker, nowMs) {
  const t = Number(nowMs) || Date.now();
  if (!worker || !worker.alive) return 'مفيش خطوة شغالة — العامل واقف، فمفيش حاجة بتتقدم';
  let p = null;
  try { p = JSON.parse(fs.readFileSync(path.join(String(root || ''), 'progress.json'), 'utf8')); } catch (e) { p = null; }
  if (!p || !p.phase) return 'العامل شغال ومفيش خطوة مسجلة لسه';
  if (p.phase === 'idle') {
    const next = p.nextCycleAt ? new Date(p.nextCycleAt).getTime() : null;
    if (next && next > t) return 'مستني دورة الجمع الجاية بعد ' + agoText(next - t) + ' — مش واقف، بيستنى دوره';
    return 'خلص دورة وبيرتاح لحد الدورة الجاية';
  }
  const age = p.at ? Math.max(0, t - new Date(p.at).getTime()) : null;
  const bits = ['دلوقتي: ' + (PHASE_AR[p.phase] || p.phase)];
  if (p.url) { try { bits.push(new URL(p.url).hostname.replace(/^www\./, '')); } catch (e) { bits.push(String(p.url).slice(0, 40)); } }
  if (age !== null) bits.push('من ' + agoText(age));
  return bits.join(' · ');
}

/* المصادر: نفس الشكل القديم (sources/requests) + worker + report على كل صف. */
function sourcesView(opts) {
  const o = opts || {};
  const root = o.root;
  const worker = o.worker || workerState(root, o.status);
  const nowMs = Number(o.now) || Date.now();
  const { createSources } = require('./sources');
  const src = o.sources || createSources({ root: root });
  const d = src.list();
  const running = (o.jobs || []).filter(function (j) { return j.state === 'running'; }).map(function (j) { return String(j.source || ''); });
  /* ترتيب الدورة الفعلي: من الـcursor ولفّة على القايمة. ده اللي بيخلي «اللي
     بعد كده» و«عاجل» ليهم معنى — الترتيب هو ترتيب المصفوفة، مش رقم مخترع. */
  const all = d.sources || [];
  const cur = Number(d.cursor) || 0;
  const order = all.slice(cur).concat(all.slice(0, cur)).filter(function (x) { return x.dropped !== true; });
  const posOf = {};
  order.forEach(function (x, i) { posOf[x.url] = i + 1; });
  const jobs = o.jobs || [];
  const sources = all.map(function (rec) {
    return Object.assign({}, rec, {
      report: sourceReport(root, rec, nowMs),
      live: running.indexOf(String(rec.url)) >= 0,
      queuePos: posOf[rec.url] || null,
      /* «وصل للتشخيص»: كام شغلانة اتولدت من المصدر ده. صفر = بيقرا ومابيوصلش حاجة. */
      landed: jobs.filter(function (j) { return j && j.collectedFrom === rec.url; }).length
    });
  });
  const summary = { total: sources.length, ok: 0, fail: 0, unknown: 0, skipped: 0, empty: 0, never: 0 };
  sources.forEach(function (s) {
    const k = s.report.state;
    if (k === 'ok') summary.ok++;
    else if (k === 'fail') summary.fail++;
    else if (k === 'unknown') summary.unknown++;
    else if (k === 'skipped') summary.skipped++;
    else if (k === 'empty') summary.empty++;
    else summary.never++;
  });
  summary.cursor = Number(d.cursor) || 0;
  /* التقسيم لازم يطلع مساوي للعدد — ده اللي بيمنع عدّاد مستحيل على الشاشة */
  summary.partitioned = (summary.ok + summary.fail + summary.unknown + summary.skipped + summary.empty + summary.never) === summary.total;
  const header = sourcesHeader({ summary: summary, fetchOn: o.fetchOn });
  return { ok: true, worker: worker, sources: sources, requests: d.requests || [], summary: summary, header: header,
    progress: progressLine(root, worker, nowMs),
    order: order.slice(0, 20).map(function (x) { return { url: x.url, pos: posOf[x.url] }; }) };
}

function shortSource(src) {
  const s = String(src || '');
  if (/^https?:\/\//i.test(s)) { try { const u = new URL(s); return u.hostname + u.pathname.slice(0, 40); } catch (e) { return s.slice(0, 60); } }
  const parts = s.split(/[\\/]/).filter(Boolean);
  return parts.slice(-2).join('\\');
}

function jobName(j) {
  if (j.title) return String(j.title);
  const src = String(j.sourceUrl || j.source || '');
  try { return path.basename(decodeURIComponent(src)); } catch (e) { return path.basename(src); }
}

/* صف شغلانة واحدة. الحاجات اللي بتفرّق بين «بتشتغل دلوقتي» و«سايبها العامل»:
   النوع (state) + حالة العامل + وقت آخر محاولة. */
function jobReport(root, job, worker, nowMs) {
  const j = job || {};
  const w = worker || {};
  const at = j.attemptAt || j.stageStartedAt || j.updatedAt || j.createdAt || null;
  const out = {
    state: j.state || '',
    at: at,
    why: String(j.reason || ''),
    whyFrom: j.reason ? 'record' : '',
    attempts: Number(j.attempts || 0),
    stalled: false,
    waitingMs: null
  };
  if (j.state === 'queued') {
    const since = j.createdAt ? new Date(j.createdAt).getTime() : null;
    out.waitingMs = since ? Math.max(0, nowMs - since) : null;
  }
  if (j.state === 'running' && !w.alive) {
    out.stalled = true;
    out.word = 'سايبها العامل وهو واقف';
  }
  if ((out.why === '' || GENERIC.test(out.why.trim())) && j.state === 'failed') {
    const fromLog = causeFromLog(root, { job: j.id, after: at });
    if (fromLog) { out.why = fromLog; out.whyFrom = 'log'; }
    else { out.why = NO_CAUSE; out.whyFrom = 'none'; }
  }
  return out;
}

/* الطابور: نفس الشكل القديم بالحرف + worker + report. الترتيب زي ما هو في الملف
   (أول الطابور فوق، والعامل بياخد أول مستنية). */
function queueView(opts) {
  const o = opts || {};
  const store = o.store;
  const root = o.root || (store && store.root);
  const worker = o.worker || workerState(root, o.status);
  const nowMs = Number(o.now) || Date.now();
  const q = store.queue();
  const jobs = (q.jobs || []).map(function (j) {
    return {
      id: j.id, kind: j.kind, state: j.state, stage: j.stage, reason: j.reason || '', note: j.note || '',
      source: j.sourceUrl || j.source || '', createdAt: j.createdAt,
      category: j.category || '', title: j.title || '', format: j.format || '',
      name: jobName(j),
      shortSource: shortSource(j.sourceUrl || j.source || ''),
      updatedAt: j.updatedAt || j.createdAt || null,
      priority: !!j.priorityAt, stageStartedAt: j.stageStartedAt || null,
      attemptAt: j.attemptAt || null,
      attempts: Number(j.attempts || 0),
      progress: progress.progressOf(j),
      done: Object.keys(j.done || {}),
      report: jobReport(root, j, worker, nowMs)
    };
  });
  const summary = { total: jobs.length, queued: 0, running: 0, failed: 0, done: 0, stalled: 0 };
  jobs.forEach(function (j) {
    if (j.state === 'queued') summary.queued++;
    else if (j.state === 'running') summary.running++;
    else if (j.state === 'failed') summary.failed++;
    else if (j.state === 'done' || j.state === 'awaiting_review') summary.done++;
    if (j.report.stalled) summary.stalled++;
  });
  return { ok: true, worker: worker, jobs: jobs, summary: summary };
}

module.exports = {
  GENERIC: GENERIC,
  sourcesHeader: sourcesHeader,
  arNum: arNum,
  NO_CAUSE: NO_CAUSE,
  CAUSE_TOLERANCE_MS: CAUSE_TOLERANCE_MS,
  logLines: logLines,
  lastLogLine: lastLogLine,
  causeFromLog: causeFromLog,
  workerState: workerState,
  sourceReport: sourceReport,
  jobReport: jobReport,
  sourcesView: sourcesView,
  progressLine: progressLine,
  queueView: queueView
};

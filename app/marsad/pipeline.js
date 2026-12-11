/* مرصد — خط التعديل.
   القاعدة اللي بتحمي محمد: مفيش تعديل بيحصل لوحده، ومفيش تعديل بيحصل من غير نسخة يرجع لها.
   كل تعديل: اقتراح → كتابة → اختبارات → نسخة جديدة. ولو أي خطوة فشلت أو حد ضغط الإيقاف،
   الملف بيرجع بايت ببايت للي كان عليه.

   الموديول ده مابيعرفش حاجة عن الفيديو ولا عن الأدوات الخارجية: بيشتغل على ملفات ونص،
   عشان يتختبر في بيئة مفيهاش أي أداة منزّلة خالص.
   مقفول افتراضياً: `enabled()` لازم ترجّع true من إعدادات محمد، وإلا كل حاجة بترفض برسالة عربي. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function nowIso() { return new Date().toISOString(); }

function createPipeline(opts) {
  opts = opts || {};
  const dataRoot = opts.dataRoot;                       // مجلد بيانات مرصد
  const projectRoot = opts.projectRoot;                 // جذر البرنامج اللي بيتعدّل
  const enabled = opts.enabled || function () { return false; };
  const runTests = opts.runTests || null;               // function() → Promise<{ok, out}>
  const log = opts.log || function () {};
  if (!dataRoot) throw new Error('خط التعديل محتاج مجلد بيانات');
  if (!projectRoot) throw new Error('خط التعديل محتاج جذر البرنامج');

  const dirs = {
    proposals: path.join(dataRoot, 'mods', 'proposals'),
    versions: path.join(dataRoot, 'mods', 'versions')
  };
  let killed = false;
  let busy = false;

  function ensureDirs() {
    fs.mkdirSync(dirs.proposals, { recursive: true });
    fs.mkdirSync(dirs.versions, { recursive: true });
  }
  function proposalPath(id) { return path.join(dirs.proposals, id + '.json'); }
  function readProposal(id) {
    try { return JSON.parse(fs.readFileSync(proposalPath(id), 'utf8')); } catch (e) { return null; }
  }
  function writeProposal(p) {
    ensureDirs();
    const tmp = proposalPath(p.id) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(p, null, 2));
    fs.renameSync(tmp, proposalPath(p.id));
    return p;
  }
  function list() {
    ensureDirs();
    return fs.readdirSync(dirs.proposals).filter(function (f) { return /\.json$/.test(f); })
      .map(function (f) { try { return JSON.parse(fs.readFileSync(path.join(dirs.proposals, f), 'utf8')); } catch (e) { return null; } })
      .filter(Boolean)
      .sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
  }

  /* مسار الملف لازم يفضل جوه البرنامج: مفيش `..` ومفيش مسار مطلق */
  function targetPath(file) {
    const rel = String(file || '').replace(/\\/g, '/');
    if (!rel || rel.indexOf('..') >= 0 || path.isAbsolute(rel)) throw new Error('مسار التعديل لازم يكون نسبي جوه البرنامج: ' + file);
    const full = path.join(projectRoot, rel);
    const rootWithSep = path.resolve(projectRoot) + path.sep;
    if (path.resolve(full).indexOf(rootWithSep) !== 0) throw new Error('مسار التعديل بيخرج برّه البرنامج: ' + file);
    return full;
  }

  function disabledError() { return new Error('خط التعديل مقفول. مفيش أي ملف بيتغيّر غير لما محمد يفتحه من الإعدادات.'); }

  /* ---------- ١) اقتراح: مابيلمسش أي ملف ---------- */
  function propose(change) {
    change = change || {};
    const file = String(change.file || '').trim();
    if (!file) throw new Error('الاقتراح محتاج اسم الملف');
    const find = String(change.find || '');
    const replace = String(change.replace || '');
    if (!find) throw new Error('الاقتراح محتاج النص اللي هيتغيّر');
    if (find === replace) throw new Error('الاقتراح مش بيغيّر حاجة');
    const target = targetPath(file);
    if (!fs.existsSync(target)) throw new Error('الملف مش موجود: ' + file);
    const id = String(change.id || ('mod-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)));
    if (readProposal(id)) throw new Error('فيه اقتراح بالرقم ده: ' + id);
    const p = {
      id: id, file: file, find: find, replace: replace,
      why: String(change.why || ''), by: String(change.by || 'مرصد'),
      evidence: change.evidence || null,
      state: 'proposed', createdAt: nowIso(), updatedAt: nowIso(),
      appliedAt: null, rolledBackAt: null, reason: '',
      before: null, after: null, version: null, tests: null
    };
    log({ event: 'mod-proposed', id: id, file: file });
    return writeProposal(p);
  }

  /* ---------- ٢) نسخة قبل أي كتابة ---------- */
  function snapshot(p, target, origBuf) {
    const dir = path.join(dirs.versions, p.id, 'v0');
    fs.mkdirSync(dir, { recursive: true });
    const rel = p.file.replace(/\\/g, '/');
    const dest = path.join(dir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, origBuf);
    return { dir: path.dirname(dest), file: dest, sha256: sha256(origBuf), bytes: origBuf.length, at: nowIso() };
  }

  function restoreFrom(version, target) {
    if (!version || !version.file) throw new Error('مفيش نسخة قديمة للتعديل ده — مفيش حاجة أرجع لها');
    if (!fs.existsSync(version.file)) throw new Error('ملف النسخة القديمة مش موجود: ' + version.file);
    const buf = fs.readFileSync(version.file);
    const got = sha256(buf);
    if (version.sha256 && got !== version.sha256) throw new Error('النسخة القديمة اتغيّرت — مش هكتبها فوق الملف الحالي');
    fs.writeFileSync(target, buf);
    return { sha256: got, bytes: buf.length };
  }

  /* ---------- ٣) تنفيذ: كتابة → اختبارات → نسخة جديدة، أو رجوع ---------- */
  async function apply(id) {
    if (!enabled()) throw disabledError();
    if (killed) throw new Error('خط التعديل متوقف بمفتاح الإيقاف — مفيش كتابة');
    if (busy) throw new Error('فيه تعديل شغال دلوقتي');
    const p = readProposal(id);
    if (!p) throw new Error('مفيش اقتراح بالرقم ده: ' + id);
    if (p.state !== 'proposed') throw new Error('الاقتراح ده مش مستني تنفيذ (حالته: ' + p.state + ')');

    busy = true;
    let wrote = false;
    const target = targetPath(p.file);
    try {
      const origBuf = fs.readFileSync(target);
      const text = origBuf.toString('utf8');
      const hits = text.split(p.find).length - 1;
      if (hits !== 1) throw new Error('النص المطلوب تغييره موجود ' + hits + ' مرة — لازم يكون مرة واحدة بالظبط');
      const nextText = text.replace(p.find, p.replace);
      if (nextText === text) throw new Error('التعديل مش بيغيّر أي حاجة');

      p.before = snapshot(p, target, origBuf);
      p.after = { sha256: sha256(Buffer.from(nextText, 'utf8')), bytes: Buffer.byteLength(nextText, 'utf8'), at: nowIso() };
      p.state = 'writing';
      writeProposal(p);

      /* مفتاح الإيقاف بيتشاف قبل الكتابة وبعدها: لو اتضغط في أي لحظة، الملف بيرجع */
      if (killed) throw new Error('اتوقف بمفتاح الإيقاف قبل الكتابة');
      fs.writeFileSync(target, nextText, 'utf8');
      wrote = true;
      log({ event: 'mod-written', id: id, file: p.file });
      if (killed) throw new Error('اتوقف بمفتاح الإيقاف بعد الكتابة');

      if (runTests) {
        const t = await runTests();
        p.tests = { ok: !!(t && t.ok), out: String((t && t.out) || '').slice(-4000), at: nowIso() };
        writeProposal(p);
        if (!p.tests.ok) throw new Error('الاختبارات فشلت بعد التعديل');
        if (killed) throw new Error('اتوقف بمفتاح الإيقاف بعد الاختبارات');
      }

      /* نسخة جديدة = الملف بعد التعديل محفوظ في مجلد النسخ، فمفيش «تعديل» بلا نسخة */
      const dir = path.join(dirs.versions, p.id, 'v1');
      fs.mkdirSync(dir, { recursive: true });
      const dest = path.join(dir, p.file.replace(/\\/g, '/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, nextText, 'utf8');
      p.version = { id: p.id + '@v1', file: dest, sha256: p.after.sha256, bytes: p.after.bytes, at: nowIso() };
      p.state = 'applied';
      p.appliedAt = nowIso();
      p.updatedAt = nowIso();
      p.reason = '';
      writeProposal(p);
      log({ event: 'mod-applied', id: id, file: p.file, sha: p.after.sha256 });
      return p;
    } catch (e) {
      const msg = String(e && e.message || e);
      let restored = null;
      if (wrote && p.before) {
        try { restored = restoreFrom(p.before, target); } catch (e2) { msg2(e2); }
      }
      p.state = /مفتاح الإيقاف/.test(msg) ? 'killed' : 'failed';
      p.reason = msg;
      p.rolledBackAt = restored ? nowIso() : p.rolledBackAt;
      p.updatedAt = nowIso();
      writeProposal(p);
      log({ event: 'mod-aborted', id: id, reason: msg, restored: !!restored });
      const err = new Error(msg + (restored ? ' — والملف رجع زي ما كان' : ''));
      err.proposal = p;
      throw err;
    } finally {
      busy = false;
    }
  }
  function msg2(e) { log({ event: 'mod-restore-failed', error: String(e && e.message || e) }); }

  /* ---------- ٤) رجوع: بيتسمح حتى لو الخط مقفول، عشان القفل مايسيبش ملف متغيّر ---------- */
  function rollback(id) {
    const p = readProposal(id);
    if (!p) throw new Error('مفيش اقتراح بالرقم ده: ' + id);
    if (!p.before) throw new Error('مفيش نسخة قديمة محفوظة للتعديل ده — مفيش حاجة أرجع لها');
    const target = targetPath(p.file);
    const restored = restoreFrom(p.before, target);
    p.state = 'rolled-back';
    p.rolledBackAt = nowIso();
    p.updatedAt = nowIso();
    p.reason = 'رجوع بقرار من محمد';
    writeProposal(p);
    log({ event: 'mod-rolled-back', id: id, file: p.file, sha: restored.sha256 });
    return { ok: true, id: id, restored: restored, proposal: p };
  }

  /* ---------- ٥) مفتاح الإيقاف: بيوقف الشغل اللي في النص ---------- */
  function kill(reason) {
    killed = true;
    log({ event: 'mod-kill', reason: String(reason || '') });
    return { ok: true, killed: true, busy: busy };
  }
  function resume() { killed = false; return { ok: true, killed: false }; }
  function state() {
    return { enabled: !!enabled(), killed: killed, busy: busy, dirs: dirs, count: list().length };
  }

  return { propose: propose, apply: apply, rollback: rollback, kill: kill, resume: resume, list: list, state: state, targetPath: targetPath };
}

module.exports = { createPipeline: createPipeline, sha256: sha256 };

/* مرصد — التخزين والطابور. كل حاجة على القرص، عشان لو العملية وقعت أو البرنامج اتقفل، الشغل يكمل من آخر مرحلة. */
'use strict';
/* القفل: التنازع عادي. لو الكتابة مالقيتش القفل بعد المحاولات، بنرمي خطأ بنوع معروف
   (ELOCK) عشان اللي فوق يفوّت البند أو الشغلانة، مش يموت هو ومعاه اللي في الذاكرة. */
function lockErr(e, file) {
  const err = new Error('مش قادر أكتب ' + require('path').basename(String(file)) + ': ' + String(e && e.message || e));
  err.code = 'ELOCK';
  return err;
}
/* فشل كتابة مش قفل: الملف اتقفل في وشنا (EPERM/EACCES/EBUSY) أو القرص اتملا.
   النوع ده بيطلع بنوع معروف (EWRITE) وبكود الأصل محفوظ، عشان اللي فوق يقرر:
   شغلانة تفشل، مش عملية تموت. من غير النوع ده، اللي فوق كان بيشوف EPERM خام
   أو مايشوفش حاجة أصلاً — والعملية كانت بتموت ومعاها الطابور كله. */
function writeErr(e, file) {
  const code = String((e && e.code) || '');
  const err = new Error('مش قادر أكتب ' + require('path').basename(String(file)) +
    (code ? ' [' + code + ']' : '') + ': ' + String((e && e.message) || e));
  err.code = 'EWRITE';
  err.cause_code = code;
  if (e && e.attempts) err.attempts = e.attempts;
  if (e && e.file) err.file = e.file;
  return err;
}
function safeWrite(file, obj) {
  let last = null;
  for (let i = 0; i < 2; i++) {
    try { return atomic.writeJson(file, obj); } catch (e) {
      last = e;
      if (!/القفل مش فاضي/.test(String((e && e.message) || ''))) throw writeErr(e, file);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  throw lockErr(last, file);
}
function safeUpdate(file, dflt, mutate) {
  let last = null;
  for (let i = 0; i < 2; i++) {
    try { return atomic.updateJson(file, dflt, mutate); } catch (e) {
      last = e;
      if (!/القفل مش فاضي/.test(String((e && e.message) || ''))) throw writeErr(e, file);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  throw lockErr(last, file);
}
const fs = require('fs');
const path = require('path');
const atomic = require('./atomic');

function nowIso() { return new Date().toISOString(); }

class Store {
  constructor(roleOrRoot) {
    if (typeof roleOrRoot === 'string') {
      this.root = roleOrRoot;
      this.paths = {
        media: path.join(roleOrRoot, 'media'),
        frames: path.join(roleOrRoot, 'frames'),
        text: path.join(roleOrRoot, 'text'),
        queue: path.join(roleOrRoot, 'queue.json'),
        items: path.join(roleOrRoot, 'items.json'),
        sources: path.join(roleOrRoot, 'sources.json'),
        heartbeat: path.join(roleOrRoot, 'heartbeat.json')
      };
      this.libraryFile = this.paths.items;
      this.roleName = path.basename(roleOrRoot);
    } else {
      this.role = roleOrRoot;
      this.root = roleOrRoot.root;
      this.paths = roleOrRoot.paths;
      this.libraryFile = roleOrRoot.libraryFile;
      this.roleName = roleOrRoot.name;
    }
    this.queuePath = this.paths.queue;
    this.itemsPath = this.paths.items;
    this.heartbeatPath = this.paths.heartbeat;
    fs.mkdirSync(this.paths.media, { recursive: true });
    fs.mkdirSync(this.paths.frames, { recursive: true });
    fs.mkdirSync(this.paths.text, { recursive: true });
    if (this.libraryFile && this.libraryFile !== this.itemsPath) fs.mkdirSync(path.dirname(this.libraryFile), { recursive: true });
  }

  readJson(p, dflt) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return dflt; }
  }

  /* الكتابة كلها من atomic.js: قفل حصري + اسم مؤقت فريد. البرنامج والعامل بيكتبوا نفس الملفات،
     والاسم المؤقت الواحد كان بيخلي كتابة تمسح كتابة (شغلانة تختفي من الطابور من غير سبب). */
  writeJson(p, obj) {
    safeWrite(p, obj);
  }

  queue() { return this.readJson(this.queuePath, { jobs: [] }); }
  saveQueue(q) { this.writeJson(this.queuePath, q); }

  items() { return this.readJson(this.libraryFile || this.itemsPath, { items: [] }); }
  saveItems(it) { this.writeJson(this.libraryFile || this.itemsPath, it); }

  heartbeat(obj) {
    this.writeJson(this.heartbeatPath, Object.assign({ pid: process.pid, ts: nowIso() }, obj || {}));
  }

  addJob(job) {
    const id = job.id || ('job-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7));
    const rec = Object.assign({
      id,
      kind: 'local-video',
      state: 'queued',            // queued | running | awaiting_review | failed | done
      stage: null,                // المرحلة الحالية
      done: {},                   // المراحل اللي خلصت
      artifacts: {},              // مسارات النواتج
      reason: '',
      attempts: 0,
      createdAt: nowIso(),
      updatedAt: nowIso()
    }, job, { id });
    /* الإضافة والكتابة في قفل واحد: قراءة قديمة + كتابة فوقها = شغلانة بتضيع */
    safeUpdate(this.queuePath, { jobs: [] }, function (q) {
      if (!q.jobs) q.jobs = [];
      q.jobs.push(rec);
    });
    return rec;
  }

  /* ---------- المراجعة: البنود اللي مستنية قرار محمد ----------
     البند = مشهد واحد له نص، وحالته من البوابة (escalate/pooled) أو مقبول.
     القرار بيتحفظ في review.json جنب الطابور، ومحدش بياخده من الذاكرة. */
  reviewPath() { return path.join(this.root, 'review.json'); }

  review() {
    let doc = { decisions: {} };
    try { doc = JSON.parse(fs.readFileSync(this.reviewPath(), 'utf8')); } catch (e) { doc = { decisions: {} }; }
    if (!doc.decisions) doc.decisions = {};
    const q = this.queue();
    const items = [];
    (q.jobs || []).forEach((job) => {
      if (!job.artifacts || !job.artifacts.gate) return;
      let log = [];
      try { log = JSON.parse(fs.readFileSync(job.artifacts.gate, 'utf8')); } catch (e) { return; }
      log.forEach((d) => {
        /* البوابة بقت إعداد: المقبول بيظهر هنا كمان عشان محمد يشوف اللي دخل منين،
           والمرفوض لسه مش بيدخل التحليل ولا بيتعرض كبند شغل. */
        if (d.state !== 'escalate' && d.state !== 'pooled' && d.state !== 'accepted') return;
        const id = job.id + '#' + d.scene;
        items.push({
          id: id, jobId: job.id, scene: d.scene, start: d.start, end: d.end,
          text: d.text || '', state: d.state, reasons: d.reasons || [],
          source: job.sourceUrl || job.source || '', kind: job.kind || 'local-video',
          /* موضع البند في مصدره: صفحة في كتاب، فصل ومقطع في كتاب إلكتروني، ثانية في فيديو.
             مفيش اختراع: اللي مش موجود بيتكتب null. */
          page: d.page === undefined ? null : d.page,
          chapter: d.chapter === undefined ? null : d.chapter,
          paragraph: d.paragraph === undefined ? null : d.paragraph,
          decision: doc.decisions[id] || null
        });
      });
    });
    items.sort((a, b) => (a.jobId + a.scene > b.jobId + b.scene ? 1 : -1));
    /* «مستني قرارك» = البنود اللي البوابة سايباها له (escalate/pooled) ولسه من غير قرار.
       البنود المقبولة بتظهر في الشاdة للعرض بس — مش مستنية منه حاجة. */
    const needsHim = items.filter((x) => (x.state === 'escalate' || x.state === 'pooled') && !x.decision);
    return { count: items.length, waiting: needsHim.length, items: items };
  }

  /* القرار = مثال متعلّم عليه: المشهد وتوقيته، النص، أرقام المحاور الخمسة لو موجودة،
     القاعدة اللي رفعته، قرار محمد، والوقت. مابيتطلبش منه أي خطوة زيادة — بس مانضيّعش الحقول
     اللي هتحتاجها بعدين. مش بنبني عليها حاجة دلوقتي. */
  decide(itemId, action, note) {
    if (action !== 'accept' && action !== 'reject') throw new Error('القرار لازم يكون accept أو reject');
    let doc = { decisions: {} };
    try { doc = JSON.parse(fs.readFileSync(this.reviewPath(), 'utf8')); } catch (e) { doc = { decisions: {} }; }
    if (!doc.decisions) doc.decisions = {};
    const item = this.review().items.filter(function (x) { return x.id === itemId; })[0] || null;
    const job = item ? this.getJob(item.jobId) : null;
    const rec = {
      schema: 'rakza-review/1',
      action: action, note: note || '', at: nowIso(),
      itemId: itemId,
      jobId: item ? item.jobId : null,
      scene: item ? item.scene : null,
      start: item ? item.start : null,
      end: item ? item.end : null,
      page: item ? (item.page === undefined ? null : item.page) : null,
      chapter: item ? (item.chapter === undefined ? null : item.chapter) : null,
      paragraph: item ? (item.paragraph === undefined ? null : item.paragraph) : null,
      text: item ? String(item.text || '').slice(0, 1000) : '',
      state: item ? item.state : null,
      reasons: item ? (item.reasons || []) : [],
      source: item ? item.source : '',
      kind: item ? item.kind : '',
      measured: this.sceneNumbers(job, item ? item.scene : null)
    };
    doc.decisions[itemId] = rec;
    safeWrite(this.reviewPath(), doc);
    return rec;
  }

  /* أرقام المشهد من التايم لاين ومن محاور التحليل لو موجودين. اللي مش موجود بيتكتب null —
     مش بنخترع رقم عشان السجل يبقى كامل. */
  sceneNumbers(job, sceneId) {
    const out = { axes: null, transcript: null, ocr: null, motionAvg: null, motionMax: null, gaps: null };
    if (!job || sceneId === null || sceneId === undefined) return out;
    try {
      if (job.artifacts && job.artifacts.timeline) {
        const tl = JSON.parse(fs.readFileSync(job.artifacts.timeline, 'utf8'));
        const sc = (tl.scenes || []).filter(function (x) { return String(x.id) === String(sceneId); })[0];
        if (sc) {
          out.transcript = sc.transcript || null;
          out.ocr = sc.ocr || null;
          out.motionAvg = typeof sc.motionAvg === 'number' ? sc.motionAvg : null;
          out.motionMax = typeof sc.motionMax === 'number' ? sc.motionMax : null;
        }
        out.gaps = tl.coverageGap === undefined ? null : tl.coverageGap;
      }
      if (job.artifacts && job.artifacts.axes) {
        const ax = JSON.parse(fs.readFileSync(job.artifacts.axes, 'utf8'));
        const sc = (ax.scenes || []).filter(function (x) { return String(x.id) === String(sceneId); })[0];
        out.axes = sc ? sc.axes : null;
      }
    } catch (e) { /* سجل ناقص أحسن من قرار مايتسجلش */ }
    return out;
  }

  getJob(id) {
    return this.queue().jobs.find(function (j) { return j.id === id; }) || null;
  }

  updateJob(id, patch) {
    const self = this;
    return safeUpdate(this.queuePath, { jobs: [] }, function (q) {
      const i = (q.jobs || []).findIndex(function (j) { return j.id === id; });
      if (i < 0) return null;
      q.jobs[i] = Object.assign({}, q.jobs[i], patch, { updatedAt: nowIso() });
      return q.jobs[i];
    });
  }

  nextJob() {
    const q = this.queue();
    return q.jobs.find(function (j) { return j.state === 'queued' || j.state === 'running'; }) || null;
  }

  addItem(item) {
    const uniq = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    const rec = Object.assign({ id: 'item-' + uniq, state: 'review', createdAt: nowIso() }, item);
    safeUpdate(this.libraryFile || this.itemsPath, { items: [] }, function (it) {
      if (!it.items) it.items = [];
      it.items.push(rec);
    });
    return rec;
  }
}

module.exports = { Store, nowIso };

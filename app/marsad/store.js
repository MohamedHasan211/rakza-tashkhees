/* مرصد — التخزين والطابور. كل حاجة على القرص، عشان لو العملية وقعت أو البرنامج اتقفل، الشغل يكمل من آخر مرحلة. */
'use strict';
const fs = require('fs');
const path = require('path');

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

  writeJson(p, obj) {
    const tmp = p + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, p); // كتابة ذرّية: مفيش ملف نصه ناقص لو الكهربا قطعت
  }

  queue() { return this.readJson(this.queuePath, { jobs: [] }); }
  saveQueue(q) { this.writeJson(this.queuePath, q); }

  items() { return this.readJson(this.libraryFile || this.itemsPath, { items: [] }); }
  saveItems(it) { this.writeJson(this.libraryFile || this.itemsPath, it); }

  heartbeat(obj) {
    this.writeJson(this.heartbeatPath, Object.assign({ pid: process.pid, ts: nowIso() }, obj || {}));
  }

  addJob(job) {
    const q = this.queue();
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
    q.jobs.push(rec);
    this.saveQueue(q);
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
        if (d.state !== 'escalate' && d.state !== 'pooled') return;
        const id = job.id + '#' + d.scene;
        items.push({
          id: id, jobId: job.id, scene: d.scene, start: d.start, end: d.end,
          text: d.text || '', state: d.state, reasons: d.reasons || [],
          source: job.sourceUrl || job.source || '', kind: job.kind || 'local-video',
          decision: doc.decisions[id] || null
        });
      });
    });
    items.sort((a, b) => (a.jobId + a.scene > b.jobId + b.scene ? 1 : -1));
    return { count: items.length, waiting: items.filter((x) => !x.decision).length, items: items };
  }

  decide(itemId, action, note) {
    if (action !== 'accept' && action !== 'reject') throw new Error('القرار لازم يكون accept أو reject');
    let doc = { decisions: {} };
    try { doc = JSON.parse(fs.readFileSync(this.reviewPath(), 'utf8')); } catch (e) { doc = { decisions: {} }; }
    if (!doc.decisions) doc.decisions = {};
    doc.decisions[itemId] = { action: action, note: note || '', at: nowIso() };
    const tmp = this.reviewPath() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
    fs.renameSync(tmp, this.reviewPath());
    return doc.decisions[itemId];
  }

  getJob(id) {
    return this.queue().jobs.find(function (j) { return j.id === id; }) || null;
  }

  updateJob(id, patch) {
    const q = this.queue();
    const i = q.jobs.findIndex(function (j) { return j.id === id; });
    if (i < 0) return null;
    q.jobs[i] = Object.assign({}, q.jobs[i], patch, { updatedAt: nowIso() });
    this.saveQueue(q);
    return q.jobs[i];
  }

  nextJob() {
    const q = this.queue();
    return q.jobs.find(function (j) { return j.state === 'queued' || j.state === 'running'; }) || null;
  }

  addItem(item) {
    const it = this.items();
    const uniq = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    const rec = Object.assign({ id: 'item-' + uniq, state: 'review', createdAt: nowIso() }, item);
    it.items.push(rec);
    this.saveItems(it);
    return rec;
  }
}

module.exports = { Store, nowIso };

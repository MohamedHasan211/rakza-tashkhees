/* marsad-stage-merge.test.js — مرحلة جديدة مابتمسحش مرحلة خلصت قبلها.
   العيب الحقيقي: الشغلانة الحقيقية كان فيها timeline.json على القرص ومفيش «timeline»
   في done، فكارت التايم لاين كان فاضي على شغل حقيقي. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const src = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(/function stageDone[\s\S]{0,400}store\.getJob/.test(src), 'stageDone مابيقراش الشغلانة من المخزن قبل الكتابة');
ok(/job = stageDone\(job, 'timeline'/.test(src), 'بعد مرحلة التايم لاين الشغلانة مابتتقراش تاني');
ok(!/const done = Object\.assign\(\{\}, job\.done\)/.test(src), 'لسه بيبني على نسخة قديمة');

/* المحاكاة: مخزن بيحفظ، وشغلانة قديمة في الإيد */
const store = {
  jobs: { j1: { id: 'j1', done: { probe: 'x' }, artifacts: { wav: '/a' } } },
  getJob(id) { return JSON.parse(JSON.stringify(this.jobs[id])); },
  updateJob(id, patch) { Object.assign(this.jobs[id], patch); }
};
function stageDone(job, name, artifacts) {
  const cur = store.getJob(job.id) || job;
  const done = Object.assign({}, cur.done || {});
  done[name] = 'now';
  const arts = Object.assign({}, cur.artifacts || {}, artifacts || {});
  store.updateJob(job.id, { done: done, artifacts: arts, stage: name });
  return store.getJob(job.id);
}
const stale = { id: 'j1', done: { probe: 'x' }, artifacts: { wav: '/a' } };
stageDone(stale, 'timeline', { timeline: '/t' });
stageDone(stale, 'axes', { axes: '/x' });          // الشغلانة القديمة اللي في الإيد
const fin = store.jobs.j1;
ok(fin.done.timeline && fin.done.axes && fin.done.probe, 'مرحلة ضاعت: ' + JSON.stringify(fin.done));
ok(fin.artifacts.timeline === '/t' && fin.artifacts.axes === '/x' && fin.artifacts.wav === '/a', 'ناتج ضاع: ' + JSON.stringify(fin.artifacts));

console.log('marsad-stage-merge.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);

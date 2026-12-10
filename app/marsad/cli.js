#!/usr/bin/env node
/* مرصد — أوامر سريعة: حط شغلانة، شوف الحالة، شوف بنود المراجعة. */
'use strict';
const path = require('path');
const fs = require('fs');
const { Store } = require('./store');

const ARG = process.env.MARSAD_ROLE || process.env.MARSAD_DATA || path.join(process.cwd(), 'marsad-data');
const roleMod = require('./role');
const ROLE = /\.json$/.test(ARG) ? roleMod.ensureRoleDirs(roleMod.loadRole(ARG)) : null;
const ROOT = ROLE ? ROLE.root : ARG;
const store = new Store(ROLE || ROLE === null && ARG);
const cmd = process.argv[2];

if (cmd === 'enqueue') {
  const file = path.resolve(process.argv[3]);
  const url = process.argv[4] || '';
  const job = store.addJob({ source: file, kind: 'local-video', sourceUrl: url });
  console.log(JSON.stringify({ queued: job.id, source: file, sourceUrl: url }, null, 2));
} else if (cmd === 'status') {
  const q = store.queue();
  console.log(JSON.stringify({
    jobs: q.jobs.map(function (j) {
      return { id: j.id, state: j.state, stage: j.stage, done: Object.keys(j.done), reason: j.reason, updatedAt: j.updatedAt };
    }),
    items: store.items().items.length
  }, null, 2));
} else if (cmd === 'items') {
  const it = store.items().items;
  console.log(JSON.stringify({ count: it.length, sample: it.slice(0, 5) }, null, 2));

} else if (cmd === 'export') {
  const out = path.resolve(process.argv[3] || 'marsad-library-export.json');
  const items = store.items().items;
  const payload = {
    kind: 'rakza-marsad-library',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    role: store.roleName || 'rakza',
    counts: { items: items.length },
    notIncluded: ['الفيديوهات المحملة', 'الإطارات', 'الصوت', 'ملفات المشاهد والـOCR الخام'],
    note: 'الملف ده فيه القواعد ومصادرها ومكان المصدر وسبب القبول وتاريخه. الوسائط مش جواه لأنها كبيرة وتتجاب تاني.',
    items: items.map(function (it) {
      return {
        id: it.id, state: it.state, quote: it.quote, transcript: it.transcript, ocr: it.ocr,
        source: it.source, sceneId: it.sceneId, start: it.start, end: it.end,
        reasons: it.reasons || [], corroborators: it.corroborators || [],
        createdAt: it.createdAt
      };
    })
  };
  fs.writeFileSync(out, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify({ exported: out, items: payload.counts.items, bytes: fs.statSync(out).size }, null, 2));
} else if (cmd === 'import') {
  const src = path.resolve(process.argv[3]);
  const payload = JSON.parse(fs.readFileSync(src, 'utf8'));
  if (payload.kind !== 'rakza-marsad-library') throw new Error('الملف مش ملف مكتبة راكزا');
  const lib = store.items();
  const key = function (x) { return (x.source || '') + '|' + (x.start || 0) + '|' + (x.quote || '').slice(0, 200); };
  const have = {};
  lib.items.forEach(function (x) { have[key(x)] = true; });
  let added = 0, skipped = 0;
  (payload.items || []).forEach(function (x) {
    if (have[key(x)]) { skipped++; return; }
    lib.items.push(x); have[key(x)] = true; added++;
  });
  store.saveItems(lib);
  console.log(JSON.stringify({ imported: src, added: added, skippedDuplicates: skipped, total: lib.items.length }, null, 2));
} else if (cmd === 'library') {
  const items = store.items().items;
  const byState = items.reduce(function (a, x) { a[x.state] = (a[x.state] || 0) + 1; return a; }, {});
  const bySource = {};
  items.forEach(function (x) { bySource[x.source] = (bySource[x.source] || 0) + 1; });
  console.log(JSON.stringify({ role: store.roleName, total: items.length, byState: byState, bySource: bySource }, null, 2));
} else {
  console.log('usage: node cli.js enqueue <file> [url] | status | items | library | export <file> | import <file>');
}

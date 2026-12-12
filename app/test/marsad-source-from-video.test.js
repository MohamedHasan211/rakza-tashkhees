/* marsad-source-from-video.test.js — مصدر الفيديو اللي اتحلّل بيدخل القايمة بنفسه. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const w = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
ok(/فيديو اتحلّل/.test(w), 'العامل مابيضيفش مصدر الفيديو اللي اتحلّل');
ok(/createSources\(\{ root: ROOT/.test(w), 'الزيادة مش على نفس مجلد البيانات');

/* الفعل نفسه: إضافة مصدر شغالة ومابتعملش تكرار */
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-'));
const s = createSources({ root: root });
s.add({ url: 'https://example.invalid/watch/1', kind: 'page', addedBy: 'مرصد (فيديو اتحلّل)' });
s.add({ url: 'https://example.invalid/watch/1', kind: 'page', addedBy: 'مرصد (فيديو اتحلّل)' });
ok(s.list().sources.length === 1, 'نفس الفيديو اتضاف مرتين');
ok(/اتحلّل/.test(s.list().sources[0].addedBy), 'المصدر مش معلّم إنه من فيديو');

console.log('marsad-source-from-video.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);

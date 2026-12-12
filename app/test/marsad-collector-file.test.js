/* marsad-collector-file.test.js — سجل الجامع وسجل البوابة ملفين مختلفين،
   عشان تشغيل دورة جمع مايوقعش بوابة القبول على شغل حقيقي. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfile-'));
const src = createSources({ root: root });

/* بوابة القبول بتكتب مصفوفة في sources.json */
const gateRows = [{ id: 'j1#1', url: 'https://x/y', text: 'نص' }];
fs.writeFileSync(path.join(root, 'sources.json'), JSON.stringify(gateRows, null, 2));

src.add({ url: 'https://example.invalid/feed.xml', kind: 'feed' });

/* ملف الجامع اتكتب، وملف البوابة زي ما هو */
const col = JSON.parse(fs.readFileSync(path.join(root, 'collector.json'), 'utf8'));
ok(Array.isArray(col.sources) && col.sources.length === 1, 'سجل الجامع مش مكتوب صح');
const gate = JSON.parse(fs.readFileSync(path.join(root, 'sources.json'), 'utf8'));
ok(Array.isArray(gate) && gate.length === 1 && gate[0].id === 'j1#1', 'ملف البوابة اتغيّر أو اتمسح');

/* ولو ملف البوابة مش موجود، الجامع مابيعملوش */
const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cfile2-'));
createSources({ root: root2 }).add({ url: 'https://example.invalid/a', kind: 'page' });
ok(!fs.existsSync(path.join(root2, 'sources.json')), 'الجامع كتب ملف البوابة بنفسه');

console.log('marsad-collector-file.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);

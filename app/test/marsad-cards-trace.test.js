/* marsad-cards-trace.test.js — كل كارت بيستنى مرحلة لازم يكون العامل بيسجّلها فعلاً.
   ده نفس عيلة عيب «التايم لاين فاضي»: كارت بيستنى حاجة محدش بيكتبها. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');

/* المراحل اللي العامل بيسجّلها في done */
const recorded = new Set();
let m;
const reW = /stageDone\(job,\s*'([a-zA-Z0-9_-]+)'/g;
while ((m = reW.exec(worker))) recorded.add(m[1]);
ok(recorded.size >= 5, 'مراحل العامل قليلة: ' + [...recorded].join(','));

/* المراحل اللي الكروت بتستناها */
const waited = new Set();
const reU = /\(j\.done\s*\|\|\s*\[\]\)\.indexOf\('([a-zA-Z0-9_-]+)'\)/g;
while ((m = reU.exec(ui))) waited.add(m[1]);
ok(waited.size >= 2, 'كروت مرصد مش بتستنى مراحل: ' + [...waited].join(','));

const orphans = [...waited].filter(function (x) { return !recorded.has(x); });
ok(orphans.length === 0, 'كارت بيستنى مرحلة محدش بيسجّلها: ' + orphans.join(','));

/* الحالتين اللي وقعوا فعلاً لازم يكونوا موجودين */
ok(recorded.has('timeline') && waited.has('timeline'), 'التايم لاين مش متسجل أو مش مستنى');
ok(recorded.has('axes') && waited.has('axes'), 'التحليل مش متسجل أو مش مستنى');

/* ونفس الحكاية للنواتج: الكارت بيقرا ملف لازم العامل يكتبه */
const artifacts = new Set();
const reA = /stageDone\(job,\s*'[a-zA-Z0-9_-]+',\s*\{\s*([a-zA-Z0-9_]+):/g;
while ((m = reA.exec(worker))) artifacts.add(m[1]);
ok(artifacts.has('timeline') && artifacts.has('axes'), 'نواتج المراحل مش متسجلة: ' + [...artifacts].join(','));

console.log('marsad-cards-trace.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);

#!/usr/bin/env node
/* split-ui.js — بيقطع ui/ui.js لأجزاء نصية عند حدود دوال، ويحدّث البصمة.
   الاستخدام: عدّل ui/ui.js (الملف المجمّع) وبعدها node build/split-ui.js
   القطع نصي بحت: لزق الأجزاء بيرجّع نفس البايتات، والبصمة بتتحسب من الأجزاء. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let P;
try { P = require('./paths'); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
const root = P.root;
const src = path.join(P.uiDir, 'ui.js');
const dir = P.partsDir;
const COUNT = 4;
const LIMIT = 120 * 1024;

const raw = fs.readFileSync(src);
const lines = raw.toString('utf8').split(/(?<=\n)/);
const starts = [];
lines.forEach((l, i) => { if (i > 0 && /^  function [A-Za-z_$][\w$]*\(/.test(l)) starts.push(i); });
if (!starts.length) { console.error('مفيش حدود دوال ألقى عليها القطع'); process.exit(1); }

const byteAt = i => Buffer.byteLength(lines.slice(0, i).join(''), 'utf8');
const cuts = [];
for (let k = 1; k < COUNT; k++) {
  const goal = raw.length * k / COUNT;
  let best = starts[0], bestD = Infinity;
  starts.forEach(i => { const d = Math.abs(byteAt(i) - goal); if (d < bestD) { bestD = d; best = i; } });
  /* السطر الفاضي اللي قبل الدالة بيتحسب على الجزء الجديد، مش القديم —
     كده كل جزء بينتهي بسطر واحد بالظبط والبايتات بتفضل زي ما هي */
  while (best > 1 && lines[best - 1].trim() === '') best--;
  cuts.push(best);
}
const bounds = [0, ...Array.from(new Set(cuts)).sort((a, b) => a - b), lines.length];
fs.mkdirSync(dir, { recursive: true });
fs.readdirSync(dir).filter(f => /^ui\.\d+\.txt$/.test(f)).forEach(f => fs.unlinkSync(path.join(dir, f)));

let total = 0;
for (let k = 0; k < bounds.length - 1; k++) {
  let chunk = lines.slice(bounds[k], bounds[k + 1]).join('');
  if (!chunk.endsWith('\n')) chunk += '\n';
  chunk = chunk.replace(/\n+$/, '\n');           /* سطر واحد بس في الآخر */
  const b = Buffer.from(chunk, 'utf8');
  if (b.length > LIMIT) { console.error('الجزء ' + (k + 1) + ' أكبر من ١٢٠ كيلو: ' + b.length); process.exit(1); }
  fs.writeFileSync(path.join(dir, 'ui.' + (k + 1) + '.txt'), b);
  total += b.length;
  console.log('ui.' + (k + 1) + '.txt', b.length);
}

const joined = Buffer.concat(fs.readdirSync(dir).filter(f => /^ui\.\d+\.txt$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
  .map(f => fs.readFileSync(path.join(dir, f))));
const sha = crypto.createHash('sha256').update(joined).digest('hex');
fs.writeFileSync(path.join(dir, 'ui.sha256'), sha + '\n');
console.log('الأجزاء: ' + total + ' بايت · المجمّع: ' + joined.length + ' بايت · sha256 ' + sha);
if (joined.toString('utf8').replace(/\n+$/, '') !== raw.toString('utf8').replace(/\n+$/, '')) {
  console.error('اللزق مش مطابق للملف الأصلي'); process.exit(1);
}

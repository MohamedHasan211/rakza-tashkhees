#!/usr/bin/env node
/* assemble-ui.js — بيلزق أجزاء ui/ui.js النصية بالترتيب ويكتب ui/ui.js.
   مفيش سطر بيتغير: الأجزاء بتتلزق بالحرف، والبصمة (sha256) لازم تساوي البصمة الأصلية.
   الاستخدام: node build/assemble-ui.js          يبني ويقارن بالبصمة
              node build/assemble-ui.js --check  يقارن بس، ومايكتبش لو مختلف */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const P = require('./paths');
const root = P.root;
const dir = P.partsDir;
const shaFile = path.join(dir, 'ui.sha256');
/* الملف الناتج بيتكتب في كل مجلد ui موجود: النسخة اللي الوركفلو بينسخ منها (app/ui)
   والنسخة اللي بنشتغل عليها (ui). غير كده الملف القديم بيفضل في الباكدج. */
const outs = (P.uiDirs.length ? P.uiDirs : [P.uiDir]).map(d => path.join(d, 'ui.js'));
const out = outs[0];
const checkOnly = process.argv.indexOf('--check') >= 0;

const parts = fs.readdirSync(dir).filter(f => /^ui\.\d+\.txt$/.test(f)).sort((a, b) => {
  return Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]);
});
if (!parts.length) { console.error('مفيش أجزاء في ui/_parts'); process.exit(1); }

/* حارس: كل جزء لازم ينتهي بسطر واحد بس. محرّر جيت هاب بيشيل السطر الفاضي،
   ولو حصل ده من غير ما نعرف، البصمة بتتغير من غير ما حد يفهم ليه. */
parts.forEach(f => {
  const b = fs.readFileSync(path.join(dir, f));
  const tail = b.slice(-2).toString('latin1');
  if (!b.slice(-1).equals(Buffer.from('\n')) || tail === '\n\n') {
    console.error('الجزء ' + f + ' لازم ينتهي بسطر واحد بس (لقيت ' + JSON.stringify(tail) + ')');
    process.exit(1);
  }
});

const buf = Buffer.concat(parts.map(f => fs.readFileSync(path.join(dir, f))));
const sha = crypto.createHash('sha256').update(buf).digest('hex');
const want = fs.readFileSync(shaFile, 'utf8').trim();

if (checkOnly) {
  let bad = 0;
  outs.forEach(o => {
    const now = fs.existsSync(o) ? crypto.createHash('sha256').update(fs.readFileSync(o)).digest('hex') : null;
    if (now !== want) { console.error('ui.js مش مطابق: ' + o + ' — ' + now + ' ≠ ' + want); bad++; }
  });
  if (bad) process.exit(1);
  console.log('ui.js مطابق للبصمة (' + buf.length + ' بايت) في ' + outs.length + ' مكان');
  process.exit(0);
}

if (sha !== want) {
  console.error('الأجزاء مش بتطلع نفس البصمة: ' + sha + ' ≠ ' + want + ' — مفيش كتابة');
  process.exit(1);
}
outs.forEach(o => { fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, buf); });
console.log('ui.js اتكتب: ' + buf.length + ' بايت من ' + parts.length + ' أجزاء — sha256 ' + sha + ' — ' + outs.join(' · '));

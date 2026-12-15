#!/usr/bin/env node
/* merge-ui-parts.js — مساعد دمج لأجزاء ui/ui.js، مش جزء من البيلد.

   المشكلة اللي بيمنعها: لما فرعين يعدّلوا أجزاء ui/ في نفس الوقت، git بيسيب
   ui.sha256 في تعارض. ولو حد حطّ قيمة من الطرفين، البيلد بيبقى متضارب في السكات:
   ui.js مش هيطابق البصمة، والبصمة نفسها مابقتش معناها حاجة.

   القاعدة: ui.sha256 مابيتحلّش باختيار طرف، بيتحسب من الأجزاء المدموجة.
   والسكربت ده بيعمل الحاجتين مع بعض:
     ١) يتأكد إن مفيش علامات تعارض سايبين في أي جزء.
     ٢) يتأكد إن **كل سطر ضافه أي طرف** (بالنسبة لقاعدة الدمج) لسه موجود في
        الأجزاء المدموجة. لو سطر واحد ضاع، بيفشل ويسمّيه — مش بيطبع فرق لسه حد يقراه.
     ٣) يحسب البصمة الصح من الأجزاء المدموجة، وبـ--write يكتبها ويجمّع ويتأكد.

   الاستخدام:
     node build/merge-ui-parts.js --ours main --theirs origin/some-branch
     node build/merge-ui-parts.js --ours main --theirs origin/some-branch --write

   --ours و--theirs هما الطرفين اللي بيتدمجوا، و--base لو عايز تحدد قاعدة الدمج
   بنفسك (غير كده بيستخدم git merge-base).
   --theirs الافتراضي هو MERGE_HEAD لو فيه دمج شغال.
   --write بيحوّل النية لفعل: يكتب ui.sha256، يجمّع ui.js، ويتأكد بالـ--check.
   من غير --write السكربت بيفحص ويطبع البصمة بس ومايكتبش حاجة.

   السكربت ده مش جزء من البيلد ولا من الإصدار: مفيش وركفلو ولا اختبار بينادي عليه. */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

let P;
try { P = require('./paths'); } catch (e) { console.error(String(e.message || e)); process.exit(1); }

const root = P.root;
const dir = P.partsDir;
const shaFile = path.join(dir, 'ui.sha256');

function arg(name) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : '';
}
const has = (name) => process.argv.indexOf('--' + name) >= 0;

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
}

const ours = arg('ours') || 'HEAD';
let theirs = arg('theirs') || '';
if (!theirs) {
  try { git(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']); theirs = 'MERGE_HEAD'; } catch (e) { /* مفيش دمج شغال */ }
}
if (!theirs) {
  console.error('محتاج --theirs <الطرف التاني> (مفيش دمج شغال أستخدم MERGE_HEAD منه)');
  process.exit(2);
}

let base = arg('base');
if (!base) {
  try { base = git(['merge-base', ours, theirs]).trim(); } catch (e) {
    console.error('مش لاقي قاعدة دمج بين ' + ours + ' و' + theirs + ' — حددها بـ--base');
    process.exit(2);
  }
}

const parts = fs.readdirSync(dir).filter(f => /^ui\.\d+\.txt$/.test(f)).sort((a, b) => {
  return Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]);
});
if (!parts.length) { console.error('مفيش أجزاء في ui/_parts'); process.exit(1); }

let bad = 0;

/* ١) علامات تعارض سايبة = الشجرة نصها مدموجة، وأي حساب بعدها مالوش معنى */
const MARKERS = ['<<<<<<<', '=======', '>>>>>>>'];
parts.forEach(f => {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const found = text.split('\n').filter(l => MARKERS.some(m => l.startsWith(m)));
  if (found.length) {
    bad++;
    console.error('علامات تعارض سايبة في ' + f + ' (' + found.length + ' سطر): ' + found[0]);
  }
});

/* ٢) إثبات إن مفيش سطر ضاع من أي طرف: كل سطر ضافه طرف لازم يكون موجود في المدموج */
function addedLines(ref) {
  const out = {};
  parts.forEach(f => {
    let diff = '';
    try { diff = git(['diff', '--no-color', '-U0', base, ref, '--', 'app/ui/_parts/' + f]); }
    catch (e) { diff = ''; }
    const set = [];
    diff.split('\n').forEach(l => {
      if (l.startsWith('+++') || l.startsWith('---')) return;
      if (!l.startsWith('+')) return;
      const line = l.slice(1).replace(/\r$/, '');
      if (!line.trim()) return;
      set.push(line);
    });
    out[f] = set;
  });
  return out;
}

const oursAdded = addedLines(ours);
const theirsAdded = addedLines(theirs);

[['الطرف الأول (' + ours + ')', oursAdded], ['الطرف التاني (' + theirs + ')', theirsAdded]].forEach(function (pair) {
  const label = pair[0], perFile = pair[1];
  parts.forEach(f => {
    const merged = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map(l => l.replace(/\r$/, ''));
    const have = new Set(merged);
    const missing = (perFile[f] || []).filter(l => !have.has(l));
    if (missing.length) {
      bad++;
      console.error('سطور ضاعت من ' + f + ' كانت جاية من ' + label + ' (' + missing.length + '):');
      missing.slice(0, 10).forEach(l => console.error('    ' + l.trim().slice(0, 120)));
    }
  });
});

if (bad) {
  console.error('\nالدمج مش سليم: ' + bad + ' مشكلة. مفيش أي كتابة اتعملت.');
  process.exit(1);
}

/* ٣) البصمة من الأجزاء المدموجة — هي دي القيمة الوحيدة الصح لـui.sha256 */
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
const old = fs.existsSync(shaFile) ? fs.readFileSync(shaFile, 'utf8').trim() : '';
console.log('الأجزاء المدموجة: ' + parts.length + ' جزء، ' + buf.length + ' بايت');
console.log('البصمة الصح: ' + sha);
if (old && old !== sha) console.log('اللي كان مكتوب في ui.sha256: ' + old + ' (مش صالح للشجرة المدموجة)');

if (!has('write')) {
  console.log('\nمافيش كتابة. لو عايز تكتب البصمة وتجمّع، زوّد --write.');
  process.exit(0);
}

fs.writeFileSync(shaFile, sha + '\n');
console.log('ui.sha256 اتكتب: ' + sha);
execFileSync(process.execPath, [path.join(root, 'build', 'assemble-ui.js')], { cwd: root, stdio: 'inherit' });
execFileSync(process.execPath, [path.join(root, 'build', 'assemble-ui.js'), '--check'], { cwd: root, stdio: 'inherit' });
console.log('الدمج سليم: مفيش سطر ضاع من أي طرف، والبصمة محسوبة من الأجزاء المدموجة.');

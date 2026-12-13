#!/usr/bin/env node
/* make-manifest.js — بيكتب app/ui-manifest.json: كل ملف في فولدر التطبيق بحجمه وبصمته.
   السبب: التحديث الذاتي كان بيتحقق من ٣ ملفات بس من ١٤٣ (ui/ui.js و ui/index.html
   و package.json)، فنسخة ناقصة أو مخلوطة كانت بتتسطّب وتفتح شاشة مكسورة من غير
   ما حد يقول حاجة. القايمة دي بتتحقق قبل التبديل وبعده.
   الملفات الكبيرة (فوق ٨ ميجا) بيتسجل حجمها بس — السبب مكتوب في app/updater.js
   جوه verifyTree: النسخ والنقل ما بيغيّروش بايتات ملف كبير من غير ما يغيّروا حجمه.
   الاستخدام: node build/make-manifest.js            يكتب المانيفست
              node build/make-manifest.js --check    يقارن الموجود بالشجرة ومايكتبش */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MANIFEST_NAME = 'ui-manifest.json';
const HASH_LIMIT = 8 * 1024 * 1024;
const SKIP_DIRS = { node_modules: 1, '.git': 1 };

function walk(dir, base, out) {
  base = base || dir;
  out = out || [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (d) {
    if (d.isDirectory()) {
      if (SKIP_DIRS[d.name]) return;
      walk(path.join(dir, d.name), base, out);
    } else if (d.isFile()) {
      out.push(path.relative(base, path.join(dir, d.name)).split(path.sep).join('/'));
    }
  });
  return out;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/* القايمة بلا وقت ولا ترتيب عشوائي: نفس الشجرة لازم تطلع نفس البايتات،
   عشان --check يبقى معنى. المفاتيح مرتّبة أبجديًا. */
function buildManifest(appDir) {
  const pkgFile = path.join(appDir, 'package.json');
  if (!fs.existsSync(pkgFile)) throw new Error('مفيش package.json في ' + appDir);
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  const files = {};
  walk(appDir).sort().forEach(function (rel) {
    if (rel === MANIFEST_NAME) return;
    const f = path.join(appDir, rel.split('/').join(path.sep));
    const st = fs.statSync(f);
    const entry = { size: st.size };
    if (st.size <= HASH_LIMIT) entry.sha256 = sha256File(f);
    files[rel] = entry;
  });
  return { name: 'rakza-app', version: String(pkg.version), hash_limit: HASH_LIMIT, files: files };
}

function main() {
  const args = process.argv.slice(2);
  const check = args.indexOf('--check') >= 0;
  const ai = args.indexOf('--app');
  let appDir;
  if (ai >= 0 && args[ai + 1]) appDir = path.resolve(args[ai + 1]);
  else {
    let P;
    try { P = require('./paths'); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
    appDir = path.join(P.root, 'app');
  }
  let man;
  try { man = buildManifest(appDir); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
  const outFile = path.join(appDir, MANIFEST_NAME);
  const body = JSON.stringify(man, null, 2) + '\n';
  if (check) {
    if (!fs.existsSync(outFile)) { console.error(MANIFEST_NAME + ' مش موجود في ' + appDir); process.exit(1); }
    const now = fs.readFileSync(outFile, 'utf8').replace(/^\uFEFF/, '');
    if (now !== body) { console.error(MANIFEST_NAME + ' مش مطابق للشجرة — شغّل node build/make-manifest.js من غير --check'); process.exit(1); }
    console.log(MANIFEST_NAME + ' مطابق: ' + Object.keys(man.files).length + ' ملف لإصدار ' + man.version);
    process.exit(0);
  }
  fs.writeFileSync(outFile, body, 'utf8');
  console.log(MANIFEST_NAME + ' اتكتب: ' + Object.keys(man.files).length + ' ملف لإصدار ' + man.version + ' — ' + outFile);
}

if (require.main === module) main();
module.exports = { buildManifest: buildManifest, walk: walk, sha256File: sha256File, MANIFEST_NAME: MANIFEST_NAME, HASH_LIMIT: HASH_LIMIT };

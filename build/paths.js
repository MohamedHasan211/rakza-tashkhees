#!/usr/bin/env node
/* paths.js — مكان الملفات مرة واحدة، بدل ما كل سكربت يخمّن.
   المستودع فيه نسختين من نفس الحاجة:
     - نسخة الشغل: main.js و ui/ في الجذر.
     - نسخة الريبو اللي بيتبني: app/main.js و app/ui/ (والوركفلو بينسخ منها).
   القاعدة: الجذر بيتحدد مرة واحدة من RAKZA_ROOT، ولو مش موجود بنطلع لفوق لحد أول package.json.
   وبعد كده كل مسار بيتقرا من هنا، فالسكربت بيشتغل في النسختين من غير ما نغيّر حرف. */
'use strict';
const fs = require('fs');
const path = require('path');

function findRoot(start) {
  if (process.env.RAKZA_ROOT) {
    const env = path.resolve(process.env.RAKZA_ROOT);
    if (fs.existsSync(env)) return env;
  }
  let d = path.resolve(start || __dirname);
  for (let i = 0; i < 16; i++) {
    if (fs.existsSync(path.join(d, 'package.json'))) return d;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return path.resolve(__dirname, '..');
}

const root = findRoot(__dirname);

function has(p) { try { return fs.existsSync(p); } catch (e) { return false; } }

/* مجلد الواجهة: بيتقرا من RAKZA_UI_DIR، ومفيش تخمين.
   الوركفلو بيحدده صريح. لو مش موجود: ui/ وبعدها app/ui (النسخة اللي بتشتغل هنا). */
function uiFromEnv() {
  const v = process.env.RAKZA_UI_DIR;
  if (!v) return null;
  const abs = path.isAbsolute(v) ? v : path.join(root, v);
  return abs;
}
const uiDirs = (function () {
  const env = uiFromEnv();
  if (env) {
    if (!has(env)) throw new Error('RAKZA_UI_DIR بيشاور على مجلد مش موجود: ' + env);
    return [env];
  }
  const a = path.join(root, 'ui');
  const b = path.join(root, 'app', 'ui');
  /* مجلدين واجهة ومفيش RAKZA_UI_DIR = غموض. مابنختارش واحد بالحظ:
     الاختيار الغلط هو اللي خلّى البيلد يقيّم ملف متجمّع من أجزاء قديمة. */
  if (has(a) && has(b)) {
    throw new Error('فيه مجلدين واجهة (' + a + ' و' + b + ') ومفيش RAKZA_UI_DIR — حدّد واحد بالمتغيّر');
  }
  return [a, b].filter(has);
})();
const uiDir = uiDirs[0] || path.join(root, 'ui');

/* الأجزاء (ui/_parts): المصدر. بتتدوّر في مجلد الواجهة الأول، وبعدها المكانين المعروفين
   (الريبو فيه ui/_parts و app/ui/_parts). دي مدخلات بناء، مش اختيار لمجلد الواجهة. */
const partsDir = (function () {
  const cands = [path.join(uiDir, '_parts'), path.join(root, 'ui', '_parts'), path.join(root, 'app', 'ui', '_parts')];
  for (const c of cands) if (has(c)) return c;
  return path.join(uiDir, '_parts');
})();

/* ملفات التطبيق: main.js في app/ أو في الجذر */
const appDir = has(path.join(root, 'app', 'main.js')) ? path.join(root, 'app') : root;
const mainFile = path.join(appDir, 'main.js');
const marsadDir = has(path.join(root, 'app', 'marsad')) ? path.join(root, 'app', 'marsad') : path.join(root, 'marsad');

module.exports = {
  root: root,
  appDir: appDir,
  mainFile: mainFile,
  marsadDir: marsadDir,
  uiDir: uiDir,
  uiDirs: uiDirs,
  partsDir: partsDir,
  /* ملف من مجلد الواجهة. engine.js و library.js الوركفلو بياخدهم من جذر الريبو وينسخهم
     جوه الواجهة، فلو مش موجودين في مجلد الواجهة بنقراهم من الجذر. */
  ui: function (name) {
    const inUi = path.join(uiDir, name);
    if (has(inUi)) return inUi;
    const atRoot = path.join(root, name);
    if (has(atRoot)) return atRoot;
    return inUi;
  },
  uiExists: function (name) { return has(path.join(uiDir, name)); },
  findRoot: findRoot
};

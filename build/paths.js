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
    if (!has(env)) { console.error('RAKZA_UI_DIR بيشاور على مجلد مش موجود: ' + env); process.exit(1); }
    return [env];
  }
  return [path.join(root, 'ui'), path.join(root, 'app', 'ui')].filter(has);
})();
const uiDir = uiDirs[0] || path.join(root, 'ui');

/* الأجزاء (ui/_parts) — من نفس الترتيب */
const partsDir = (function () {
  for (const d of uiDirs) if (has(path.join(d, '_parts'))) return path.join(d, '_parts');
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

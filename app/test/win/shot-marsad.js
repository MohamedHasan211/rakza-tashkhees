/* shot-marsad.js — صورة من التطبيق الحقيقي (إلكترون)، مش من صفحة مزيّفة.

   بيشغّل main.js الحقيقي (نفس الـIPC ونفس الـpreload ونفس الـStore)، بس بمجلد بيانات
   مؤقت معمول بـseed-marsad.js، وبيدوس زرار «مرصد» الحقيقي، وبياخد صورة من النافذة
   نفسها (capturePage) وبيكتب نص الشاشة في ملف — الصورة والنص مع بعض.

   الاستخدام: xvfb-run -a node_modules/.bin/electron app/test/win/shot-marsad.js [--out DIR] */
'use strict';
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow } = require('electron');

const APP_DIR = path.resolve(__dirname, '..', '..');
const outIdx = process.argv.indexOf('--out');
const OUT = outIdx > 0 ? path.resolve(process.argv[outIdx + 1]) : path.resolve(APP_DIR, '..', 'shot-out');
fs.mkdirSync(OUT, { recursive: true });

const seeded = require(path.join(__dirname, 'seed-marsad.js')).seed();
app.setPath('userData', seeded.userData);
/* النافذة الحقيقية بتحتاج حجم كافي لشاشة مرصد كلها */
app.commandLine.appendSwitch('disable-gpu');

/* التطبيق الحقيقي: نفس main.js اللي بيتشغّل في النسخة */
require(path.join(APP_DIR, 'main.js'));

const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

app.whenReady().then(async function () {
  const log = [];
  try {
    await sleep(2500);
    let win = BrowserWindow.getAllWindows()[0];
    if (!win) { log.push('مفيش نافذة'); throw new Error('no window'); }
    win.setContentSize(1320, 900);
    await sleep(600);
    await win.webContents.executeJavaScript("document.getElementById('btn-marsad').click(); true");
    await sleep(1500);
    /* صورة الشاشة اللي محمد بيشوفها فعلاً أول ما يفتح مرصد (من غير سكرول) */
    const vp = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, 'marsad-viewport.png'), vp.toPNG());

    /* الشاشة طويلة: بنكبر النافذة على قد المحتوى كله عشان الصورة تبان كاملة
       (نفس الـDOM ونفس الـCSS — مش صفحة تانية). */
    const h = await win.webContents.executeJavaScript('Math.ceil(document.body.scrollHeight) || 0');
    if (h > 400) { win.setContentSize(1320, Math.min(h + 60, 6000)); await sleep(700); }
    const text = await win.webContents.executeJavaScript("(document.getElementById('main')||{}).innerText || ''");
    fs.writeFileSync(path.join(OUT, 'marsad-screen.txt'), String(text), 'utf8');
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, 'marsad-window.png'), img.toPNG());
    log.push('صورة: ' + path.join(OUT, 'marsad-window.png') + ' · ' + fs.statSync(path.join(OUT, 'marsad-window.png')).size + ' بايت');
    log.push('نص: ' + path.join(OUT, 'marsad-screen.txt') + ' · ارتفاع المحتوى ' + h);
    console.log(log.join('\n'));
    app.exit(0);
  } catch (e) {
    console.log('FAIL: ' + String(e && e.message || e));
    app.exit(1);
  }
});

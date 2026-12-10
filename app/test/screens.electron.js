/* screens.electron.js — اختبار الشاشات الحقيقي (جوه إلكترون، مش في نود).
   بيشغّل التطبيق على بيانات محفوظة، وبيفتح كل شاشة، وبيعدّ الصفوف اللي الشاشة مسؤولة عنها.
   وبيشغّل نفس الشاشات على بيانات من غير المصدر (عميل فاضي) — والصفوف لازم تختفي.
   بيتشغّل بـ: xvfb-run -a electron test/screens.electron.js  (محتاج شاشة) */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SC = process.env.SCENARIO || 'full';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
require(path.join(ROOT, 'main.js'));

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

const COUNTS = `(function(){
  var q = function(s){ return document.querySelectorAll(s).length; };
  return JSON.stringify({
    view: (document.querySelector('.screen h1')||{}).textContent || null,
    questionCards: q('.qgrid .card'),
    verdicts: q('.card li .sev, .verdict, .card .sev-3, .card .sev-2'),
    gapRows: q('[data-gap-row], .card .qhelp'),
    stage2: q('[data-guard="stage2"] li'),
    healthRows: q('[data-health] .qhelp'),
    cards: q('.screen .card')
  });
})()`;

app.whenReady().then(async function () {
  await sleep(6000);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { console.log('NO WINDOW'); app.quit(); return; }
  const js = function (c) { return win.webContents.executeJavaScript(c); };
  const out = { scenario: SC };

  /* افتح العميل */
  const opened = await js(`(function(){var c=document.querySelector('.client-card'); if(!c) return 'NO_CLIENT'; c.click(); return 'ok';})()`);
  await sleep(800);
  out.answers = JSON.parse(await js(COUNTS));

  /* التحليل: من الشريط العلوي، ولو مقفول من كارت العميل */
  await js(`(function(){var b=Array.from(document.querySelectorAll('#steps .step')).filter(function(x){return x.textContent.indexOf('التحليل')>=0;})[0]; if(b)b.click();})()`);
  await sleep(700);
  out.result = JSON.parse(await js(COUNTS));
  out.resultToast = await js(`(function(){var t=document.getElementById('toast'); return (t&&t.className.indexOf('show')>=0)?t.textContent:'';})()`);
  if (!out.resultGuard) {
    await js(`(function(){var b=Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='العملاء';})[0]; if(b)b.click();})()`);
    await sleep(600);
    await js(`(function(){var c=Array.from(document.querySelectorAll('.client-card button')).filter(function(x){return x.textContent.trim()==='التحليل';})[0]; if(c)c.click();})()`);
    await sleep(800);
    out.result = JSON.parse(await js(COUNTS));
  }
  out.resultGuard = await js(`(function(){var g=document.querySelector('[data-guard="result"]'); return g?g.innerText.replace(/\\s+/g,' ').slice(0,120):'';})()`);

  /* الفجوة */
  await js(`(function(){var b=Array.from(document.querySelectorAll('#steps .step')).filter(function(x){return x.textContent.indexOf('الفجوة')>=0;})[0]; if(b)b.click();})()`);
  await sleep(800);
  out.gaps = JSON.parse(await js(COUNTS));
  out.gapsToast = await js(`(function(){var t=document.getElementById('toast'); return (t&&t.className.indexOf('show')>=0)?t.textContent:'';})()`);

  /* الإعدادات: لوحة الحيوية ومرصد */
  await js(`(function(){var b=Array.from(document.querySelectorAll('#steps .step, .nav button, button')).filter(function(x){return x.textContent.trim()==='الإعدادات';})[0]; if(b)b.click();})()`);
  await sleep(900);
  out.settings = JSON.parse(await js(COUNTS));
  out.health = await js(`(function(){var h=document.querySelector('[data-health]'); return h?h.innerText.replace(/\\s+/g,' ').slice(0,300):'';})()`);
  out.marsad = await js(`(function(){var c=Array.from(document.querySelectorAll('.card')).filter(function(x){return (x.querySelector('h2')||{}).textContent==='مرصد';})[0]; return c?c.innerText.replace(/\\s+/g,' ').slice(0,300):'';})()`);
  fs.writeFileSync('/downloads/screens-' + SC + '.png', (await win.webContents.capturePage()).toPNG());
  console.log('RESULT ' + JSON.stringify(out));
  app.quit();
});

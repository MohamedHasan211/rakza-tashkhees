/* الجزء التالت: الجدول المرجعي بعد إعادة التشغيل — موجود في الإعدادات، والمقارنة بتشتغل لما نوع العميل يتحدد. */
const fs = require('fs'); const path = require('path');
const LOG = '/downloads/persist-log.txt';
function log() { try { fs.appendFileSync(LOG, Array.from(arguments).join(' ') + '\n'); } catch (e) {} }
const { app, BrowserWindow } = require('electron');
app.disableHardwareAcceleration(); app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = (w, c) => w.webContents.executeJavaScript(c).catch(e => 'ERR ' + String(e && e.message || e).slice(0,140));
app.whenReady().then(async () => {
  await sleep(5000);
  const win = BrowserWindow.getAllWindows()[0];
  log('SETTINGS_BENCH', await ev(win, `(function(){ return window.rakza.getSettings().then(function(s){ return JSON.stringify(s.bench||[]); }); })()`));
  await ev(win, `(function(){ var e = Array.from(document.querySelectorAll('*')).filter(function(x){return x.children.length===0 && x.textContent.trim()==='عميل البقاء';}); if(e.length) e[0].click(); return !!e.length; })()`);
  await sleep(1200);
  await ev(win, `(function(){ var b = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.indexOf('خلصت')>=0;})[0]; if(b) b.click(); return !!b; })()`);
  await sleep(1500);
  await ev(win, `(function(){ var r = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='التقرير الداخلي';})[0]; if(r) r.click(); return !!r; })()`);
  await sleep(2300);
  log('focus type', await ev(win, `(function(){ var i = document.querySelector('[data-fkey="benchwho:type"]'); if(!i) return 'missing'; i.scrollIntoView({block:'center'}); i.focus(); return document.activeElement===i?'ok':'nofocus'; })()`));
  await sleep(200); win.webContents.insertText('مطعم');
  await sleep(400);
  log('size', await ev(win, `(function(){ var b = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='صغير' && x.className.indexOf('pill')>=0;}).pop(); if(!b) return 'missing'; b.click(); return 'ok'; })()`));
  await sleep(1000);
  log('focus act', await ev(win, `(function(){ var i = document.querySelector('[data-fkey="benchact:deals"]'); if(!i) return 'missing'; i.focus(); return document.activeElement===i?'ok':'nofocus'; })()`));
  await sleep(200); win.webContents.insertText('5');
  await sleep(800);
  log('BENCH_AFTER ' + await ev(win, `(function(){ var h = Array.from(document.querySelectorAll('h2')).filter(function(x){return x.textContent.indexOf('مقارنة بالجدول المرجعي')>=0;})[0]; if(!h) return 'MISSING'; h.scrollIntoView({block:'start'}); return h.closest('.card').innerText.replace(/\\n+/g,' | ').slice(0,300); })()`));
  await sleep(600);
  fs.writeFileSync('/downloads/persist-bench.png', (await win.webContents.capturePage()).toPNG());
  log('SHOT ok');
  app.quit();
});

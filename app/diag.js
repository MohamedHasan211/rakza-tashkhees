const fs = require('fs'); const path = require('path');
const LOG = '/downloads/diag-log.txt';
function log() { try { fs.appendFileSync(LOG, Array.from(arguments).join(' ') + '\n'); } catch (e) {} }
const { app, BrowserWindow } = require('electron');
app.disableHardwareAcceleration(); app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = (w, c) => w.webContents.executeJavaScript(c).catch(e => 'ERR ' + String(e).slice(0,100));
const SEL = n => `Array.from(document.querySelectorAll('input')).filter(function(i){return (i.placeholder||'').indexOf('مثال')>=0;})[${n}]`;
app.whenReady().then(async () => {
  await sleep(5000);
  const win = BrowserWindow.getAllWindows()[0];
  await ev(win, `window.rakza.saveState({clients:[],settings:{},book:null,design:{}})`);
  win.reload(); await sleep(4000);
  await ev(win, `(function(){ var b = Array.from(document.querySelectorAll('button,a')).filter(function(x){return x.textContent.trim()==='الإعدادات';})[0]; if(b) b.click(); return !!b; })()`);
  await sleep(1500);
  await ev(win, `(function(){ ${SEL(0)}.focus(); return 1; })()`);
  for (const ch of '900') {
    win.webContents.sendInputEvent({ type: 'char', keyCode: ch });
    await sleep(120);
    log('after ' + ch + ' = ' + await ev(win, `(function(){ var a=${SEL(0)}; return JSON.stringify({v:a.value, act: (document.activeElement&&document.activeElement.getAttribute('data-fkey'))||document.activeElement.tagName, same: a === document.activeElement}); })()`));
  }
  await sleep(800);
  log('later = ' + await ev(win, `(function(){ var a=${SEL(0)}; return JSON.stringify({v:a.value}); })()`));
  app.quit();
});

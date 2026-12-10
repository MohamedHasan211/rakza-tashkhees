/* كتابة حقيقية بإيد (sendInputEvent) في صندوق «رد العميل»، مش حقن قيمة. */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
const TEXT = 'عندي شركة صغيرة وببيع خدمة تسويق، العميل بيقولي غالي وبمشي.';

app.whenReady().then(async () => {
  await sleep(6000);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { console.log('NO WINDOW'); app.quit(); return; }
  await win.webContents.executeJavaScript(`window.rakza.saveState({clients:[{id:'c-type',name:'عميل تجريبي',answers:{},createdAt:'2026-12-10T14:00:00.000Z'}],settings:{},book:null,design:{}})`);
  win.reload();
  await sleep(4500);
  console.log('PICK', await win.webContents.executeJavaScript(`(function(){
    var els = Array.from(document.querySelectorAll('*')).filter(function(e){ return e.children.length === 0 && e.textContent.trim() === 'عميل تجريبي'; });
    if (!els.length) return 'no-client-row';
    els[0].click(); return 'clicked-client';
  })()`));
  await sleep(1200);
  console.log('STEP', await win.webContents.executeJavaScript(`(function(){ var b=Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='١البداية';})[0] || Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.indexOf('البداية')>=0;})[0]; if(b) b.click(); return !!b; })()`));
  await sleep(1500);
  const info = await win.webContents.executeJavaScript(`(function(){
    var tas = Array.from(document.querySelectorAll('textarea')).filter(function(t){ return t.offsetParent !== null; });
    var ta = tas.filter(function(t){ return (t.placeholder||'').indexOf('التسجيل هنا') >= 0; })[0] || tas[0];
    if (!ta) return 'no-visible-textarea count=' + document.querySelectorAll('textarea').length;
    ta.focus(); ta.scrollIntoView({block:'center'});
    window.__ta = ta;
    return 'visible=' + tas.length + ' total=' + document.querySelectorAll('textarea').length + ' focused=' + (document.activeElement === ta);
  })()`);
  console.log('FOCUS', info);
  const chars = Array.from(TEXT);
  for (const ch of chars) {
    win.webContents.sendInputEvent({ type: 'char', keyCode: ch });
    await sleep(25);
  }
  await sleep(1200);
  const r1 = await win.webContents.executeJavaScript(`(function(){
    var ta = window.__ta;
    return JSON.stringify({ len: ta.value.length, sameNode: document.querySelectorAll('textarea').length && Array.from(document.querySelectorAll('textarea')).indexOf(ta) >= 0, active: document.activeElement === ta, head: ta.value.slice(0, 25) });
  })()`);
  console.log('AFTER_TYPING', r1);
  await sleep(1500);
  const r2 = await win.webContents.executeJavaScript(`(function(){
    var ta = window.__ta;
    var cards = Array.from(document.querySelectorAll('.card')).map(function(c){ return c.innerText.replace(/\\s+/g,' '); });
    return JSON.stringify({ len: ta.value.length, stillThere: document.body.contains(ta), active: document.activeElement === ta, check: (cards.filter(function(c){ return c.indexOf('فحص التسجيل') === 0; })[0] || '').slice(0, 200) });
  })()`);
  console.log('AFTER_2700', r2);
  fs.writeFileSync('/downloads/typing-real-after-fix.png', (await win.webContents.capturePage()).toPNG());
  console.log('SHOT ok');
  app.quit();
});

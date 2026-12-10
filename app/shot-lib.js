/* بيفتح المكتبة والإعدادات في التطبيق الحقيقي ويصوّرهم. */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
app.whenReady().then(async () => {
  await sleep(6000);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { console.log('NO WINDOW'); app.quit(); return; }
  await win.webContents.executeJavaScript(`(function(){ var b=Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='المكتبة';})[0]; if(b) b.click(); return !!b; })()`);
  await sleep(2500);
  const lib = await win.webContents.executeJavaScript(`(function(){
    var hs = Array.from(document.querySelectorAll('h2')).filter(function(h){ return h.textContent.trim()==='تصميم التدريب'; })[0];
    if (!hs) return 'no-design-card:' + Array.from(document.querySelectorAll('h2')).map(function(h){return h.textContent.trim();}).join('/');
    hs.scrollIntoView({block:'start'});
    return hs.parentElement.innerText.replace(/\\n+/g,' | ').slice(0, 420);
  })()`);
  console.log('LIB', lib);
  await sleep(800);
  fs.writeFileSync('/downloads/library-design.png', (await win.webContents.capturePage()).toPNG());
  console.log('SHOT lib ok');
  await win.webContents.executeJavaScript(`(function(){ var b=Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='الإعدادات';})[0]; if(b) b.click(); return !!b; })()`);
  await sleep(2000);
  const money = await win.webContents.executeJavaScript(`(function(){
    var hs = Array.from(document.querySelectorAll('h2')).filter(function(h){ return h.textContent.trim()==='تسعير ملف التدريب'; })[0];
    if (!hs) return 'no-money-card';
    hs.scrollIntoView({block:'start'});
    return hs.parentElement.innerText.replace(/\\n+/g,' | ').slice(0, 260);
  })()`);
  console.log('MONEY', money);
  await sleep(800);
  fs.writeFileSync('/downloads/plan-money-settings.png', (await win.webContents.capturePage()).toPNG());
  console.log('SHOT settings ok');
  app.quit();
});

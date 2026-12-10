// تجربة كاملة: البداية → لزق التسجيل → فحص → كمّل: حالة التعريف
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const root = '/downloads/rakza-app';
const transcript = process.env.TRANSCRIPT || '';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.setPath('userData', '/tmp/shotuserdata3');
const state = { version: 3, clients: [], template: null, formMaps: {}, harvest: null, library: [],
  definition: { field: '', experience: '', daily: '', size: '', buyer: '', evidence: {} },
  design: { text: '', type: '', learner: true, last: null, clientName: 'أحمد سمير', beginMsg: '', beginFrom: 'قالب جاهز' } };
['llm:status', 'settings:get', 'google:status', 'pack:info', 'update:status', 'harvest:config', 'update:check', 'state:save']
  .forEach(ch => ipcMain.handle(ch, () => ({ ok: true })));
ipcMain.handle('state:load', () => state);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 950, show: false, webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true } });
  win.webContents.on('console-message', (e, lvl, msg) => { if (String(msg).length) console.log('CONSOLE:', String(msg).slice(0, 300)); });
  await win.loadFile(path.join(root, 'ui', 'index.html'));
  await new Promise(r => setTimeout(r, 2200));
  const T = JSON.stringify(transcript);
  const step1 = await win.webContents.executeJavaScript(`
    (function(){
      var b = Array.from(document.querySelectorAll('#steps button')).filter(function(x){ return x.textContent.indexOf('البداية') >= 0; })[0];
      if (!b) return 'no-nav';
      b.click();
      var ta = document.querySelector('textarea');
      if (!ta) return 'no-textarea';
      ta.value = ${T};
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return 'pasted';
    })()
  `);
  await new Promise(r => setTimeout(r, 800));
  const step2 = await win.webContents.executeJavaScript(`
    (function(){
      var btns = Array.from(document.querySelectorAll('button'));
      var t = btns.filter(function(b){ return b.textContent.indexOf('كمّل') >= 0; })[0];
      if (!t) return 'no-button:' + btns.map(function(b){return b.textContent.trim().slice(0,20);}).join('|');
      t.click();
      return 'clicked';
    })()
  `);
  await new Promise(r => setTimeout(r, 1200));
  const body = await win.webContents.executeJavaScript(`document.body.innerText.slice(0, 1600)`);
  const inputs = await win.webContents.executeJavaScript(`Array.from(document.querySelectorAll('input[type=text]')).map(function(i){return i.value;})`);
  const img = await win.webContents.capturePage();
  fs.writeFileSync('/downloads/flow-definition.png', img.toPNG());
  console.log(JSON.stringify({ step1, step2, inputs, body }, null, 1));
  app.quit();
});

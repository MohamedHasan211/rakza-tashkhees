// سكرين شوت لشاشة سكربت الفويس نوت، بنص تسجيل مختلف كل مرة
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const root = '/downloads/rakza-app';
const transcript = process.env.TRANSCRIPT || '';
const out = process.env.OUT || '/downloads/script-screen.png';
const defJson = process.env.DEF || '{}';
const CLICK = JSON.stringify(process.env.CLICK || 'البداية');
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.setPath('userData', '/tmp/shotuserdata2');

const state = {
  version: 3, clients: [], template: null, formMaps: {}, harvest: null,
  library: [],
  definition: JSON.parse(defJson),
  design: { text: transcript, type: 'small', learner: true, last: null, clientName: process.env.CNAME || '', clientGender: '', beginMsg: '', beginFrom: 'قالب جاهز' }
};
['llm:status', 'settings:get', 'google:status', 'pack:info', 'update:status', 'harvest:config', 'update:check', 'state:save']
  .forEach(ch => ipcMain.handle(ch, () => ({ ok: true })));
ipcMain.handle('state:load', () => state);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 1500, show: false, webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true } });
  win.webContents.on('console-message', (e, lvl, msg) => { if (String(msg).length) console.log('CONSOLE:', String(msg).slice(0,400)); });
  win.webContents.on('render-process-gone', (e, d) => console.log('GONE', JSON.stringify(d)));
  await win.loadFile(path.join(root, 'ui', 'index.html'));
  await new Promise(r => setTimeout(r, 2500));
  let clicked = 'err';
  try { clicked = await win.webContents.executeJavaScript(`
    (function(){
      var btns = Array.from(document.querySelectorAll('#steps button'));
      var t = btns.filter(function(b){ return b.textContent.indexOf(${CLICK}) >= 0; })[0];
      if (t) { t.click(); return 'ok'; }
      return 'not-found:' + btns.map(function(b){return b.textContent.trim();}).join('|');
    })()
  `); } catch (e) { console.log('EXEC ERROR:', String(e && e.message || e)); }
  await new Promise(r => setTimeout(r, 1200));
  let body = '';
  try { body = await win.webContents.executeJavaScript(`document.body.innerText.slice(0, 1500)`); } catch (e) { body = 'BODY ERROR: ' + String(e && e.message || e); }
  const scroll = parseInt(process.env.SCROLL || '0', 10);
  if (scroll) { await win.webContents.executeJavaScript('window.scrollTo(0,' + scroll + ')'); await new Promise(r => setTimeout(r, 600)); }
  const img = await win.webContents.capturePage();
  fs.writeFileSync(out, img.toPNG());
  console.log(JSON.stringify({ clicked, out, body }, null, 1));
  app.quit();
});

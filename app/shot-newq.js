// صور: (أ) الإعدادات وفيها اختيارين الجنس، (ب) الفورم بعد التصريف
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const root = '/downloads/rakza-app';
const tpl = JSON.parse(fs.readFileSync('/tmp/tpl2.json', 'utf8'));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.setPath('userData', '/tmp/shotuserdata5');
const state = {
  version: 3, library: [], harvest: null, formMaps: {},
  definition: { field: 'تدريب مبيعات', experience: '٤ سنين', daily: 'بيقابل عملاء', size: '٣ مندوبين', buyer: 'شركات صغيرة', evidence: {} },
  design: { text: 'عندي شركة صغيرة بتبيع خدمات تدريب', type: 'small', learner: true,
    last: { template: tpl.template, signals: tpl.signals, genderLine: tpl.line }, clientName: 'شهد', senderGender: 'm', clientGender: 'f', beginMsg: '', beginFrom: 'قالب جاهز' },
  template: tpl.template, clients: []
};
['llm:status', 'settings:get', 'google:status', 'pack:info', 'update:status', 'harvest:config', 'update:check', 'state:save']
  .forEach(ch => ipcMain.handle(ch, () => ({ ok: true })));
ipcMain.handle('state:load', () => state);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 950, show: false, webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true } });
  win.webContents.on('console-message', (e, lvl, msg) => { if (String(msg).length) console.log('CONSOLE:', String(msg).slice(0, 200)); });
  await win.loadFile(path.join(root, 'ui', 'index.html'));
  await new Promise(r => setTimeout(r, 2200));
  await win.webContents.executeJavaScript(`window.RakzaGender && window.RakzaGender.setSettings({sender:'m', client:'f'}); 'ok'`);
  const s1 = await win.webContents.executeJavaScript(`
    (function(){
      var b = Array.from(document.querySelectorAll('button')).filter(function(x){ return x.textContent.trim() === 'الإعدادات'; })[0];
      if (b) { b.click(); return 'settings'; }
      return 'no-settings';
    })()
  `);
  await new Promise(r => setTimeout(r, 1200));
  fs.writeFileSync('/downloads/x-settings.png', (await win.webContents.capturePage()).toPNG());
  const s1body = await win.webContents.executeJavaScript(`document.body.innerText.slice(0, 700)`);
  const s2 = await win.webContents.executeJavaScript(`
    (function(){
      var b = Array.from(document.querySelectorAll('#steps button')).filter(function(x){ return x.textContent.indexOf('الفورم') >= 0; })[0];
      if (b) { b.click(); return 'design'; }
      return 'no-design';
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  const found = await win.webContents.executeJavaScript(`
    (function(){
      var all = Array.from(document.querySelectorAll('*')).filter(function(x){ return x.children.length===0 && /عشر أشخاص/.test(x.textContent); });
      if (all.length) { all[0].scrollIntoView({block:'center'}); return 'scrolled:'+all[0].textContent.slice(0,60); }
      return 'not-found';
    })()
  `);
  console.log('FOUND', found);
  await new Promise(r => setTimeout(r, 400));
  fs.writeFileSync('/downloads/form-newq.png', (await win.webContents.capturePage()).toPNG());
  const s2body = await win.webContents.executeJavaScript(`document.body.innerText.slice(0, 900)`);
  console.log(JSON.stringify({ s1, s1body, s2, s2body }, null, 1));
  app.quit();
});

// سكرين شوت لشاشة «حالة التعريف» من التطبيق نفسه
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const root = '/downloads/rakza-app';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.setPath('userData', '/tmp/shotuserdata');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 900, show: false, webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true } });
  await win.loadFile(path.join(root, 'ui', 'index.html'));
  await new Promise(r => setTimeout(r, 2500));
  const out = await win.webContents.executeJavaScript(`
    (function(){
      var res = {clicked:null, navTexts:[]};
      var btns = Array.from(document.querySelectorAll('#steps button'));
      res.navTexts = btns.map(function(b){ return b.textContent.trim(); });
      var t = btns.filter(function(b){ return b.textContent.indexOf('حالة التعريف') >= 0; })[0];
      if (t) { t.click(); res.clicked = 'ok'; }
      return res;
    })()
  `);
  await new Promise(r => setTimeout(r, 1200));
  const body = await win.webContents.executeJavaScript(`document.body.innerText.slice(0, 1200)`);
  const img = await win.webContents.capturePage();
  fs.writeFileSync('/downloads/def-screen.png', img.toPNG());
  console.log(JSON.stringify({ out, body }, null, 1));
  app.quit();
});

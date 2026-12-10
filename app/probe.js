const path = require('path');
const fs = require('fs');
const { app, BrowserWindow } = require('electron');
app.disableHardwareAcceleration();
require(path.join(__dirname, 'main.js'));
fs.appendFileSync('/downloads/probe.log', 'script loaded\n');
app.whenReady().then(async () => {
  fs.appendFileSync('/downloads/probe.log', 'ready\n');
  await new Promise(r => setTimeout(r, 5000));
  const wins = BrowserWindow.getAllWindows();
  fs.appendFileSync('/downloads/probe.log', 'windows=' + wins.length + '\n');
  if (wins[0]) {
    const v = await wins[0].webContents.executeJavaScript('typeof window.rakza').catch(e => 'ERR ' + String(e).slice(0,80));
    fs.appendFileSync('/downloads/probe.log', 'rakza=' + v + '\n');
  }
  app.quit();
});

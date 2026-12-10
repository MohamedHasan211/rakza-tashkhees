/* الجزء التاني: نفتح البرنامج من جديد (عملية جديدة) ونشوف اللي على القرص واللي على الشاشة. */
const fs = require('fs'); const path = require('path');
const LOG = '/downloads/persist-log.txt';
function log() { try { fs.appendFileSync(LOG, Array.from(arguments).join(' ') + '\n'); } catch (e) {} }
const { app, BrowserWindow } = require('electron');
app.disableHardwareAcceleration(); app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = (w, c) => w.webContents.executeJavaScript(c).catch(e => 'ERR ' + String(e && e.message || e).slice(0,140));
const DATA = '/home/sandbox/.config/Rakza/rakza-data.json';
app.whenReady().then(async () => {
  await sleep(5000);
  const win = BrowserWindow.getAllWindows()[0];
  /* ١) القرص */
  try {
    const d = JSON.parse(fs.readFileSync(DATA, 'utf8'));
    const c = (d.clients || [])[0] || {};
    log('DISK', JSON.stringify({
      clients: (d.clients || []).length, name: c.name || null,
      diagnoses: (c.diagnoses || []).map(function (x) { return x.at; }),
      progress: (c.progress || []).length,
      fuAck: (c.fuAck || {}).forDue || null,
      corrections: (c.corrections || []).length,
      trainers: (d.trainers || []).map(function (t) { return t.name; })
    }));
  } catch (e) { log('DISK_ERR ' + e.message); }
  /* ٢) الشاشة الأولى */
  log('HOME_CLIENTS', await ev(win, `(function(){ var g = document.querySelectorAll('.client-card'); return g.length; })()`));
  log('REMINDER', await ev(win, `(function(){ var h = Array.from(document.querySelectorAll('h2')).filter(function(x){return x.textContent.indexOf('محتاج انتباهك')>=0;})[0]; return h ? 'VISIBLE: ' + h.closest('.card').innerText.replace(/\\n+/g,' | ').slice(0,160) : 'HIDDEN'; })()`));
  fs.writeFileSync('/downloads/persist-home.png', (await win.webContents.capturePage()).toPNG());
  /* ٣) العميل */
  await ev(win, `(function(){ var e = Array.from(document.querySelectorAll('*')).filter(function(x){return x.children.length===0 && x.textContent.trim()==='عميل البقاء';}); if(e.length) e[0].click(); return !!e.length; })()`);
  await sleep(1200);
  await ev(win, `(function(){ var b = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.indexOf('خلصت')>=0;})[0]; if(b) b.click(); return !!b; })()`);
  await sleep(1500);
  await ev(win, `(function(){ var r = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='التقرير الداخلي';})[0]; if(r) r.click(); return !!r; })()`);
  await sleep(2300);
  const grab = t => `(function(){ var h = Array.from(document.querySelectorAll('h2')).filter(function(x){return x.textContent.indexOf('${t}')>=0;})[0]; if(!h) return 'MISSING'; return h.closest('.card').innerText.replace(/\\n+/g,' | ').slice(0,320); })()`;
  log('HISTORY ' + await ev(win, grab('مقارنة بالتشخيص اللي قبله')));
  log('PROGRESS ' + await ev(win, grab('سجل تقدم المتدرب')));
  log('BENCH ' + await ev(win, grab('مقارنة بالجدول المرجعي')));
  log('CORR ' + await ev(win, grab('تصحيحاتي على العميل')));
  log('FOLLOWUP ' + await ev(win, grab('متابعة الـ٣ شهور')));
  await ev(win, `(function(){ var h = Array.from(document.querySelectorAll('h2')).filter(function(x){return x.textContent.indexOf('سجل تقدم المتدرب')>=0;})[0]; if(h) h.scrollIntoView({block:'start'}); return !!h; })()`);
  await sleep(700);
  fs.writeFileSync('/downloads/persist-report.png', (await win.webContents.capturePage()).toPNG());
  log('SHOTS ok');
  app.quit();
});

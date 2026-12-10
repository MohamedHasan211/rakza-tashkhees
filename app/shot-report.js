// سكرين شوت للتقرير الداخلي مع سطر الفجوة بين التقييم الذاتي والأداء
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const root = '/downloads/rakza-app';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.setPath('userData', '/tmp/shotuserdata4');
const answers = {
  client_type: 'صاحب مشروع قائم', q_offer_what: 'خدمة', q_offer_price_vs: 'أغلى',
  q_offer_objection: 'بقلل السعر', q_offer_diff: '', q_offer_sentence: 'بصعوبة',
  q_proc_followup_when: 'لما العميل يرد', q_proc_win: '١ – ٢', q_prob_shape: 'مفيش عملاء جدد',
  q_money_revenue: '٢٥ – ٥٠ ألف', c_hours_week: '٢ – ٤ ساعات', c_session_len: '٩٠ دقيقة', c_deadline: 'شهر'
};
const state = {
  version: 3, library: [], template: null, formMaps: {}, harvest: null,
  definition: { field: 'تدريب مبيعات', experience: '٨ من عشرة', daily: 'بيقابل عملاء', size: '٣ مندوبين', buyer: 'شركات صغيرة', selfTen: 8 },
  design: { text: '', type: 'small', learner: true, last: null, clientName: 'شهد', clientGender: 'f', beginMsg: '', beginFrom: 'قالب جاهز' },
  clients: [{
    id: 'c1', name: 'شهد', phone: '01000000000', type: 'small', answers: answers,
    voice: { note: null, byQuestion: {} }, tests: [{ at: new Date().toISOString(), score: { total: 45 } }],
    follow: { questions: [], notes: [], review: [], text: '', pulledAt: null }, stepTimes: {}
  }],
  currentId: 'c1'
};
['llm:status', 'settings:get', 'google:status', 'pack:info', 'update:status', 'harvest:config', 'update:check', 'state:save']
  .forEach(ch => ipcMain.handle(ch, () => ({ ok: true })));
ipcMain.handle('state:load', () => state);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 950, show: false, webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true } });
  win.webContents.on('console-message', (e, lvl, msg) => { if (String(msg).length) console.log('CONSOLE:', String(msg).slice(0, 300)); });
  await win.loadFile(path.join(root, 'ui', 'index.html'));
  await new Promise(r => setTimeout(r, 2200));
  const r1 = await win.webContents.executeJavaScript(`
    (function(){
      var btns = Array.from(document.querySelectorAll('button'));
      var b = btns.filter(function(x){ return x.textContent.trim() === 'شهد' || x.textContent.indexOf('شهد') >= 0; })[0];
      if (b) { b.click(); return 'opened'; }
      return 'no-client:' + btns.slice(0,12).map(function(x){return x.textContent.trim().slice(0,18);}).join('|');
    })()
  `);
  await new Promise(r => setTimeout(r, 1000));
  const r2 = await win.webContents.executeJavaScript(`
    (function(){
      var nav = Array.from(document.querySelectorAll('#steps button')).filter(function(x){ return x.textContent.indexOf('التحليل') >= 0; })[0];
      if (nav) nav.click();
      return nav ? 'nav-ok' : 'no-nav';
    })()
  `);
  await new Promise(r => setTimeout(r, 1500));
  const r3 = await win.webContents.executeJavaScript(`
    (function(){
      var b = Array.from(document.querySelectorAll('button')).filter(function(x){ return x.textContent.indexOf('التقرير الداخلي') >= 0; })[0];
      if (b) { b.click(); return 'report-ok'; }
      return 'no-report:' + Array.from(document.querySelectorAll('button')).map(function(x){return x.textContent.trim().slice(0,20);}).slice(0,15).join('|');
    })()
  `);
  await new Promise(r => setTimeout(r, 1800));
  const body = await win.webContents.executeJavaScript(`document.body.innerText`);
  const hasGap = body.indexOf('الفجوة بين تقييمه') >= 0;
  const idx = body.indexOf('الفجوة بين تقييمه');
  const img = await win.webContents.capturePage();
  fs.writeFileSync('/downloads/report-gap.png', img.toPNG());
  console.log(JSON.stringify({ r1, r2, r3, hasGap, gapText: hasGap ? body.slice(idx, idx + 120) : '' }, null, 1));
  app.quit();
});

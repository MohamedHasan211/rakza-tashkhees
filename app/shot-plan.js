/* بيشغّل التطبيق الحقيقي، بيحط عميل بإجابات، بيفتح شاشة التقرير، وبيصوّر ملف التدريب. */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
const ANSWERS = {
  client_type: 'فريلانسر',
  c_hours_week: '٤ – ٦ ساعات', c_session_len: '١٢٠ دقيقة', c_time_of_day: 'مسائي', c_deadline: 'شهر',
  q_offer_price_vs: 'أغلى', q_offer_diff: 1, q_offer_sentence: 'بصعوبة', q_offer_objection: 'بقلل السعر',
  q_team_who: 'أنا لوحدي', q_team_training: 'مرة', q_team_measure: 1,
  q_proc_followup_when: 'لما العميل يرد', q_proc_followup_who: 'مفيش حد', q_proc_win: '١ – ٢',
  q_proc_drop: 'بعد عرض السعر', q_proc_file: 'لأ، كله في دماغي'
};
app.whenReady().then(async () => {
  await sleep(6000);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { console.log('NO WINDOW'); app.quit(); return; }
  await win.webContents.executeJavaScript(`window.rakza.saveState({clients:[{id:'c-test',name:'عميل تجريبي',answers:${JSON.stringify(ANSWERS)},createdAt:'2026-12-10T14:00:00.000Z'}],settings:{},book:null,design:{}})`)
    .then(r => console.log('SAVED', !!r)).catch(e => console.log('SAVE_ERR', String(e).slice(0,120)));
  win.reload();
  await sleep(5000);
  const pick = await win.webContents.executeJavaScript(`(function(){
    var els = Array.from(document.querySelectorAll('*')).filter(function(e){ return e.children.length === 0 && e.textContent.trim() === 'عميل تجريبي'; });
    if (!els.length) return 'no-client-row';
    els[0].click(); return 'clicked-client';
  })()`);
  console.log('PICK', pick);
  await sleep(1200);
  await win.webContents.executeJavaScript(`(function(){
    var b = Array.from(document.querySelectorAll('button')).filter(function(x){ return x.textContent.indexOf('خلصت') >= 0; })[0];
    if (b) b.click(); return !!b;
  })()`);
  await sleep(1500);
  console.log('ANALYSIS_HEADS', await win.webContents.executeJavaScript(`JSON.stringify({h1: (document.querySelector('h1')||{}).textContent, buttons: Array.from(document.querySelectorAll('button')).map(function(b){return b.textContent.trim();}).slice(0,14)})`));
  const step = await win.webContents.executeJavaScript(`(function(){
    var r = Array.from(document.querySelectorAll('button')).filter(function(x){ return x.textContent.trim() === 'التقرير الداخلي'; })[0];
    if (!r) return 'no-report-button';
    r.click(); return 'clicked-report';
  })()`);
  console.log('STEP', step);
  await sleep(2000);
  const info = await win.webContents.executeJavaScript(`(function(){
    var cards = Array.from(document.querySelectorAll('.card'));
    var pf = cards.filter(function(c){ return c.innerText.indexOf('ملف التدريب') >= 0; })[0];
    var out = { found: !!pf, deliverable: '', tracks: [], trainer: '' };
    if (pf) {
      var t = pf.innerText.replace(/\\n+/g,' | ');
      out.text = t.slice(0, 1400);
      out.deliverable = t.indexOf('قابل للتسليم') >= 0 ? 'line-present' : 'missing';
    }
    var heads = Array.from(document.querySelectorAll('h2')).map(function(h){ return h.textContent; });
    out.heads = heads.slice(0, 12).join(' / ');
    return JSON.stringify(out);
  })()`);
  console.log('INFO', info);
  await win.webContents.executeJavaScript(`(function(){
    var hs = Array.from(document.querySelectorAll('h2')).filter(function(h){ return h.textContent.trim() === 'ملف التدريب'; })[0];
    if (hs) hs.scrollIntoView({block:'start'});
    return !!hs;
  })()`);
  await sleep(700);
  fs.writeFileSync('/downloads/planfile-screen.png', (await win.webContents.capturePage()).toPNG());
  console.log('SHOT plan ok');
  await win.webContents.executeJavaScript(`(function(){
    var b = Array.from(document.querySelectorAll('button')).filter(function(x){ return x.textContent.trim() === 'الإعدادات'; })[0];
    if (b) b.click(); return !!b;
  })()`);
  await sleep(1500);
  const money = await win.webContents.executeJavaScript(`(function(){
    var hs = Array.from(document.querySelectorAll('h2')).filter(function(h){ return h.textContent.trim() === 'تسعير ملف التدريب'; })[0];
    if (!hs) return 'no-money-card:' + Array.from(document.querySelectorAll('h2')).map(function(h){return h.textContent.trim();}).join('/');
    hs.scrollIntoView({block:'start'});
    return hs.parentElement.innerText.replace(/\n+/g,' | ').slice(0,300);
  })()`);
  console.log('MONEY', money);
  await sleep(700);
  fs.writeFileSync('/downloads/plan-money-settings.png', (await win.webContents.capturePage()).toPNG());
  console.log('SHOT settings ok');
  app.quit();
});

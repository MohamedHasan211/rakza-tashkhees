/* الجزء الأول: نحط بيانات كاملة، نحفظها من مسار البرنامج نفسه، وبعدين نقفل. */
const fs = require('fs'); const path = require('path');
const LOG = '/downloads/persist-log.txt';
function log() { try { fs.appendFileSync(LOG, Array.from(arguments).join(' ') + '\n'); } catch (e) {} }
const { app, BrowserWindow } = require('electron');
app.disableHardwareAcceleration(); app.commandLine.appendSwitch('disable-gpu');
require(path.join(__dirname, 'main.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = (w, c) => w.webContents.executeJavaScript(c).catch(e => 'ERR ' + String(e && e.message || e).slice(0,140));
const DATA = '/home/sandbox/.config/Rakza/rakza-data.json';
const ANSWERS = { client_type: 'فريلانسر', c_hours_week: '٤ – ٦ ساعات', c_session_len: '١٢٠ دقيقة', c_time_of_day: 'مسائي', c_deadline: 'شهر',
  q_offer_price_vs: 'أغلى', q_offer_diff: 1, q_offer_sentence: 'بصعوبة', q_offer_objection: 'بقلل السعر',
  q_team_who: 'أنا لوحدي', q_team_training: 'مرة', q_team_measure: 1,
  q_proc_followup_when: 'لما العميل يرد', q_proc_followup_who: 'مفيش حد', q_proc_win: '١ – ٢', q_proc_drop: 'بعد عرض السعر', q_proc_file: 'لأ، كله في دماغي' };
const R1 = { dims: [{ id: 'offer', count: 3 }, { id: 'team', count: 2 }], verdicts: [{ id: 'v1' }, { id: 'v2' }] };
const R2 = { dims: [{ id: 'offer', count: 1 }, { id: 'team', count: 2 }], verdicts: [{ id: 'v1' }] };
app.whenReady().then(async () => {
  await sleep(5000);
  const win = BrowserWindow.getAllWindows()[0];
  const client = { id: 'c-persist', name: 'عميل البقاء', answers: ANSWERS, createdAt: '2026-09-01T09:00:00.000Z',
    diagnoses: [{ at: '2026-09-01', scorePct: 40, R: R1 }, { at: '2026-12-01', scorePct: 70, R: R2 }],
    progress: [
      { at: '2026-09-01', session: 'جلسة ١', did: 'كتب جملة القيمة', evidence: 'تسجيل ١', verdict: 'up' },
      { at: '2026-09-08', session: 'جلسة ٢', did: 'مشى صفقة بالخطوات', evidence: 'ملف الصفقة', verdict: 'flat' },
      { at: '2026-09-15', session: 'جلسة ٣', did: 'جاب ٣ مكالمات', evidence: '٣ تسجيلات', verdict: 'up' }
    ],
    fuAck: { forDue: '2026-12-01', at: '2026-12-02T10:00:00.000Z' } };
  await ev(win, `window.rakza.saveState({clients:[${JSON.stringify(client)}],settings:{},book:null,design:{},trainers:[{id:'t1',name:'مدرب أحمد',specialties:['إغلاق'],hourlyRate:250,switches:[]}],qlog:{}})`);
  await ev(win, `window.rakza.setSettings({bench:[{type:'مطعم',size:'small',dim:'deals',min:3,max:8,source:'',provisional:true,at:'2026-12-10'}]})`);
  win.reload(); await sleep(4200);
  /* حفظ حقيقي من مسار البرنامج: تسجيل تصحيح */
  await ev(win, `(function(){ var e = Array.from(document.querySelectorAll('*')).filter(function(x){return x.children.length===0 && x.textContent.trim()==='عميل البقاء';}); if(e.length) e[0].click(); return !!e.length; })()`);
  await sleep(1100);
  await ev(win, `(function(){ var b = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.indexOf('خلصت')>=0;})[0]; if(b) b.click(); return !!b; })()`);
  await sleep(1500);
  await ev(win, `(function(){ var r = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='التقرير الداخلي';})[0]; if(r) r.click(); return !!r; })()`);
  await sleep(2000);
  log('save trigger', await ev(win, `(function(){ var b = Array.from(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='سجّل تصحيح';})[0]; if(!b) return 'missing'; b.click(); return 'ok'; })()`));
  await sleep(1500);
  /* اللي على القرص بعد الحفظ */
  try {
    const d = JSON.parse(fs.readFileSync(DATA, 'utf8'));
    const c = (d.clients || [])[0] || {};
    log('DISK', JSON.stringify({
      diagnoses: (c.diagnoses || []).length,
      progress: (c.progress || []).length,
      fuAck: (c.fuAck || {}).forDue || null,
      corrections: (c.corrections || []).length,
      trainers: (d.trainers || []).length,
      trainerName: ((d.trainers || [])[0] || {}).name || null
    }));
  } catch (e) { log('DISK_ERR ' + e.message); }
  app.quit();
});

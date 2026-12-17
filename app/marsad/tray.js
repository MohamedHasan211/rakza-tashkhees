/* مرصد — أيقونة التربيز: الحالة بكلام، وقرار الإغلاق.

   كل اللي هنا دوال خالصة (بتاخد حالة وبترجّع كلام أو قرار)، عشان تتختبر من غير
   Electron ومن غير شاشة. اللي بيعمل الأيقونة نفسها في main.js.

   القاعدة اللي بنيت عليها: الأيقونة لازم تقول الحقيقة. محمد هيقراها بدل ما يفتح
   النافذة، فلو العامل ميت والأيقونة بتقول «شغال» يبقى الأيقونة أسوأ من مفيش. */
'use strict';

/* كلمة الحالة: من الحالة + النبضة، مش من آخر حاجة عرفناها */
function stateWord(status) {
  const st = String((status && status.state) || 'stopped');
  const hb = (status && status.heartbeat) || {};
  if (st === 'failed') return 'وقعت';
  if (st === 'restarting') return 'بتحاول تقوم';
  if (st === 'off') return 'مقفولة';
  if (st === 'stopped') return 'واقفة';
  if (st === 'running') {
    /* شغالة بس مفيش نبضة جديدة: العملية موجودة والكتابة وقفت — دي حالة لازم
       تتقال، مش تتجمل. */
    if (!hb || hb.fresh !== true) return 'شغالة بس مش بتبعت نبضة';
    if (hb.job) return 'شغالة على شغلانة';
    return 'شغالة ومستنية شغل';
  }
  return String(st);
}

/* العنوان هو التولتيب اللي محمد بيشوفه من غير ما يفتح البرنامج. «وقعت» لوحدها
   طريق مسدود: لازم يقول ليه، من آخر سطر في سجل العامل. */
function cut(txt, max) {
  const t = String(txt || '').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+$/, '') + '…' : t;
}
function title(status) {
  const st = status || {};
  const base = 'مرصد: ' + stateWord(st);
  /* السبب المختصر (reason) أولاً، وإلا آخر خطأ. القطع بعلامة «…» — ممنوع نقطع
     في نص كلمة، وممنوع نعيد كلمة الحالة جوه السبب. */
  const why = String(st.reason || st.lastError || '').trim();
  if (String(st.state || '') !== 'failed' || !why) return base;
  return base + ' — ' + cut(why, 60);
}

/* السطر التفصيلي: الشغلانة الحالية وعدد المستني */
function detail(status) {
  const st = status || {};
  const hb = st.heartbeat || {};
  const bits = [];
  if (hb.job) bits.push('شغلانة: ' + String(hb.job));
  if (String(st.state || '') === 'failed' && (st.reason || st.lastError)) bits.push('السبب: ' + cut(st.reason || st.lastError, 100));
  const pending = st.queue && typeof st.queue.pending === 'number' ? st.queue.pending : null;
  if (pending !== null) bits.push('مستني: ' + pending);
  if (st.pid) bits.push('PID ' + st.pid);
  return bits.join(' · ');
}

/* قائمة الأيقونة. actions كلها دوال بتيجي من main.js. */
function menuTemplate(status, actions) {
  const st = status || {};
  const a = actions || {};
  const running = st.state === 'running' || st.state === 'restarting';
  const items = [{ label: title(st), enabled: false }];
  const d = detail(st);
  if (d) items.push({ label: d, enabled: false });
  items.push({ type: 'separator' });
  if (running) items.push({ label: 'إيقاف مرصد', click: a.pause });
  else items.push({ label: 'تشغيل مرصد', click: a.resume });
  items.push({ label: 'افتح راكزا', click: a.open });
  items.push({ type: 'separator' });
  items.push({ label: 'اقفل مرصد (مايرجعش لوحده)', click: a.quitMarsad });
  items.push({ label: 'اقفل راكزا', click: a.quitApp });
  return items;
}

/* قرار الإغلاق: نخفي النافذة (والبرنامج بيفضل في التربيز) ولا نقفل خالص؟ */
function decideClose(opts) {
  const o = opts || {};
  if (o.quitting) return 'quit';
  if (o.background === false) return 'quit';
  return 'hide';
}

module.exports = {
  stateWord: stateWord,
  title: title,
  detail: detail,
  menuTemplate: menuTemplate,
  decideClose: decideClose
};

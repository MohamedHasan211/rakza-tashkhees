/* progress.js — تقدّم الشغلانة من الخطوات اللي خلصت فعلاً، مش من الساعة.

   محمد قال: «اريد رؤية شريط عن تقدم عمل مرصد لاتأكد انه يعمل، بشرط الا يكون هناك
   خداع او غش». يعني الرقم لازم يكون مبني على حاجة مكتوبة في سجل الشغلانة، ولو
   الإجمالي مش معروف مفيش رقم خالص.

   القاعدة:
   - كل نوع شغلانة ليه خطواته المعروفة (slots). الخطوة بتتحسب خلصت لو اسمها في
     job.done، أو لو الشغلانة خلصت خلاص (state done/awaiting_review) فالباقي كله خلص.
   - التفريغ فيه بديلين: كابشنز جاهزة، أو صوت + تفريغ. الاتنين بياخدوا مكان واحد
     في العد، عشان النسبة ماتبقاش مختلفة عشان الملف كان معاه ترجمة.
   - النسبة بتطلع بس لما الخطوات معروفة. نوع مش معروف = {known:false} ومفيش رقم.
   - مفيش وقت متوقع ومفيش «باقي كام دقيقة»: إحنا مانعرفش، ومش هنخمّن. */
'use strict';

/* الخطوات لكل نوع. اسم العنصر هو اللي بيتحسب، و'|' معناها «أي واحد من دول». */
const SLOTS = {
  /* فيديو من رابط: فيه تنزيل الأول */
  url: ['fetch', 'probe', 'captions|audio', 'transcribe|captions', 'scenes', 'motion', 'ocr', 'timeline', 'axes'],
  'local-video': ['probe', 'captions|audio', 'transcribe|captions', 'scenes', 'motion', 'ocr', 'timeline', 'axes'],
  channel: ['discover', 'queue'],
  catalogue: ['discover'],
  book: ['fetch', 'extract', 'timeline', 'gate']
};

const FINAL = { done: true, awaiting_review: true, unreadable: true };
/* حالات وقفت: الشغلانة مش مكملة. ممنوع تنفع ١٠٠٪ ولا شريط شغال — «وقفت عند خطوة كذا». */
const STOPPED = { failed: true, capped: true };

function slotDone(job, slot, finished) {
  if (finished) return true;
  const done = (job && job.done) || {};
  return String(slot).split('|').some(function (name) { return !!done[name]; });
}

/* progressOf(job) → { known, done, total, percent, label } */
function progressOf(job) {
  const j = job || {};
  const slots = SLOTS[j.kind] || null;
  const finished = !!FINAL[j.state];
  if (!slots || !slots.length) {
    return { known: false, done: null, total: null, percent: null, label: finished ? 'خلص' : 'مفيش خطوات معروفة للنوع ده' };
  }
  /* البسط = الخطوات اللي خلصت فعلاً (job.done)، مش رقم المرحلة اللي بيشتغل عليها:
     شغلانة في «تقطيع المشاهد» خلّصت خطوتين بتقول ٢، مش ٣. */
  const doneCount = slots.filter(function (s) { return slotDone(j, s, finished); }).length;
  const stopped = !!STOPPED[j.state];
  /* اللي وقف مايتقالش عليه ١٠٠٪ ولا نسبة مكتملة، حتى لو الخطوات المسجلة كتير. */
  const percent = stopped ? Math.min(99, Math.round((doneCount / slots.length) * 100)) : Math.round((doneCount / slots.length) * 100);
  return {
    known: true,
    done: doneCount,
    total: slots.length,
    percent: percent,
    stopped: stopped,
    label: (stopped ? 'وقفت عند خطوة ' : 'خطوات خلصت: ') + doneCount + ' من ' + slots.length
  };
}

/* الحالة الحالية بكلام: إيه اللي بيحصل دلوقتي، ومن إمتى.
   stageStartedAt بيتكتب مع كل خطوة (job.stageStartedAt)، فالعمر حقيقي مش مخمّن. */
function currentLine(job, nowMs) {
  const j = job || {};
  if (!j.id) return '';
  if (j.state === 'queued') return 'مستنية دورها';
  if (j.state === 'failed') return 'وقفت';
  if (FINAL[j.state]) return 'خلصت';
  const stage = j.stage ? String(j.stage) : '';
  const t0 = j.stageStartedAt ? new Date(j.stageStartedAt).getTime() : null;
  const ageS = (t0 && nowMs) ? Math.max(0, Math.round((nowMs - t0) / 1000)) : null;
  if (!stage) return 'شغالة';
  return 'شغالة على: ' + stage + (ageS === null ? '' : ' · من ' + ageS + ' ثانية');
}

module.exports = { progressOf, currentLine, SLOTS, FINAL, STOPPED };

/* راكزا — بوابات التقدّم: مفيش شاشة بتتقدم من غير مدخل حقيقي.
   البوابة هنا دالة نقيّة (بتاخد الحالة وترجّع قرار) عشان تتختبر من غير شاشة.
   قواعد:
   - شاشات التجهيز (فويس نوت، تصميم، إعدادات…) مفتوحة.
   - «الإجابات» بتفتح لما يكون فيه فورم متولّد.
   - «التحليل» بيفتح لما يكون فيه إجابة واحدة على الأقل.
   - «المتابعة» و«الاختبار» بيفتحوا لما يكون فيه حكم واحد **معاه دليل من إجابة**.
   أي حاجة أقل من كده: البوابة مقفولة وسببها مكتوب. */
'use strict';
window.RakzaGates = (function () {
  var FREE = { voice: 1, design: 1, settings: 1, library: 1, home: 1, definition: 1, script: 1, video: 1 };

  function withEvidence(analysis) {
    return ((analysis && analysis.verdicts) || []).filter(function (v) {
      return v && v.evidence && v.evidence.length && v.evidence.every(function (e) {
        return e && e.value !== undefined && e.value !== null && String(e.value).trim();
      });
    });
  }

  /* ctx = { rec, progress: {req, done}, analysis } */
  function step(view, ctx) {
    ctx = ctx || {};
    if (FREE[view]) return { ok: true };
    var rec = ctx.rec;
    if (!rec) return { ok: false, missing: 'عميل' };
    var pr = ctx.progress || { req: 0, done: 0 };
    if (view === 'answers') return pr.req ? { ok: true } : { ok: false, missing: 'فورم' };
    if (view === 'result') return pr.done > 0 ? { ok: true } : { ok: false, missing: 'إجابات' };
    if (!withEvidence(ctx.analysis).length) return { ok: false, missing: 'تحليل' };
    return { ok: true };
  }

  /* بوابة زر «خلصت — شوف التحليل» في شاشة الإجابات: نفس شرط التحليل */
  function resultButton(analysis) {
    var n = withEvidence(analysis).length;
    return n ? { ok: true, verdicts: n }
      : { ok: false, missing: 'إجابة تشغّل قاعدة', reason: 'مفيش قاعدة واحدة اشتغلت على إجابة متسجلة، فالتحليل مش هيعرض حكم.' };
  }

  return { step: step, resultButton: resultButton, withEvidence: withEvidence, FREE: FREE };
})();

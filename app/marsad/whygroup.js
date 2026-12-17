/* مرصد — تجميع أسباب الفشل داخل الدورة.
   السطر كان بيقول «فشل ٣» وبس، ومحمد كان لازم يفتح السجل ويعرف السبب بنفسه.
   التجميع بيسمّي الأسباب المعدودة في سطر واحد: «سيرفر: 2 · مهلة: 1».
   الأساس هو الكود المسجّل في المحاولة (code + status) لأن ده اللي اتعمل عشان
   يتقال؛ النص العربي احتياطي للمحاولات القديمة اللي اتكتبت قبل ما الأكواد توجد. */
'use strict';

const BY_CODE = {
  ROBOTS: 'robots',
  LOGINWALL: 'دخول/رفض',
  SCRIPTONLY: 'صفحة سكريبت',
  ETIMEDOUT: 'مهلة',
  EDEADLINE: 'مهلة',
  ETOOBIG: 'حجم كبير',
  ENOTFOUND: 'اسم مش بيتحل',
  EAI_AGAIN: 'اسم مش بيتحل',
  ECONNRESET: 'اتصال اتقطع',
  ECONNABORTED: 'اتصال اتقطع',
  EPIPE: 'اتصال اتقطع',
  ECONNREFUSED: 'الاتصال اترفض',
  ENOSPC: 'مساحة خلصت',
  EIO: 'قرص/كتابة',
  EACCES: 'صلاحية',
  EBADURL: 'رابط مش صالح'
};

/* سبب واحد → اسم مجموعة واحد. الكود الأول، والنص لو الكود مش معروف. */
function groupOf(f) {
  const code = String((f && f.code) || '').trim();
  const status = Number((f && f.status) || 0);
  if (code === 'HTTP' && status) {
    if (status === 401 || status === 403) return 'دخول/رفض';
    if (status === 404 || status === 410) return 'مش موجود';
    if (status === 429) return 'طلبات كتير';
    if (status >= 500) return 'سيرفر';
    return 'HTTP ' + status;
  }
  if (BY_CODE[code]) return BY_CODE[code];
  const w = String((f && f.why) || '');
  if (/اتأخر|المهلة|وقت أطول/.test(w)) return 'مهلة';
  if (/مش لاقي عنوان|ENOTFOUND|EAI_AGAIN/.test(w)) return 'اسم مش بيتحل';
  if (/الاتصال اترفض|ECONNREFUSED/.test(w)) return 'الاتصال اترفض';
  if (/اتقطع|ECONNRESET/.test(w)) return 'اتصال اتقطع';
  if (/أكبر من|حجم/.test(w)) return 'حجم كبير';
  if (/مساحة/.test(w)) return 'مساحة خلصت';
  if (/robots/.test(w)) return 'robots';
  if (/رجّع 5\d\d/.test(w)) return 'سيرفر';
  if (/رجّع (404|410)/.test(w)) return 'مش موجود';
  if (/رجّع (401|403)/.test(w)) return 'دخول/رفض';
  return code ? 'خطأ ' + code : 'سبب تاني';
}

/* [{why, code, status}] → {سيرفر: 2, مهلة: 1} */
function groupWhy(list) {
  const out = {};
  (list || []).forEach(function (f) {
    const k = groupOf(f);
    out[k] = (out[k] || 0) + 1;
  });
  return out;
}

/* {سيرفر: 2, مهلة: 1} → «سيرفر: 2 · مهلة: 1» — الأكتر الأول */
function whyLine(group) {
  const keys = Object.keys(group || {});
  if (!keys.length) return '';
  return keys.sort(function (a, b) {
    if (group[b] !== group[a]) return group[b] - group[a];
    return a < b ? -1 : a > b ? 1 : 0;
  }).map(function (k) { return k + ': ' + group[k]; }).join(' · ');
}

module.exports = { groupWhy: groupWhy, whyLine: whyLine, groupOf: groupOf };

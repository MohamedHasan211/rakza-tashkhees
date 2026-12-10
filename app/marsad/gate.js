/* مرصد — بوابة القبول. الموديل يقدر يرفض بس، ومش يقدر يقبل لوحده.
   الطبقات: (١) كود حتمي: أرقام وكيانات وتشابه نصي. (٢) قواعد الاستقلال. (٣) حكم الموديل (اختياري، رفض فقط). */
'use strict';

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

const WORD_NUM = { 'صفر': 0, 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاتة': 3, 'ثلاثة': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'تمانية': 8, 'ثمانية': 8, 'تسعة': 9, 'عشرة': 10, 'عشرين': 20, 'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40, 'أربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80, 'تسعين': 90, 'مية': 100, 'مائة': 100 };

function normalise(text) {
  let s = String(text || '');
  s = s.replace(/[٠-٩]/g, function (d) { return AR_DIGITS[d]; });
  s = s.replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه');
  s = s.replace(/[ًٌٍَُِّْـ]/g, '');           // تشكيل وتطويل
  s = s.replace(/\u066a/g, '%');              // علامة النسبة العربية
  s = s.replace(/[^\p{L}\p{N}\s%]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

function tokens(text) { return normalise(text).split(' ').filter(Boolean); }

/* الأرقام: ٣٠٪ و30% و«تلاتين في المية» و«أسبوع» و«٧ أيام» كلها بتتحول لرقم + وحدة. */
function numbers(text) {
  const s = normalise(text);
  const out = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(%|في الميه|في المية|بالميه|يوم|ايام|أيام|اسبوع|أسابيع|شهر|شهور|سنه|سنة|جنيه|دولار|ساعه|ساعة|ساعات|دقيقه|دقيقة|دقايق|دقائق)?/g;
  let m;
  while ((m = re.exec(s))) {
    let val = parseFloat(m[1].replace(',', '.'));
    const unit = (m[2] || '').replace(/\s+/g, ' ');
    if (unit.indexOf('في المي') >= 0 || unit === 'بالميه' || unit === '%') out.push({ kind: 'pct', value: val });
    else if (unit === 'اسبوع' || unit === 'أسابيع') out.push({ kind: 'days', value: val * 7 });
    else if (unit === 'يوم' || unit === 'ايام' || unit === 'أيام') out.push({ kind: 'days', value: val });
    else if (unit === 'شهر' || unit === 'شهور') out.push({ kind: 'months', value: val });
    else if (unit === 'دقيقه' || unit === 'دقيقة' || unit === 'دقايق' || unit === 'دقائق') out.push({ kind: 'minutes', value: val });
    else if (unit === 'ساعه' || unit === 'ساعة' || unit === 'ساعات') out.push({ kind: 'minutes', value: val * 60 });
    else out.push({ kind: 'num', value: val });
  }
  if (/(^|\s)اسبوع(\s|$)/.test(s)) out.push({ kind: 'days', value: 7 });
  if (/(^|\s)شهر(\s|$)/.test(s)) out.push({ kind: 'months', value: 1 });
  if (/(^|\s)ساعه(\s|$)/.test(s) || /(^|\s)ساعة(\s|$)/.test(s)) out.push({ kind: 'minutes', value: 60 });
  Object.keys(WORD_NUM).forEach(function (w) {
    if ((' ' + s + ' ').indexOf(' ' + normalise(w) + ' ') >= 0) {
      const isPct = s.indexOf(normalise(w) + ' في المي') >= 0;
      out.push({ kind: isPct ? 'pct' : 'num', value: WORD_NUM[w] });
    }
  });
  return out;
}

function sameNumbers(a, b) {
  const na = numbers(a).map(function (x) { return x.kind + ':' + x.value; }).sort();
  const nb = numbers(b).map(function (x) { return x.kind + ':' + x.value; }).sort();
  if (!na.length && !nb.length) return true;              // مفيش أرقام في الاتنين
  if (na.join('|') === nb.join('|')) return true;
  return false;                                            // أي رقم مختلف = مش نفس البند
}

function jaccard(a, b) {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach(function (t) { if (B.has(t)) inter++; });
  return inter / (A.size + B.size - inter);
}

function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return String(url || ''); }
}

function containsQuote(a, b) {
  const na = normalise(a), nb = normalise(b);
  const short = na.length < nb.length ? na : nb;
  const long = na.length < nb.length ? nb : na;
  if (short.length < 120) return false;
  return long.indexOf(short.slice(0, Math.min(300, short.length))) >= 0;
}

/* الاستقلال: بيرجع {independent:boolean, why:string} */
function independence(sa, sb) {
  if (!sa || !sb) return { independent: false, why: 'مصدر ناقص' };
  if (domainOf(sa.url) === domainOf(sb.url)) return { independent: false, why: 'نفس النطاق ' + domainOf(sa.url) };
  if (sa.author && sb.author && normalise(sa.author) === normalise(sb.author)) return { independent: false, why: 'نفس المؤلف' };
  if (sa.publisher && sb.publisher && normalise(sa.publisher) === normalise(sb.publisher)) return { independent: false, why: 'نفس الناشر' };
  const j = jaccard(sa.text, sb.text);
  if (j >= 0.85) return { independent: false, why: 'نص شبه متطابق (تشابه ' + j.toFixed(2) + ') = نسخة منسوخة' };
  if (containsQuote(sa.text, sb.text)) return { independent: false, why: 'واحد بيقتبس من التاني' };
  return { independent: true, why: 'نطاق مختلف ومفيش تشابه عالي (تشابه ' + j.toFixed(2) + ')' };
}

/* نفس البند: أرقام متطابقة + تشابه معنى. الموديل لو قال «مش نفس المعنى» بيرفض. */
function sameClaim(a, b, modelVerdict) {
  const reasons = [];
  if (!sameNumbers(a.text, b.text)) {
    reasons.push('أرقام مختلفة: ' + JSON.stringify(numbers(a.text)) + ' مقابل ' + JSON.stringify(numbers(b.text)));
    return { same: false, reasons: reasons, block: 'numbers' };
  }
  const j = jaccard(a.text, b.text);
  reasons.push('تشابه نصي ' + j.toFixed(2));
  if (modelVerdict === false) { reasons.push('الموديل قال مش نفس المعنى'); return { same: false, reasons: reasons, block: 'model' }; }
  if (modelVerdict === true) { reasons.push('الموديل قال نفس المعنى'); return { same: true, reasons: reasons, block: null }; }
  if (j >= 0.5) { reasons.push('تشابه كافي بدون موديل'); return { same: true, reasons: reasons, block: null }; }
  reasons.push('مش متأكد، فبيترفض');
  return { same: false, reasons: reasons, block: 'unsure' };
}

/* البوابة: البند بيدخل لو مصدره موجود + مش متعارض + مصدرين مستقلين.
   existing: بنود المكتبة، pool: بركة الانتظار، conflictFn: (cand) => true لو بيتعارض مع قاعدة موقّعة */
function gate(candidate, allSources, opts) {
  const o = opts || {};
  const reasons = [];
  if (!candidate.url || !candidate.text) {
    return { state: 'rejected', reasons: ['مفيش مصدر أو نص'], independence: [] };
  }
  if (o.conflictsWithSigned) {
    return { state: 'escalate', reasons: ['بيتعارض مع قاعدة موقّعة'], independence: [] };
  }
  const others = allSources.filter(function (s) { return s.id !== candidate.id; });
  const blocked = o.blockedUrls || [];
  const corroborators = [];
  const checks = [];
  others.forEach(function (s) {
    if (blocked.indexOf(s.url) >= 0) {
      checks.push({ with: s.url, independent: false, why: 'نفس المصدر الأصلي (نسخة منسوخة) — مش مصدر مستقل', sameClaim: false, claimReasons: [] });
      return;
    }
    const ind = independence(candidate, s);
    const claim = sameClaim(candidate, s, o.modelVerdict ? o.modelVerdict(candidate, s) : undefined);
    checks.push({ with: s.url, independent: ind.independent, why: ind.why, sameClaim: claim.same, claimReasons: claim.reasons });
    if (ind.independent && claim.same) corroborators.push(s);
  });
  if (corroborators.length >= 1) {
    reasons.push('مصدرين مستقلين على الأقل');
    return { state: 'accepted', reasons: reasons, independence: checks, corroborators: corroborators.map(function (s) { return s.url; }) };
  }
  const hasNonIndependentMatch = checks.some(function (c) { return !c.independent && c.sameClaim; });
  if (hasNonIndependentMatch) {
    reasons.push('فيه مصدر تاني بيقول نفس الكلام بس مش مستقل (نسخة منسوخة أو نفس الناشر) = مصدر واحد');
    return { state: 'rejected', reasons: reasons, independence: checks };
  }
  reasons.push('مصدر واحد بس، مفيش تأكيد مستقل — بيروح بركة الانتظار');
  return { state: 'pooled', reasons: reasons, independence: checks };
}

module.exports = { normalise, tokens, numbers, sameNumbers, jaccard, independence, sameClaim, gate, domainOf };

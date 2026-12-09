/* راكزا — الحاصد (harvester) — المحرّك النقي.
   بياخد مرشّح قاعدة (جملة من مصدر) ويقرر: تعدّي البوابات وتتحوّل قاعدة، ولا تروح لقائمة المراجعة، ولا تترمي.
   القواعد دي مش بتلمس أي عميل قبل ما محمد يعتمدها بإيده.
   مفيش أي موديل ذكاء اصطناعي هنا: بوابات نصية وحسابية بس. */
window.RakzaHarvest = (function () {
  var VERSION = '1.0.0';

  /* أرقام بوحداتنا: نسب مئوية، أرقام عربية أو إنجليزية، ألف/مليون/مليار، جنيه */
  var NUM_RE = /[٠-٩0-9]/;
  var UNIT_RE = /(٪|%|فى المية|في المية|ألف|الف|مليون|مليار|جنيه|ج\.م|نقطة|ضعف|أضعاف|ضعفين|percent|percentage|times|fold|x\b)/i;

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')   /* تشكيل وتطويل */
      .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasNumber(text) {
    return NUM_RE.test(String(text || ''));
  }
  function hasUnit(text) {
    return UNIT_RE.test(String(text || ''));
  }

  /* البوابة ١: لازم في اقتباس حرفي من المصدر، والاقتباس لازم يكون موجود في النص اللي جاي منه */
  function quoteIsVerbatim(candidate) {
    var q = norm(candidate && candidate.quote);
    var src = norm(candidate && candidate.sourceText);
    if (q.length < 25) return false;
    if (!src) return false;
    return src.indexOf(q) !== -1;
  }

  /* البوابة ٢: الاقتباس نفسه لازم فيه رقم بوحدتنا (مش أي رقم) */
  function quoteHasNumber(candidate) {
    var q = String((candidate && candidate.quote) || '');
    if (!hasNumber(q)) return false;
    /* الرقم لازم يبقى ملزوق بوحدة، أو يكون رقم في المية */
    if (hasUnit(q)) return true;
    /* رقم مجرّد من غير وحدة: نقبله بس لو جنبه كلمة قياس (نسبة، معدل، عدد) */
    return /(نسبه|نسبة|معدل|عدد|مرات|ضعف|يوم|شهر|سنه|ساعة|ساعات|دقيقة|rate|ratio|number of|days|weeks|months|minutes)/i.test(q);
  }

  /* البوابة ٣: مصدر موثّق: عنوان + ناشر + سنة + رابط */
  function sourceOk(candidate) {
    var s = (candidate && candidate.source) || {};
    if (!s.title || String(s.title).trim().length < 4) return false;
    if (!s.publisher || String(s.publisher).trim().length < 2) return false;
    if (!/^(19|20)\d{2}$/.test(String(s.year || ''))) return false;
    if (!/^https?:\/\//.test(String(s.url || ''))) return false;
    return true;
  }

  /* الفحص الكامل: بيرجّع قرار + السبب بكلام عادي */
  function gate(candidate) {
    var c = candidate || {};
    if (!sourceOk(c)) {
      return { pass: false, queue: false, reason: 'المصدر ناقص: لازم عنوان وناشر وسنة ورابط.' };
    }
    if (!quoteIsVerbatim(c)) {
      return { pass: false, queue: false, reason: 'مفيش اقتباس حرفي مطابق للنص اللي جه من المصدر.' };
    }
    if (!quoteHasNumber(c)) {
      return { pass: false, queue: true, reason: 'الاقتباس مفيهوش رقم بوحدتنا، فروح للمراجعة.' };
    }
    if (!c.signal || String(c.signal).trim().length < 8) {
      return { pass: false, queue: true, reason: 'الإشارة مكتوبة قصيرة أو ناقصة، فروح للمراجعة.' };
    }
    if (!c.dim || ['offer', 'team', 'process', 'problem', 'money', 'buyer'].indexOf(c.dim) === -1) {
      return { pass: false, queue: true, reason: 'المحور مش من محاور التشخيص الستة، فروح للمراجعة.' };
    }
    return { pass: true, queue: false, reason: 'عدّت البوابات.' };
  }

  /* السقف اليومي: عدّاد لكل يوم، بيتقفل لوحده لما اليوم يخلص */
  function dayKey(iso) {
    return String(iso || new Date().toISOString()).slice(0, 10);
  }
  function usedToday(store, iso) {
    var k = dayKey(iso);
    var d = (store && store.counters && store.counters[k]) || 0;
    return d;
  }
  function canAcceptMore(store, ceiling, iso) {
    return usedToday(store, iso) < (ceiling || 20);
  }

  /* بصمة القاعدة: المصدر + الاقتباس، عشان نفس القاعدة متتحسبش مرتين */
  function fingerprint(candidate) {
    var c = candidate || {};
    var s = c.source || {};
    return norm((s.url || '') + '|' + (c.quote || '')).slice(0, 300);
  }
  function isDuplicate(store, candidate) {
    var fp = fingerprint(candidate);
    var list = (store && store.seen) || [];
    for (var i = 0; i < list.length; i++) if (list[i] === fp) return true;
    return false;
  }

  /* قبول مرشّح في المخزن: بيرجّع المخزن الجديد (من غير أي تعديل على القواعد الشغالة) */
  function accept(store, candidate, opts) {
    opts = opts || {};
    var s = store || { version: VERSION, counters: {}, seen: [], queue: [], rules: [] };
    var now = opts.now || new Date().toISOString();
    var g = gate(candidate);
    var fp = fingerprint(candidate);
    if (isDuplicate(s, candidate)) {
      return { store: s, action: 'skip', reason: 'القاعدة دي اتشافت قبل كده.' };
    }
    if (g.pass && !canAcceptMore(s, opts.ceiling, now)) {
      return { store: s, action: 'hold', reason: 'السقف اليومي اتقفل (' + usedToday(s, now) + ' من ' + (opts.ceiling || 20) + ').' };
    }
    var seen = (s.seen || []).concat([fp]);
    var counters = Object.assign({}, s.counters || {});
    var k = dayKey(now);
    var rules = (s.rules || []).slice();
    var queue = (s.queue || []).slice();
    var entry = {
      id: 'h-' + fp.length + '-' + (s.seen || []).length,
      at: now,
      dim: candidate.dim || '',
      signal: candidate.signal || '',
      why: candidate.why || '',
      quote: candidate.quote || '',
      source: candidate.source || {},
      gate: g.reason
    };
    if (g.pass && opts.reviewEverything) {
      queue.push(Object.assign({}, entry, { needsReview: true }));
      return { store: Object.assign({}, s, { seen: seen, queue: queue }), action: 'queue', reason: 'المراجعة الكاملة مفعّلة، فالقاعدة استنت في القائمة.' };
    }
    if (g.pass) {
      rules.push(entry);
      counters[k] = (counters[k] || 0) + 1;
      return { store: Object.assign({}, s, { seen: seen, counters: counters, rules: rules }), action: 'accept', reason: g.reason };
    }
    if (g.queue) {
      queue.push(Object.assign({}, entry, { needsReview: true }));
      return { store: Object.assign({}, s, { seen: seen, queue: queue }), action: 'queue', reason: g.reason };
    }
    return { store: Object.assign({}, s, { seen: seen }), action: 'reject', reason: g.reason };
  }

  return {
    VERSION: VERSION,
    gate: gate,
    accept: accept,
    quoteIsVerbatim: quoteIsVerbatim,
    quoteHasNumber: quoteHasNumber,
    sourceOk: sourceOk,
    usedToday: usedToday,
    dayKey: dayKey,
    fingerprint: fingerprint
  };
})();

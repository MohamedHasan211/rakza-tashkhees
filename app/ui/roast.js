/* راكزا — الروست: نقد النتيجة النهائية.
   القواعد هي اللي بتطلّع البنود. الموديل (لو شغال) بيصيغ جملة الإصلاح بس، ومابيدخلش في أي حكم ولا رقم.
   القاعدة الحاكمة: البند اللي مش قادرين نحدد مكانه بالظبط (أي تحليل، أنهي إجابة، أنهي قاعدة) ميتكتبش.
   «عيب عام» ميتكتبش. */
window.RakzaRoast = (function () {
  'use strict';

  function dimName(id) {
    var m = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
    return m[id] || id;
  }

  function labelOf(value) {
    if (value === undefined || value === null || value === '') return null;
    return String(value);
  }

  /* بند لازم يكون كامل: مكان + عيب + ثغرة + إصلاح. ناقص واحد؟ ميتكتبش. */
  function pushItem(out, it) {
    if (!it.where || !it.defect || !it.gap || !it.fix) return;
    if (!it.analysis) return;
    out.push(it);
  }

  /* خريطة السؤال → المحور، من المكتبة نفسها. بتتستخدم عشان البند يقتبس إجابة العميل. */
  var QDIM = null;
  function qDim() {
    if (QDIM) return QDIM;
    QDIM = {};
    var RULES = (window.RakzaRules && window.RakzaRules.RULES) || [];
    RULES.forEach(function (r) {
      (r.when || []).forEach(function (c) { if (c && c.q && !QDIM[c.q]) QDIM[c.q] = r.dim; });
    });
    return QDIM;
  }

  /* A = تحليلات التلاتة (من analysesOf)، R = تحليل ٣، synth = الطبقة التركيبية */
  function items(opts) {
    opts = opts || {};
    var A = opts.analyses || null;
    var R = opts.analysis || null;
    var synth = opts.synthesis || null;
    var out = [];

    /* ١) تعارض جوّه إجابات الفورم: القاعدة نفسها بتقول إيه الإجابتين المتعارضتين */
    ((R && R.conflicts) || []).forEach(function (c) {
      var ev = (c.evidence || [])[0];
      var val = ev ? labelOf(ev.value) : null;
      if (!val) return;
      pushItem(out, {
        kind: 'تعارض في الإجابات',
        analysis: 3,
        where: 'إجابة في الفورم: «' + val + '»' + (ev && ev.q ? ' (سؤال ' + ev.q + ')' : ''),
        qid: ev ? ev.q : null,
        defect: c.text,
        gap: 'إجابتين في نفس المحور مش متسقين، والحكم مبني عليهم.',
        fix: 'اسأله سؤال واحد يحدد الصح في النقطة دي، وسجّل الإجابة الجديدة في المتابعة عشان تحل محل القديمة.',
        source: 'قاعدة التناقض ' + c.id
      });
    });

    /* ٢) انحراف بين تحليل ١ وتحليل ٢: المكان = إجابة المتابعة اللي غيّرت الحكم */
    var diffs = opts.diffs || [];
    diffs.forEach(function (d) {
      if (d.kind !== 'changed' && d.kind !== 'new' && d.kind !== 'gone') return;
      if (!d.why) return;   /* مفيش سبب محدد؟ ميتكتبش */
      pushItem(out, {
        kind: 'حكم اتغيّر بعد المتابعة',
        analysis: 2,
        where: '«' + dimName(d.dim) + '» — ' + d.why,
        dim: d.dim,
        defect: (d.kind === 'changed' ? ('الحكم اتغيّر من «' + d.from + '» لـ «' + d.to + '»') : (d.kind === 'new' ? ('ظهر حكم جديد: «' + d.to + '»') : ('اتشال حكم: «' + d.from + '»'))),
        gap: 'كلام العميل في المتابعة بيقول حاجة غير الفورم، والتحليل اتبنى على الأحدث.',
        fix: 'ثبّت الإجابة الأحدث في الفورم قبل ما التقرير يتبعت، عشان الرقم اللي هيشوفه يبقى هو اللي في التحليل.',
        source: 'فحص الاتساق بين تحليل ١ وتحليل ٢'
      });
    });

    /* ٣) دليل رفيع: محور اتكلمت فيه منهجية واحدة بس وثقة الحكم واطية.
       لازم يقتبس إجابة العميل اللي شغّلت القاعدة — قاعدة من غير إجابة مسجلة مالهاش بند. */
    var firedById = {};
    ((R && R.fired) || []).forEach(function (f) { if (f && f.id) firedById[f.id] = f; });
    ((synth && synth.dims) || []).forEach(function (d) {
      if (!d.singleMethod) return;
      if (d.confidence > 1) return;
      var m = (d.methods || []).filter(function (x) { return x.method !== 'غير محددة'; })[0];
      if (!m) return;
      var hit = null;
      for (var i = 0; i < m.rules.length; i++) { if (firedById[m.rules[i]]) { hit = firedById[m.rules[i]]; break; } }
      var ev = hit ? ((hit.evidence || []).filter(function (e) {
        return e && e.value !== undefined && e.value !== null && String(e.value).trim();
      })[0]) : null;
      if (!ev) return;
      pushItem(out, {
        kind: 'دليل رفيع',
        analysis: 3,
        where: 'إنت قلت «' + ev.value + '» (سؤال ' + ev.q + ') — قاعدة ' + hit.id + ' (منهجية ' + m.method + ')',
        dim: d.dim,
        qid: ev.q,
        from: { q: ev.q, value: String(ev.value) },
        defect: 'الحكم في المحور ده جاي من منهجية واحدة، ومفيش منهجية تانية أكدته.',
        gap: 'الثقة في الحكم ' + d.confidence + ' من ٣، فمينفعش يتبني عليه قرار لوحده.',
        fix: 'اسأل سؤال متابعة تاني في نفس المحور، أو خلي الجلسة الأولى فيه تقيس قبل وبعد قبل أي حكم.',
        source: 'قاعدة ' + hit.id
      });
    });

    /* ٤) محور من غير دليل: البند بيقتبس إجابة العميل في المحور.
       محور من غير إجابة مسجلة مالهوش بند — مفيش كلام عميل يتقال عليه. */
    var noEvidence = (R && R.gaps && R.gaps.dimsWithoutEvidence) || [];
    var dimsByName = {};
    ((R && R.dims) || []).forEach(function (d) { dimsByName[d.name] = d; });
    var map = qDim();
    var answers = opts.answers || {};
    noEvidence.forEach(function (name) {
      var d = dimsByName[name];
      if (!d) return;
      var quoted = null;
      Object.keys(answers).sort().forEach(function (qid) {
        if (quoted) return;
        if (map[qid] !== d.id) return;
        var v = answers[qid];
        if (v === undefined || v === null || (Array.isArray(v) && !v.length)) return;
        if (String(v).trim() === '') return;
        quoted = { q: qid, value: String(v) };
      });
      if (!quoted) return;
      pushItem(out, {
        kind: 'محور من غير دليل',
        analysis: 3,
        where: 'إنت قلت «' + quoted.value + '» (سؤال ' + quoted.q + ') في محور «' + name + '»، ومفيش قاعدة اتبنت على الإجابة دي',
        dim: d.id,
        qid: quoted.q,
        from: quoted,
        defect: 'المحور ده في الفورم لكن إجاباته مامسّتش أي قاعدة في المكتبة.',
        gap: 'مفيش حكم عليه، وأي خطة بتديله جلسة هتبقى بلا دليل.',
        fix: 'اسأل سؤال مباشر في المحور ده (واقعة محددة، مش رأي)، وبعدها التحليل يطلع حكم أو يقول مفيش.',
        source: 'فراغ في المكتبة'
      });
    });

    return out;
  }

  /* صياغة اختيارية بالموديل: بس لو شغال، وبس لجملة الإصلاح. مابيلمسش العيب ولا المكان ولا المصدر. */
  async function phraseFixes(list) {
    if (!list || !list.length) return list;
    if (!window.api || !api.llm || !api.llm.say) return list;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      try {
        var r = await api.llm.say({ text: it.fix, kind: 'roast-fix' });
        if (r && r.ok && r.text && String(r.text).trim().length > 10) {
          var copy = Object.assign({}, it);
          copy.fix = String(r.text).trim();
          copy.phrased = true;
          out.push(copy);
          continue;
        }
      } catch (e) {}
      out.push(it);
    }
    return out;
  }

  return { items: items, phraseFixes: phraseFixes };
})();

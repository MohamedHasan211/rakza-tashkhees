/* citations.js — كل رقم وحكم في التقرير يقول مصدره، أو يقول إنه من غير مصدر.
   القاعدة: مفيش إسناد بالتقريب. الحكم بياخد مصادره من إشارات نفس محوره بس
   (نفس السؤال اللي ولّد الإشارة)، ولو مفيش مطابقة بيفضل «من غير مصدر» —
   مايتنسبش لمصدر قريب عشان الشكل يبقى كامل.
   المصدر نفسه ليه id ثابت (jobId#scene) بيرجع لسجل مرصد: الرابط والموضع والنص. */
window.RakzaCitations = (function () {
  'use strict';

  var VERSION = '1.0.0';

  /* سؤال ← محور: من بنك الأسئلة، مش تخمين من الكود */
  function bankDim(qid) {
    var E = (typeof window !== 'undefined' && window.RakzaEngine) ? window.RakzaEngine : null;
    if (E && E.BANK) {
      for (var i = 0; i < E.BANK.length; i++) if (E.BANK[i].id === qid && E.BANK[i].dim) return E.BANK[i].dim;
    }
    /* بنك الأسئلة مش دايمًا شايل المحور: القواعد نفسها شايلة q → dim، وبنقراها من هناك */
    var R = (typeof window !== 'undefined' && window.RakzaRules) ? window.RakzaRules : null;
    if (R) {
      var list = R.RULES || R.rules || null;
      if (Array.isArray(list)) {
        for (var j = 0; j < list.length; j++) if (list[j].q === qid && list[j].dim) return list[j].dim;
      }
    }
    return '';
  }

  /* فهرس المصادر: id ← السجل الكامل. بيتبني من إشارات التحليل (اللي claim.js ربطها) */
  function index(analysis) {
    var byId = {};
    ((analysis && analysis.flags) || []).forEach(function (f) {
      (f.sources || []).forEach(function (s) {
        if (!s || !s.id) return;
        if (s.rejected === true) return;          /* المرفوض عمره ما بيدخل */
        if (s.state === 'rejected') return;
        if (byId[s.id]) return;
        var src = s.source || {};
        byId[s.id] = {
          id: s.id,
          ref: s.ref || '',
          url: src.url || '',
          locator: src.locator || null,
          type: src.type || 'unknown',
          text: String(s.text || '').slice(0, 400),
          score: s.score === undefined ? null : s.score
        };
      });
    });
    return byId;
  }

  /* إشارات كل محور، عشان الحكم ياخد مصادره من محوره هو بس */
  function flagsByDim(analysis) {
    var out = {};
    ((analysis && analysis.flags) || []).forEach(function (f) {
      var dim = bankDim(f.from && f.from.q);
      if (!dim) return;
      (out[dim] = out[dim] || []).push(f);
    });
    return out;
  }

  /* بيرجّع نسخة من الأحكام، كل حكم ومعاه citation ids + unsourced صريح */
  function attach(verdicts, analysis) {
    var byId = index(analysis);
    var byDim = flagsByDim(analysis);
    return (verdicts || []).map(function (v) {
      var flags = byDim[v.dim] || [];
      var ids = [];
      flags.forEach(function (f) {
        (f.sources || []).forEach(function (s) {
          if (s && s.id && byId[s.id] && ids.indexOf(s.id) < 0) ids.push(s.id);
        });
      });
      var out = {};
      Object.keys(v).forEach(function (k) { out[k] = v[k]; });
      out.citations = ids;
      out.unsourced = ids.length === 0;
      out.citationNote = ids.length
        ? (ids.length === 1 ? 'مصدر واحد من مرصد' : ids.length + ' مصادر من مرصد')
        : 'من غير مصدر في مرصد';
      return out;
    });
  }

  /* سطر المصادر للحكم، وبيتعرض في التقرير الداخلي */
  function lineFor(verdict, byId) {
    var ids = (verdict && verdict.citations) || [];
    if (!ids.length) return 'من غير مصدر في مرصد — الحكم ده مبني على إجاباته، ومفيش مادة اتربطت بيه';
    return ids.map(function (id) {
      var c = byId[id] || {};
      return '[' + id + '] ' + (c.ref || 'من غير موضع') + (c.url ? ' · ' + c.url : '');
    }).join(' · ');
  }

  /* فهرس التقرير: كل مصدر اتستخدم، بموضعه ونصه، عشان يتفتح ويتشاف */
  function appendix(verdicts, analysis) {
    var byId = index(analysis);
    var used = [];
    (verdicts || []).forEach(function (v) {
      ((v && v.citations) || []).forEach(function (id) { if (used.indexOf(id) < 0) used.push(id); });
    });
    return used.map(function (id) {
      var c = byId[id] || { id: id };
      return { id: id, ref: c.ref || '', url: c.url || '', locator: c.locator || null, text: c.text || '', type: c.type || 'unknown' };
    });
  }

  return { VERSION: VERSION, index: index, attach: attach, lineFor: lineFor, appendix: appendix, bankDim: bankDim };
})();

/* مرصد — يقترح على نفسه من دليل حقيقي في الفيديو.
   مش نموذج يكتب فيه محمد نص قديم ونص جديد: مرصد هو اللي بيقيس، فيلاقي حاجة، فيعرف الملف
   اللي بيطلع الرقم ده، ويكتب اقتراح فيه: الملف · اللي هيتغيّر · ليه · والدليل من الفيديو.
   الاقتراح مابيلمسش أي ملف — محمد بيشوف الدليل ويضغط «نفّذ» أو يسيبها. */
'use strict';
const path = require('path');

/* الأرقام في نص الاقتراح عربي-هندي زي باقي الواجهة */
function arNum(t) { return String(t).replace(/-/g, '−').replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }).replace(/%/g, '٪'); }

const RULES = {};

/* القاعدة ١: مشهد طويل خد نفس عدد عيّنات اللون بتاع المشهد القصير */
RULES.sparseColourSamples = function (ctx) {
  const scenes = (ctx.axes && ctx.axes.scenes) || [];
  const long = scenes.filter(function (s) {
    const c = s.axes && s.axes.colour;
    return s.dur >= 30 && c && c.measured && (c.samples || 0) < 5;
  });
  if (!long.length) return null;
  const worst = long.slice().sort(function (a, b) { return b.dur - a.dur; })[0];
  const short = scenes.filter(function (s) { return s.dur <= 2 && s.axes && s.axes.colour && s.axes.colour.measured; })[0];
  return {
    rule: 'sparseColourSamples',
    file: 'marsad/analyze.js',
    find: "      const ats = [s.start + Math.min(0.3, dur * 0.1), mid, Math.max(s.start, s.end - Math.min(0.3, dur * 0.1))];",
    replace: "      const ats = [0.1, 0.3, 0.5, 0.7, 0.9].map(function (p) { return s.start + dur * p; });",
    why: 'المشهد ' + arNum(worst.id) + ' طوله ' + arNum(worst.dur) + ' ثانية واتاخد منه ' + arNum((worst.axes.colour.samples) || 0) + ' عيّنات لون بس'
      + (short ? '، ومشهد طوله ' + arNum(short.dur) + ' ثانية خد نفس العدد' : '')
      + '. العيّنات الخمسة الموزّعة على المشهد الطويل بتدّي رقم أمثل للتشبّع واللون.',
    evidence: {
      jobId: ctx.jobId || null,
      source: (ctx.axes && ctx.axes.source) || '',
      scenes: long.map(function (s) { return { id: s.id, dur: s.dur, samples: (s.axes.colour.samples || 0), saturationPct: s.axes.colour.saturationPct }; })
    }
  };
};

/* بيشتغل على تحليل واحد؛ بيرجّع الاقتراح اللي اتكتب (أو null) + اللي اتخطى وليه */
function proposeFromAnalysis(ctx) {
  const made = [];
  const skipped = [];
  Object.keys(RULES).forEach(function (name) {
    let p = null;
    try { p = RULES[name](ctx); } catch (e) { skipped.push({ rule: name, why: String(e && e.message || e) }); return; }
    if (!p) { skipped.push({ rule: name, why: 'مفيش دليل في الفيديو ده' }); return; }
    try {
      const proposal = ctx.pipeline.propose({
        file: p.file, find: p.find, replace: p.replace,
        why: p.why, by: 'مرصد (من قياس الفيديو)',
        evidence: p.evidence
      });
      made.push(proposal);
    } catch (e) {
      skipped.push({ rule: name, why: String(e && e.message || e) });
    }
  });
  return { created: made, skipped: skipped };
}

module.exports = { proposeFromAnalysis: proposeFromAnalysis, RULES: RULES };

/* مرصد — طبقة ٢: الشواذ داخل الفيديو نفسه.
   كل بند هنا حقيقة عن الفيديو بالنسبة لوسطه هو: «حركة المشهد ٣.٢× وسيط الفيديو»،
   «مفيش كلام ولا نص على الشاشة»، «التايم لاين ناقص ٠.٤ ثانية».
   مفيش حكم فني: مفيش «مشكلة» ولا «ميزة» هنا — الكلمتين دول مستنيين تعريف محمد والمرجع المهني.
   وأي حكم القواعد مش قادرة تقوله بيتكتب «مش مقاس» مع السبب. */
'use strict';

const SCHEMA = 'rakza-outliers/1';

function median(a) {
  const v = a.filter(function (x) { return typeof x === 'number' && isFinite(x); }).slice().sort(function (x, y) { return x - y; });
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
function round(x, d) { return x === null || x === undefined ? null : Math.round(x * Math.pow(10, d || 2)) / Math.pow(10, d || 2); }
/* الأرقام في النص عربي-هندي زي باقي الواجهة: «٤× وسيط الفيديو» مش «4×» */
function arNum(t) { return String(t).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }).replace(/%/g, '٪'); }
function fmt(n) { return n === null || n === undefined ? '—' : arNum(String(round(n, 2))); }

/* نصوص المشهد: من التايم لاين (تفريغ/OCR) لو موجود، وإلا فاضي */
function sceneText(scene, timelineScenes) {
  const tl = (timelineScenes || []).filter(function (s) { return String(s.id) === String(scene.id); })[0];
  const transcript = (tl && tl.transcript) || '';
  const ocr = (tl && tl.ocr) || '';
  return { transcript: String(transcript).trim(), ocr: String(ocr).trim(), found: !!tl };
}

function normaliseText(t) {
  return String(t || '').replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF0-9A-Za-z ]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

function findOutliers(axes, opts) {
  opts = opts || {};
  const out = { schema: SCHEMA, source: axes && axes.source, duration: axes && axes.duration, items: [], notMeasured: [], medians: {}, rules: {} };
  if (!axes || !axes.scenes || !axes.scenes.length) {
    out.notMeasured.push({ what: 'كل الشواذ', why: 'مفيش مشاهد مقاسة في الفيديو ده' });
    return out;
  }
  const scenes = axes.scenes;
  const tl = opts.timelineScenes || [];
  const motionFactor = opts.motionFactor || 3;
  const gapMin = opts.gapMin === undefined ? 0.2 : opts.gapMin;
  const longSilenceRatio = opts.longSilenceRatio || 0.5;

  const motionOf = function (s) {
    if (s.axes && s.axes.motion && typeof s.axes.motion.avg === 'number') return s.axes.motion.avg;
    return s.axes && s.axes.motionAvg;
  };
  const motion = scenes.map(motionOf);
  const bright = scenes.map(function (s) { return s.axes && s.axes.image && s.axes.image.brightness; });
  const sharp = scenes.map(function (s) { return s.axes && s.axes.image && s.axes.image.sharpnessEdge; });
  const sat = scenes.map(function (s) { return s.axes && s.axes.colour && s.axes.colour.saturationPct; });
  const rms = scenes.map(function (s) { return s.axes && s.axes.sound && s.axes.sound.rmsDb; });

  const med = {
    motion: median(motion), brightness: median(bright), sharpness: median(sharp),
    saturation: median(sat), rms: median(rms)
  };
  out.medians = {
    motion: round(med.motion, 2), brightness: round(med.brightness, 1), sharpness: round(med.sharpness, 2),
    saturation: round(med.saturation, 1), rmsDb: round(med.rms, 2)
  };
  out.rules = {
    motionFactor: motionFactor, gapMin: gapMin, longSilenceRatio: longSilenceRatio,
    brightnessBand: '٠.٥× – ١.٥× الوسيط', sharpnessFactor: '٠.٥× الوسيط', saturationFactor: '٠.٥× الوسيط'
  };

  function add(item) {
    out.items.push(Object.assign({ id: 'o-' + (out.items.length + 1) }, item));
  }
  const base = function (s) { return { scene: s.id, start: s.start, end: s.end, dur: s.dur }; };

  /* ١) مشهد من غير كلام ومن غير نص على الشاشة */
  let textRules = 0;
  scenes.forEach(function (s) {
    const t = sceneText(s, tl);
    if (!t.found) return;                       // مفيش بيانات نص للمشهد → مش بنحكم
    textRules++;
    if (!t.transcript && !t.ocr) {
      add(Object.assign(base(s), {
        axis: 'speech+ocr', kind: 'empty-scene', value: 0,
        fact: 'المشهد من غير كلام ومن غير نص على الشاشة (' + fmt(s.dur) + ' ثانية)'
      }));
    }
    /* صمت طويل جوه مشهد فيه كلام في الفيديو */
    const sd = s.axes && s.axes.sound;
    if (sd && typeof sd.rmsDb === 'number' && med.rms !== null && sd.rmsDb < med.rms - 20) {
      add(Object.assign(base(s), {
        axis: 'sound', kind: 'quiet-scene', value: round(sd.rmsDb, 1), median: round(med.rms, 1),
        fact: 'صوت المشهد أهدى من وسيط الفيديو بـ' + fmt(Math.abs(sd.rmsDb - med.rms)) + ' dB'
      }));
    }
  });
  if (!textRules) {
    out.notMeasured.push({ what: 'الكلام والنص على الشاشة', why: 'مفيش تفريغ ولا OCR للمشاهد دي، فمش بنقول مشهد «فاضي» من غير دليل' });
  }

  /* ٢) حركة شاذة: ٣× وسيط الفيديو */
  if (med.motion !== null && med.motion > 0) {
    scenes.forEach(function (s) {
      const m = motionOf(s);
      if (typeof m !== 'number') return;
      if (m >= med.motion * motionFactor) {
        add(Object.assign(base(s), {
          axis: 'image.motion', kind: 'high-motion', value: round(m, 4), median: round(med.motion, 4),
          ratio: round(m / med.motion, 1),
          fact: 'حركة المشهد ' + fmt(m / med.motion) + '× وسيط الفيديو (' + fmt(m) + ' مقابل ' + fmt(med.motion) + ')'
        }));
      }
    });
  } else {
    out.notMeasured.push({ what: 'حركة المشاهد', why: 'أرقام الحركة مش موجودة أو وسيطها صفر' });
  }

  /* ٣) إضاءة/حِدّة/تشبّع خارج النطاق */
  scenes.forEach(function (s) {
    const im = s.axes && s.axes.image;
    if (im && typeof im.brightness === 'number' && med.brightness) {
      if (im.brightness < med.brightness * 0.5) {
        add(Object.assign(base(s), { axis: 'image.brightness', kind: 'dark-scene', value: round(im.brightness, 1), median: round(med.brightness, 1),
          fact: 'إضاءة المشهد أقل من نص وسيط الفيديو (' + fmt(im.brightness) + ' مقابل ' + fmt(med.brightness) + ')' }));
      } else if (im.brightness > med.brightness * 1.5) {
        add(Object.assign(base(s), { axis: 'image.brightness', kind: 'bright-scene', value: round(im.brightness, 1), median: round(med.brightness, 1),
          fact: 'إضاءة المشهد أعلى من ١.٥× وسيط الفيديو (' + fmt(im.brightness) + ' مقابل ' + fmt(med.brightness) + ')' }));
      }
    }
    if (im && typeof im.sharpnessEdge === 'number' && med.sharpness) {
      if (im.sharpnessEdge < med.sharpness * 0.5) {
        add(Object.assign(base(s), { axis: 'image.sharpness', kind: 'soft-scene', value: round(im.sharpnessEdge, 2), median: round(med.sharpness, 2),
          fact: 'حِدّة المشهد أقل من نص وسيط الفيديو (' + fmt(im.sharpnessEdge) + ' مقابل ' + fmt(med.sharpness) + ')' }));
      }
    }
    const co = s.axes && s.axes.colour;
    if (co && typeof co.saturationPct === 'number' && med.saturation) {
      if (co.saturationPct < med.saturation * 0.5) {
        add(Object.assign(base(s), { axis: 'colour.saturation', kind: 'flat-colour', value: round(co.saturationPct, 1), median: round(med.saturation, 1),
          fact: 'تشبّع المشهد أقل من نص وسيط الفيديو (' + fmt(co.saturationPct) + '% مقابل ' + fmt(med.saturation) + '%)' }));
      }
    }
  });

  /* ٤) فجوة تغطية في التايم لاين */
  if (axes.axes && axes.axes.transitions && axes.axes.transitions.measured) {
    const cov = opts.coverageGap;
    if (typeof cov === 'number' && Math.abs(cov) > gapMin) {
      add({ scene: null, start: null, end: null, axis: 'timeline.coverage', kind: 'coverage-gap', value: round(cov, 3),
        fact: 'التايم لاين ناقص ' + fmt(Math.abs(cov)) + ' ثانية من مدة الفيديو' });
    }
  }

  /* ٥) جملة متكررة حرفياً في أكتر من مشهد */
  const seen = {};
  let repeated = 0;
  tl.forEach(function (t) {
    const n = normaliseText(t.transcript);
    if (n.split(' ').length < 4) return;         // جمل قصيرة أوي مش دليل
    if (!seen[n]) { seen[n] = []; }
    seen[n].push(t.id);
  });
  Object.keys(seen).forEach(function (n) {
    if (seen[n].length > 1) {
      repeated++;
      add({ scene: seen[n][0], start: null, end: null, axis: 'speech.repeat', kind: 'repeated-sentence',
        scenes: seen[n], value: seen[n].length,
        fact: 'نفس الجملة اتقالت في ' + seen[n].length + ' مشاهد (' + seen[n].map(function (i) { return 'مشهد ' + i; }).join(' · ') + ')' });
    }
  });
  if (!tl.length) {
    out.notMeasured.push({ what: 'تكرار الجمل', why: 'مفيش تفريغ في التايم لاين، فمفيش جمل نقارنها' });
  }

  /* ٦) تعارض النص على الشاشة مع الكلام: محتاج حكم على المعنى — مش بنخترعه */
  out.notMeasured.push({ what: 'تعارض النص على الشاشة مع الكلام', why: 'الحكم على المعنى مش من القواعد، ومحتاج مراجعة بشرية — بيروح لبنود «محتاج تأكيد» مش للصفحة' });

  out.count = out.items.length;
  out.byScene = {};
  out.items.forEach(function (i) { if (i.scene !== null && i.scene !== undefined) out.byScene[i.scene] = (out.byScene[i.scene] || 0) + 1; });
  return out;
}

module.exports = { findOutliers: findOutliers, normaliseText: normaliseText, SCHEMA: SCHEMA };

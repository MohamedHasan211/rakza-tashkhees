/* مرصد — قراءة PDF: الأداة poppler (pdftotext) اللي بتستخدمها البرامج الكبيرة، مش قارئ مكتوب بإيدنا.
   السبب: استخراج النص من PDF العربي مش حالة واحدة — كروم بيكتب بمصفوفة مقلوبة، وwkhtmltopdf بيرسم حروف
   بشكلها النهائي، وLibreOffice بيفصل الكلمات، والجداول والأعمدة بتتلخبط. كل دي حالات بيحلها poppler
   من سنين، وأي محاولة محلية بترجع نفس الأخطاء من أول وجديد.
   اللي بيفضل عندنا: الحكم على جودة النص المستخرج — نص بايظ بيترفض بسببه، مش بيعدّي كاقتباس. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const FORMS = require('./arabic-forms');
const fontmap = require('./fontmap');

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const AR_G = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
const PRES_G = /[\uFB50-\uFDFF\uFE70-\uFEFF]/g;
/* علامات الاتجاه اللي poppler بيحطها للعرض: بتتشال عشان النص يبقى قابل للاقتباس والمطابقة */
const BIDI = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g;

/* مكان الأداة: متغيّر، أو جوّه البرنامج (vendor/poppler)، أو في PATH — نفس نمط ffmpeg وtesseract */
function candidates(env) {
  env = env || process.env;
  const out = [];
  if (env.MARSAD_PDFTOTEXT) out.push(env.MARSAD_PDFTOTEXT);
  const res = env.RAKZA_RESOURCES || (typeof process.resourcesPath === 'string' ? process.resourcesPath : '');
  if (res) out.push(path.join(res, 'app', 'vendor', 'poppler', process.platform === 'win32' ? 'pdftotext.exe' : 'pdftotext'));
  if (env.MARSAD_BIN_DIR) out.push(path.join(env.MARSAD_BIN_DIR, process.platform === 'win32' ? 'pdftotext.exe' : 'pdftotext'));
  String(env.PATH || '').split(path.delimiter).filter(Boolean).forEach(function (d) {
    out.push(path.join(d, process.platform === 'win32' ? 'pdftotext.exe' : 'pdftotext'));
  });
  return out;
}

function findPdfToText(env) {
  const list = candidates(env);
  for (let i = 0; i < list.length; i++) {
    try { if (fs.statSync(list[i]).isFile()) return list[i]; } catch (e) {}
  }
  return '';
}

function missingMessage() {
  return 'محتاج أداة قراءة PDF (pdftotext من poppler). حطّها في مجلد bin بتاع مرصد أو جوّه البرنامج في vendor/poppler. الكتب بصيغة EPUB مابتتأثرش.';
}

/* تنظيف نص poppler — التطبيع هو الإصلاح، مش التحليل:
   ١) الحروف المرسومة بشكلها النهائي (ﺣﺠﻢ) بترجع لحروفها بـNFKC.
   ٢) علامات التنسيق (فئة Cf: اتجاه، تجاوز، علامات) بتتشال — لكن لو كانت فاصلة بين رقم وحرف،
      أو بين كلمتين، بتتحوّل لمسافة. من غير كده الكلمات بتلزق: «1,250مليون».
   ٣) علامة ترقيم سبقت رقم بسبب الاتجاه (سنة ،2019) بتتزح بعد الرقم.
   مفيش أي تخمين زيادة على ده. */
const CF = /\p{Cf}/gu;
function normalizeText(t) {
  let s = String(t);
  /* الفاصلة العربية اللي اتجاهها اتلغبط: «، 2019» → «2019،». الفاصلة اللاتينية جوه الرقم
     (1,250) مابنلمسهاش — دي فاصل آلاف مش ترقيم. */
  s = s.replace(/(^|\s)،\s*(\d[\d,.\u066B\u066C]*)/g, '$1$2،');
  /* Cf بين رقم وحرف = مسافة (كانت فاصل بين رقم وكلمة) */
  s = s.replace(/(\p{N})\p{Cf}+(?=\p{L})/gu, '$1 ');
  s = s.replace(/(\p{L})\p{Cf}+(?=\p{N})/gu, '$1 ');
  /* Cf بين حرفين عربيين = مسافة بين كلمتين */
  s = s.replace(/([\u0621-\u064A])\p{Cf}+(?=[\u0621-\u064A])/gu, '$1 ');
  /* الباقي بيتشال */
  s = s.replace(CF, '');
  /* NFKC بيحوّل أشكال الحروف العربية لحروفها العادية (ومنه لا-ألف) — قبل قواعد الفاصلة
     عشان اللي بعد الفاصلة يبقى حرف عربي عادي مش شكل عرض. */
  try { s = s.normalize('NFKC'); } catch (e) {}
  /* مسافة قبل الفاصلة العربية بتبقى بعدها: « ،و» → «، و» */
  s = s.replace(/\s+،\s*/g, '، ');
  s = s.replace(/،(?=[\u0621-\u064A])/g, '، ');
  return s;
}

function cleanLine(s) {
  let t = normalizeText(s);
  return t.replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

/* معقولية الحروف: الكلام العربي الحقيقي فيه أزواج حروف شايعة (ال من ين ات...).
   خريطة حروف مزحلقة بترجع كلام عربي شكله سليم وكل الأزواج غلط — دي اللي بتترفض. */
const COMMON_BIGRAMS = ('ال لم من ين ون ات ان ري لل لا ما في هم ها ية ست تع عل مع ير بي ني يد اد ار اس وق تو وي يك كل لي شغ قا را دا جا حة صة رة لة نة').split(' ');

function bigramRatio(text) {
  let hits = 0, total = 0;
  String(text).split(/[^\u0621-\u064A]+/).forEach(function (w) {
    for (let i = 0; i < w.length - 1; i++) {
      total++;
      if (COMMON_BIGRAMS.indexOf(w.slice(i, i + 2)) >= 0) hits++;
    }
  });
  return total ? hits / total : 0;
}

/* الحكم على النص المستخرج: مقروء ولا لأ، وليه. ده اللي بيمنع نص ملخبط إنه يتحوّل لاقتباس. */
function assess(pages, stats) {
  const text = pages.map(function (p) { return p.text; }).join('\n');
  const arabicLetters = (text.match(AR_G) || []).length;
  const latinLetters = (text.match(/[A-Za-z]/g) || []).length;
  const replacement = (text.match(/\uFFFD/g) || []).length;
  const chars = text.replace(/\s/g, '').length;
  const words = (text.match(/[\u0600-\u06FF]{2,}|[A-Za-z]{3,}/g) || []).length;
  const why = [];
  if (!chars) why.push('مفيش نص مستخرج خالص');
  if (chars > 60 && words < Math.max(3, chars / 80)) why.push('النص المستخرج رموز مش كلمات (' + words + ' كلمة من ' + chars + ' حرف)');
  if (replacement > chars * 0.02) why.push('فيه حروف مش مقروءة في النص (' + replacement + ' من ' + chars + ')');
  const bare = stripMarks(text);
  const bigram = bigramRatio(bare);
  const arabicWords = (bare.match(/[\u0621-\u064A]{2,}/g) || []).length;
  if (arabicLetters >= 40 && bigram < 0.12) {
    why.push('الحروف مش متسلسلة زي الكلام العربي (' + Math.round(bigram * 100) + '٪ أزواج معروفة من ' + arabicWords + ' كلمة) — خريطة الحروف في الملف مش مطابقة');
  }
  /* كلمات ملزوقة: نص مفيهوش حدود كلمات مش قابل للاقتباس. الحد مرتفع عشان الكتابة كلمة-كلمة تعدّي. */
  const arTokens = bare.match(/[\u0621-\u064A]{2,}/g) || [];
  const glued = arTokens.filter(function (w) { return w.length > 30; }).length;
  if (arabicLetters >= 40 && (glued >= 2 || (arTokens.length >= 8 && glued / arTokens.length > 0.4))) {
    why.push('الكلمات ملزوقة في بعض (' + glued + ' كلمة طويلة من ' + arTokens.length + ') — النص مش متقسم لكلمات');
  }
  return {
    usable: why.length === 0,
    why: why.join(' · '),
    words: words,
    arabicLetters: arabicLetters,
    latinLetters: latinLetters,
    presentationForms: 0,
    replacementChars: replacement,
    chars: chars,
    bigramRatio: Math.round(bigram * 1000) / 1000,
    extractor: (stats && stats.extractor) || 'pdftotext'
  };
}

/* علامات التشكيل: بتتشال قبل تقسيم الكلام لكلمات. صفحة مشكّلة بالكامل كانت بتتقاس
   حرف-حرف (bigram = 1) وبتعدّي، وده بالظبط اللي بيحصل لما الحروف تتفرّق في PDF. */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
function stripMarks(t) { return String(t).replace(MARKS, ''); }

/* عائلة الألف: «لا» لما تتقلب «ال» جوه سطر مقلوب بتسيب ألفين ورا بعض */
const ALEF_FAMILY = /[\u0627\u0623\u0625\u0622][\u0627\u0623\u0625\u0622]/;

/* حكم الصفحة من نصها: حروف محذوفة، أو قلب لا-ألف، أو تشكيل اتفرّق، أو أعمدة متشابكة.
   كل دي كشف بس — مفيش تصحيح ومفيش إعادة ترتيب. */
function pageVerdict(text, layoutChunk, fontWhy, fontTarget) {
  const why = [];
  const bare = stripMarks(text);
  const toks = bare.match(/[\u0621-\u064A]+/g) || [];
  const bigram = bigramRatio(bare);

  /* الحروف المفردة: الحرف لوحده في خلية جدول أو عمود درجة مش عيب — ده جدول.
     العيب لما الحرف يتفصل بمسافة كلمة عادية جوّه خلية فيها كلام. */
  const cells = [];
  String(layoutChunk || '').split(/\r?\n/).forEach(function (l) { layoutCells(l).forEach(function (c) { cells.push(c.text); }); });
  let splitInside = 0;
  let aloneInCell = 0;
  cells.forEach(function (c) {
    const t = stripMarks(c).match(/[\u0621-\u064A]+/g) || [];
    if (t.length === 1 && t[0].length === 1) { aloneInCell++; return; }
    splitInside += t.filter(function (x) { return x.length === 1; }).length;
  });
  const share = toks.length ? splitInside / toks.length : 0;

  if (toks.length >= 40 && splitInside >= 8 && share > 0.12) {
    why.push('حروف محذوفة: ' + splitInside + ' حرف مفرد جوّه كلام من ' + toks.length + ' كلمة (' + Math.round(share * 100) + '٪) — الخط بيرمي حروف مش بيرسمها');
  }
  /* «لا» نادرة في أسامي الناس والقوايم، فمابتقفش لوحدها كدليل: محتاجة إشارة تانية معاها */
  if (toks.length > 100 && bare.indexOf('\u0644\u0627') < 0 && share > 0.02) {
    why.push('الصفحة فيها ' + toks.length + ' كلمة عربية ومفيش فيها «لا»، ومعاها ' + Math.round(share * 100) + '٪ حروف مفردة');
  }
  /* «لا» اتقلبت «ال»: ألفين من عيلة الألف ورا بعض جوه كلمة */
  if (ALEF_FAMILY.test(bare)) {
    const w = (bare.match(/[\u0621-\u064A]*[\u0627\u0623\u0625\u0622][\u0627\u0623\u0625\u0622][\u0621-\u064A]*/g) || [])[0] || '';
    why.push('كلمة فيها ألفين ورا بعض («' + w + '») — «لا» اتقلبت «ال» جوه السطر');
  }
  if (toks.length >= 40 && bigram < 0.12) {
    why.push('الحروف مش متسلسلة زي الكلام العربي (' + Math.round(bigram * 100) + '٪ أزواج معروفة) — الصفحة متفرّقة حروف');
  }
  if (interleaved(text, layoutChunk)) {
    why.push('أعمدة متشابكة: السطور بتتبدّل بين العمودين، فقراءة السطر مش قراءة الصفحة');
  }
  /* عيب الخط: بنسمّي الكلمة اللي طلعت مقلوبة، وبنقول مين اللي بيقلب — مش ملفه */
  if (fontWhy) {
    const ex = examplesOf(text, fontTarget);
    why.unshift((ex.length ? 'الكلمات اللي بتطلع مقلوبة: ' + ex.join('، ') + '. ' : '') + fontWhy);
  }
  return { ok: why.length === 0, why: why.join(' · '), tokens: toks.length, singleShare: share, bigram: bigram };
}

/* الكلمات اللي فيها الشكل المقلوب: «لله» مقلوبة بتبان «هلل» جوه «باهلل» */
function examplesOf(text, target) {
  if (!target) return [];
  const rev = Array.from(target).reverse().join('');
  const out = [];
  const re = new RegExp('[\\u0621-\\u064A]*' + rev + '[\\u0621-\\u064A]*', 'g');
  (String(text).match(re) || []).forEach(function (w) {
    /* الشكل اللي المفروض يطلع: نرجّع الحروف المقلوبة لترتيبها الصح — للعرض بس،
       النص نفسه مابنلمسهوش */
    const right = w.split(rev).join(target);
    /* بدون سهم: السهم بيتقلب في أي سطح LTR، والجملة دي هي اللي بيحكم منها على الرفض */
    const line = '«' + right + '» تطلع «' + w + '»';
    if (out.indexOf(line) < 0 && out.length < 3) out.push(line);
  });
  return out;
}

/* خلايا سطر في وضع -layout: النص وموضعه. العمودين بيفصلهم مسافة كبيرة. */
function layoutCells(line) {
  const out = [];
  const parts = String(line).split(/(\s{3,})/);
  let pos = 0;
  parts.forEach(function (p, i) {
    if (i % 2 === 0) {
      const t = p.trim();
      if (t) out.push({ start: pos, text: cleanLine(t) });
    }
    pos += p.length;
  });
  return out;
}

/* هل السطور في القراءة العادية بتتبدّل بين عمودين؟ (العمودين موجودين، والترتيب مخلوط) */
function interleaved(defaultText, layoutChunk) {
  if (!layoutChunk) return false;
  const lines = String(layoutChunk).split(/\r?\n/).filter(function (l) { return l.trim(); });
  const cells = [];
  lines.forEach(function (l, li) { layoutCells(l).forEach(function (c) { cells.push({ li: li, start: c.start, text: c.text }); }); });
  if (cells.length < 6) return false;
  const starts = Array.from(new Set(cells.map(function (c) { return c.start; }))).sort(function (a, b) { return a - b; });
  let gap = 0, cut = -1;
  for (let i = 1; i < starts.length; i++) {
    const g = starts[i] - starts[i - 1];
    if (g > gap) { gap = g; cut = (starts[i] + starts[i - 1]) / 2; }
  }
  if (gap < 10) return false; /* عمود واحد: مفيش عمودين أصلاً */
  const band = function (start) { return start >= cut ? 1 : 0; };
  /* عمودين متقارنين في العرض: صندوق معلومات ضيّق جنب متن عريض مش عمودين */
  const bandCells = [[], []];
  cells.forEach(function (c) { bandCells[band(c.start)].push(c.text); });
  if (bandCells[0].length < 4 || bandCells[1].length < 4) return false;
  const ratio = Math.min(bandCells[0].length, bandCells[1].length) / Math.max(bandCells[0].length, bandCells[1].length);
  if (ratio < 0.5) return false;
  /* العمودين في مقال = سطور كلام طويلة. صندوق معلومات = خانات قصيرة (اسم/قيمة)،
     وقراءته سطر-سطر هي الصح — فمابنعدّهاش عمودين متشابكين. */
  const median = function (arr) {
    const l = arr.map(function (t) { return t.length; }).sort(function (a, b) { return a - b; });
    return l[Math.floor(l.length / 2)] || 0;
  };
  if (median(bandCells[0]) < 30 || median(bandCells[1]) < 30) return false;
  const byText = new Map();
  cells.forEach(function (c) { byText.set(c.text, band(c.start)); });
  const labels = [];
  String(defaultText).split('\n').map(cleanLine).filter(Boolean).forEach(function (l) {
    if (byText.has(l)) { labels.push(byText.get(l)); return; }
    /* السطر ممكن يكون جزء من خلية */
    for (const [t, b] of byText) { if (t.indexOf(l) === 0 || l.indexOf(t) === 0) { labels.push(b); return; } }
  });
  if (labels.length < 4) return false;
  let changes = 0;
  for (let i = 1; i < labels.length; i++) if (labels[i] !== labels[i - 1]) changes++;
  return changes >= 3 && changes >= labels.length / 2;
}

/* القراءة: pdftotext -enc UTF-8 <file> - ، والصفحات مفصولة بـ \f */
function extract(file, opts) {
  opts = opts || {};
  const bin = opts.bin || findPdfToText(opts.env);
  if (!bin) {
    return {
      format: 'pdf', pages: [],
      quality: { usable: false, why: missingMessage(), chars: 0, extractor: 'pdftotext', missing: true }
    };
  }
  let out = '';
  try {
    out = execFileSync(bin, ['-enc', 'UTF-8', '-q', file, '-'], { maxBuffer: 1 << 28, timeout: 120000 }).toString('utf8');
  } catch (e) {
    const msg = String((e && e.stderr) || (e && e.message) || '');
    return {
      format: 'pdf', pages: [],
      quality: { usable: false, why: 'قراءة الـPDF فشلت: ' + msg.slice(-200), chars: 0, extractor: 'pdftotext' }
    };
  }
  const rawPages = out.split('\f');
  /* وضع -layout: بيحفظ مواضع الأعمدة. بنستخدمه للكشف بس (السطور بتتبدّل بين عمودين ولا لأ)،
     والنص اللي بيتقرا هو نص الوضع العادي. */
  let layoutPages = [];
  try {
    const lay = execFileSync(bin, ['-layout', '-enc', 'UTF-8', '-q', file, '-'], { maxBuffer: 1 << 28, timeout: 120000 }).toString('utf8');
    layoutPages = lay.split('\f');
  } catch (e) { layoutPages = []; }

  const fm = fontmap.check(file);
  const pages = [];
  rawPages.forEach(function (chunk, idx) {
    if (idx === rawPages.length - 1 && !chunk.trim()) return;
    const lines = chunk.split(/\r?\n/).map(cleanLine).filter(function (l) { return l; });
    const text = lines.join('\n');
    const fontWhy = (fm.pages && fm.pages[idx]) || '';
    const pv = pageVerdict(text, layoutPages[idx] || '', fontWhy, (fm.pageTargets && fm.pageTargets[idx]) || fm.target || '');
    pages.push({ page: idx + 1, lines: lines, text: text, ok: pv.ok, why: pv.why });
  });
  const quality = assess(pages, { extractor: 'pdftotext' });
  /* فحص طبقة النص من جوه الخط: ملف بيرسم «لا» كشكل واحد مسجّل حرفين بيطلع مقتبساته
     بحرفين مكان بعض (لازم ← الزم). ده عيب في الملف، مش في الكلمات، وبنسقطه بسببه. */
  quality.fonts = fm.fonts;
  const reasons = [];
  /* نفس العيب من ناحية النص: «لا» اتقلبت «ال» جوه سطر مقلوب = ألفين ورا بعض («الامر» ← «االمر»).
     كشف بس: مابنعيدش ترتيب ولا بنغيّر حرف — الملف بيترفض بسببه. */
  const dup = fontmap.doubledAlef(pages.map(function (p) { return p.text; }).join('\n'));
  quality.doubledAlef = dup.count;
  if (dup.count) {
    reasons.push('النص المستخرج فيه ' + dup.count + ' كلمة فيها ألفين ورا بعض («' + dup.samples.join('»، «') +
      '»)، ودي علامة إن «لا» اتقلبت «ال» جوه السطر: الكلمة بتطلع بحرفين مكان بعض (الامر ← االمر). أعد تصدير الملف من برنامج تاني قبل ما نستشهد بيه');
  }
  /* الحكم بقى بالصفحة: الصفحة اللي فيها عيب بتترفض لوحدها، والباقي بيفضل مقتبس.
     ملف كله بايظ = مفيش صفحة سليمة = الملف مرفوض. */
  const bad = pages.filter(function (p) { return !p.ok; });
  quality.refusedPages = bad.map(function (p) { return { page: p.page, why: p.why }; });
  quality.pagesTotal = pages.length;
  if (bad.length) {
    if (bad.length === pages.length) {
      quality.usable = false;
      quality.why = 'كل صفحات الملف (' + bad.length + ' من ' + pages.length + ') مش موثوقة: ' + bad[0].why;
    } else if (quality.usable) {
      quality.why = bad.length + ' صفحة من ' + pages.length + ' مرفوضة والباقي مقروء: ' +
        'صفحة ' + bad.map(function (p) { return p.page; }).join('، ') + ' — ' + bad[0].why;
    }
  } else if (reasons.length) {
    quality.usable = false;
    quality.why = 'طبقة نص الملف مش موثوقة: ' + reasons.join(' · ');
  }
  return { format: 'pdf', pages: pages, quality: quality, meta: { bytes: 0, pages: pages.length, extractor: 'pdftotext' } };
}

module.exports = { extract: extract, assess: assess, bigramRatio: bigramRatio, cleanLine: cleanLine, normalizeText: normalizeText, findPdfToText: findPdfToText, missingMessage: missingMessage };

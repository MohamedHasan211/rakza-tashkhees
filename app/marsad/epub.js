/* مرصد — قارئ EPUB: بيقرا الكتاب من الفهرس بتاعه (container.xml → OPF → spine)،
   وبيطلّع نص كل فصل بمقاطعه. الكتاب الإلكتروني مافيهوش أرقام صفحات ثابتة،
   فالموضع بيبقى «الفصل + المقطع» وبنقول ده صريح — مابنخترعش رقم صفحة.
   العربي هنا غالباً سليم (UTF-8)، فالتشكيل مش مشكلة؛ اللي بيتشال هو الوسوم والصور. */
'use strict';
const path = require('path');
const zip = require('./zip');

function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(Number(d)); })
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…').replace(/&rlm;/g, '').replace(/&lrm;/g, '');
}

function htmlToBlocks(html, stats) {
  const body = String(html)
    .replace(/<\?xml[\s\S]*?\?>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ');
  const blocks = [];
  const note = stats && typeof stats.drop === 'function' ? stats.drop : function () {};
  const re = /<(h[1-6]|p|div|li|blockquote|td|section|article|br)\b[^>]*>([\s\S]*?)(?=<\/?(?:h[1-6]|p|div|li|blockquote|td|section|article)\b|$)/gi;
  let m;
  while ((m = re.exec(body))) {
    const raw = m[2].replace(/<[^>]+>/g, ' ');
    const text = decodeEntities(raw).replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
    if (text) blocks.push({ tag: m[1].toLowerCase(), text: text });
    else note('بلوك من غير نص (صورة أو فراغ)');
  }
  if (!blocks.length) {
    const text = decodeEntities(body.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (text) blocks.push({ tag: 'p', text: text });
    else note('فصل من غير نص');
  }
  return blocks;
}

function titleOf(html) {
  const m = String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : '';
}

/* الحماية والمقاس الثابت: بنرفضهم بجملة واحدة، بدل ما نقرا نص ناقص ونقول الكتاب اتقري.
   المشفّر: META-INF/encryption.xml فيه EncryptedData (أدوبي/أبل/FairPlay).
   المقاس الثابت: rendition:layout = pre-paginated أو fixed-layout=true — الصفحات مرسومة بمواضعها. */
function protection(z, opf) {
  const enc = (z.readText('META-INF/encryption.xml') || '') + (z.readText('META-INF/sinf.xml') || '');
  if (/EncryptedData|CipherReference/i.test(enc)) {
    return { kind: 'drm', why: 'الكتاب محمي بـDRM، فمابنقراهوش ومابنحاولش نكسر الحماية' };
  }
  const fixed = /<meta[^>]*property=["']rendition:layout["'][^>]*>\s*pre-paginated/i.test(opf) ||
    /<meta[^>]*name=["']rendition:layout["'][^>]*content=["']pre-paginated["']/i.test(opf) ||
    /<meta[^>]*name=["']fixed-layout["'][^>]*content=["']true["']/i.test(opf);
  if (fixed) return { kind: 'fixed', why: 'الكتاب بمقاس ثابت (fixed layout): الصفحات مرسومة بمواضعها، مش نص بيتقرا' };
  return null;
}

function extract(file) {
  const z = zip.readZip(file);
  const container = z.readText('META-INF/container.xml');
  if (!container) {
    return { format: 'epub', chapters: [], quality: { usable: false, why: 'ملف EPUB من غير META-INF/container.xml' } };
  }
  const rootM = container.match(/full-path=["']([^"']+)["']/i);
  const opfPath = rootM ? rootM[1] : '';
  const opf = opfPath ? z.readText(opfPath) : null;
  if (!opf) return { format: 'epub', chapters: [], quality: { usable: false, why: 'ملف OPF مش موجود جوه الكتاب' } };
  /* كتاب محمي أو مقاس ثابت: الرفض بيحصل قبل أي قراءة، وبجملة واحدة تتفهم. */
  const guarded = protection(z, opf);
  if (guarded) {
    return {
      format: 'epub', title: '', chapters: [], refused: guarded, locator: 'chapter',
      quality: { usable: false, why: guarded.why, refused: guarded.kind, chapters: 0, chars: 0 }
    };
  }
  const baseDir = path.posix.dirname(opfPath);
  const manifest = {};
  (opf.match(/<item\b[^>]*>/gi) || []).forEach(function (tag) {
    const id = (tag.match(/id=["']([^"']+)["']/i) || [])[1];
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    const type = (tag.match(/media-type=["']([^"']+)["']/i) || [])[1];
    if (id && href) manifest[id] = { href: href, type: type || '' };
  });
  const spineIds = [];
  (opf.match(/<itemref\b[^>]*>/gi) || []).forEach(function (tag) {
    const idref = (tag.match(/idref=["']([^"']+)["']/i) || [])[1];
    if (idref) spineIds.push(idref);
  });
  const title = (opf.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i) || [])[1];
  const chapters = [];
  /* المقاطع اللي بتتشال بتتعد وتتسمّى زي صفحات الـPDF بالظبط: العدد والسبب. */
  const dropped = { count: 0, of: 0, reasons: [] };
  const drop = function (why) {
    dropped.count++;
    const hit = dropped.reasons.filter(function (x) { return x.why === why; })[0];
    if (hit) hit.count++; else dropped.reasons.push({ why: why, count: 1 });
  };
  spineIds.forEach(function (id, idx) {
    const item = manifest[id];
    if (!item) return;
    const full = path.posix.normalize(path.posix.join(baseDir === '.' ? '' : baseDir, decodeURIComponent(item.href)));
    const html = z.readText(full) || z.readText(item.href);
    if (!html) { drop('فصل مالوش ملف مقروء'); return; }
    const blocks = htmlToBlocks(html, { drop: drop });
    const head = blocks.filter(function (b) { return /^h[1-6]$/.test(b.tag); })[0];
    const name = (head && head.text) || titleOf(html) || ('فصل ' + (idx + 1));
    const paras = [];
    blocks.forEach(function (b) {
      if (b.text.length > 1) paras.push({ paragraph: paras.length + 1, text: b.text });
      else drop('سطر أقصر من حرفين');
    });
    if (!paras.length) { if (!blocks.length) drop('فصل من غير نص مقروء'); return; }
    chapters.push({ chapter: idx + 1, title: name, paragraphs: paras, text: paras.map(function (p) { return p.text; }).join('\n') });
  });
  const all = chapters.map(function (c) { return c.text; }).join('\n');
  const chars = all.replace(/\s/g, '').length;
  const arabicLetters = (all.match(/[\u0600-\u06FF]/g) || []).length;
  const why = [];
  const mojibake = (all.match(/[ÃÂØÙÐÑ][\u0080-\u00BF\u0600-\u06FF]/g) || []).length;
  const replacement = (all.match(/\uFFFD/g) || []).length;
  if (!chars) why.push('مفيش نص مستخرج خالص');
  else if (chars > 60 && arabicLetters === 0 && (all.match(/[A-Za-z]/g) || []).length < 20) why.push('مفيش حروف مفهومة في النص');
  if (chars > 60 && (mojibake > chars * 0.02 || replacement > chars * 0.02)) why.push('ترميز النص بايظ (حروف مش مقروءة: ' + (mojibake + replacement) + ' من ' + chars + ')');
  /* نفس فحص الـPDF: كلام عربي شكله سليم بس مفيش زوج حروف طبيعي = خريطة/ترميز غلط */
  if (arabicLetters > 40) {
    let hits = 0, total = 0;
    const BIG = ('ال لم من ين ون ات ان ري لل لا ما في هم ها ية ست تع عل مع ير بي ني يد اد ار اس وق تو وي يك كل لي شغ قر در مق حق بع عم ته با اب مي قا را دا جا ضا طا ظا عا غا فا كا نا وا يا حة صة رة لة نة').split(' ');
    all.split(/[^\u0621-\u064A]+/).forEach(function (w) {
      for (let i = 0; i < w.length - 1; i++) { total++; if (BIG.indexOf(w.slice(i, i + 2)) >= 0) hits++; }
    });
    const ratio = total ? hits / total : 0;
    if (ratio < 0.12) why.push('الحروف مش متسلسلة زي الكلام العربي (' + Math.round(ratio * 100) + '٪)');
  }
  const kept = chapters.reduce(function (n, c) { return n + c.paragraphs.length; }, 0);
  dropped.of = kept + dropped.count;
  return {
    format: 'epub',
    title: title ? decodeEntities(title).trim() : '',
    chapters: chapters,
    dropped: dropped,
    quality: { usable: why.length === 0, why: why.join(' · '), chars: chars, arabicLetters: arabicLetters, chapters: chapters.length, dropped: dropped },
    /* EPUB مافيهوش صفحات ثابتة: الموضع فصل + مقطع، والكلام ده جزء من المرجع نفسه */
    locator: 'chapter'
  };
}

module.exports = { extract: extract, htmlToBlocks: htmlToBlocks };

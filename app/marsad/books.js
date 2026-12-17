/* مرصد — الكتب: صفحة فيها كتب كتير، مرصد بيدخلها بنفسه، بيلاقي ملفات الكتب اللي هي بتشاور عليها،
   بينزّلها، وبيقراها في نفس الخط اللي الفيديو بيمشي فيه (نص → بوابة → مراجعة → مصدر بالصفحة).
   حدود مقصودة: عمق واحد بعد الصفحة، عدد صفحات محدود، عدد كتب محدود في المرة، ومفيش لفّ على حجب.
   اللي مش مقروء بيتقال إنه مش مقروء — مابنطلّعش نص ملخبط ونسميه محتوى. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const httpMod = require('./http');
const pdf = require('./pdf');
const epub = require('./epub');
const { arabicWhy } = require('./why');
const atomic = require('./atomic');

function nowIso() { return new Date().toISOString(); }
const BOOK_EXT = /\.(pdf|epub|txt)(\?|#|$)/i;
const ASSET_EXT = /\.(jpe?g|png|gif|webp|svg|ico|css|js|woff2?|ttf|zip|rar|7z|mp3|mp4|mobi|azw3?)(\?|$)/i;

function isBookUrl(url) { return BOOK_EXT.test(String(url || '')); }
function formatOf(url) {
  const m = String(url || '').match(/\.(pdf|epub|txt)(\?|#|$)/i);
  return m ? m[1].toLowerCase() : '';
}

/* ---------- كتب من جهاز محمد ----------
   الفولدر بيتقرا كده: كل ملف كتاب في الجذر = «غير مصنّف»، وكل فولدر جواه = فئة
   باسمه زي ما هو مكتوب. مفيش تخمين فئة من اسم الكتاب أو من محتواه: الفولدر هو
   اللي بيقول، وهو اللي اختاره. */
const UNCATEGORIZED = 'غير مصنّف';

function bookFilesIn(dir) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return []; }
  return list.filter(function (e) { return e.isFile() && BOOK_EXT.test(e.name); })
    .map(function (e) { return path.join(dir, e.name); })
    .sort();
}

function scanBookFolder(dir) {
  const out = [];
  bookFilesIn(dir).forEach(function (f) { out.push({ file: f, category: UNCATEGORIZED }); });
  let subs = [];
  try { subs = fs.readdirSync(dir, { withFileTypes: true }).filter(function (e) { return e.isDirectory(); }); } catch (e) { subs = []; }
  subs.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); }).forEach(function (d) {
    bookFilesIn(path.join(dir, d.name)).forEach(function (f) { out.push({ file: f, category: d.name }); });
  });
  return out;
}

/* الكتاب بيتنسخ جوه مجلد مرصد: لو محمد نقل الملف أو مسحه، الشغلانة ماتقعش. */
function copyLocalBook(root, filePath, category) {
  const fmt = formatOf(filePath);
  if (!fmt) throw new Error('الصيغة مش مقروءة: ' + path.extname(String(filePath || '')) + ' — المقروء: PDF وEPUB وTXT');
  const bytes = fs.readFileSync(filePath);
  const destDir = path.join(root, 'media', 'books', 'local');
  fs.mkdirSync(destDir, { recursive: true });
  const name = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12) + '.' + fmt;
  const target = path.join(destDir, name);
  if (!fs.existsSync(target)) fs.writeFileSync(target, bytes);
  return {
    file: target, bytes: bytes.length, format: fmt,
    category: String(category || '').trim() || UNCATEGORIZED,
    title: path.basename(filePath, path.extname(filePath))
  };
}
/* رابط صفحة فيديو/كتاب واحد مش كتالوج */
function looksSingleBook(url) { return isBookUrl(url); }

/* رد الموقع بكلام: 513 و403 و429 مش «الموقع رجّع رقم»، دي حماية/رفض وليها معنى
   للمستخدم — ولو مكتبة بترفضنا، لازم تتقال كده بدل ما البحث «ينجح» بصفر كتب. */
function statusWhy(code) {
  const c = Number(code) || 0;
  if (c === 401 || c === 403) return 'الموقع رفض الوصول (' + c + ')';
  if (c === 429) return 'الموقع بيحدّ عدد الطلبات (429)';
  if (c === 404) return 'الصفحة مش موجودة (404)';
  if (c >= 500) return 'الموقع رفض الطلب (' + c + ') — غالبًا حماية من البوتات أو الموقع واقع';
  return 'الموقع رجّع ' + c;
}

/* نتيجة محاولة قراءة مكتبة: «مفيش كتب في الصفحة» و«الموقع رفضنا» مش نفس الحاجة.
   الأولى تنجح بصفر، والتانية تفشل وتقول السبب — قبل كده الاتنين كانوا «خلص». */
function catalogueOutcome(found) {
  const f = found || {};
  const list = Array.isArray(f.books) ? f.books : [];
  const blocked = Array.isArray(f.blocked) ? f.blocked : [];
  if (list.length) {
    return { ok: true, state: 'done', count: list.length, note: 'اتلاقى ' + list.length + ' كتاب في المكتبة، وبيدخلوا الطابور واحد ورا التاني' };
  }
  const main = blocked.filter(function (b) { return b && b.url === f.url; })[0];
  if (main) {
    const why = String(main.why || 'الموقع رفض الطلب');
    return { ok: false, state: 'failed', stage: 'discover', count: 0, reason: 'المكتبة مش متاحة: ' + why + '. مفيش كتب اتلاقت، والمصدر رفض الطلب — مش إن الصفحة فاضية.', note: 'المكتبة مش متاحة: ' + why };
  }
  const sub = blocked.length ? (' (' + blocked.length + ' صفحة جواها اترفضت: ' + String(blocked[0].why || '') + ')') : '';
  return { ok: true, state: 'done', count: 0, note: 'الصفحة اتفتحت ومفيش كتب (PDF أو EPUB) فيها' + sub };
}

function createBooks(opts) {
  opts = opts || {};
  const root = opts.root;
  const get = opts.get || httpMod.get;
  const log = opts.log || function () {};
  const file = opts.file || path.join(root, 'books.json');
  const mediaDir = opts.mediaDir || path.join(root, 'media', 'books');
  const now = opts.now || nowIso;

  function read() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { catalogues: Array.isArray(d.catalogues) ? d.catalogues : [] };
    } catch (e) { return { catalogues: [] }; }
  }
  function write(doc) { atomic.writeJson(file, doc); return doc; }

  function loginWall(res) {
    if (res.status === 401 || res.status === 403) return 'الموقع رفض الوصول (' + res.status + ') — محتاج تسجيل دخول';
    if (/(^|\/)(login|signin|sign-in|auth|accounts?)(\/|\?|$)/i.test(res.finalUrl)) return 'بيحوّلك لصفحة تسجيل دخول';
    const head = res.body.slice(0, 40000).toString('utf8');
    if (/<input[^>]+type=["']password["']/i.test(head)) return 'الصفحة فيها خانة باسورد — محتاجة تسجيل دخول';
    return '';
  }

  /* روابط الكتب اللي الصفحة نفسها بتشاور عليها. ده اللي بيخلي «مكتبة» تتحوّل لقايمة كتب. */
  function bookLinks(html, baseUrl) {
    const txt = String(html);
    const out = [];
    const seen = {};
    const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(txt))) {
      const href = m[1];
      let abs;
      try { abs = new URL(href, baseUrl).toString(); } catch (e) { continue; }
      if (!isBookUrl(abs)) continue;
      if (ASSET_EXT.test(abs) && !isBookUrl(abs)) continue;
      if (seen[abs]) continue;
      seen[abs] = 1;
      const label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      out.push({ url: abs, title: label.slice(0, 200), format: formatOf(abs) });
    }
    /* روابط من نوع /download/123 اللي مش بتورّي الامتداد: بنعديها لو جنبها كلمة pdf أو epub */
    const re2 = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    while ((m = re2.exec(txt))) {
      const label = m[2].replace(/<[^>]+>/g, ' ');
      if (!/\b(pdf|epub)\b/i.test(label)) continue;
      let abs;
      try { abs = new URL(m[1], baseUrl).toString(); } catch (e) { continue; }
      if (seen[abs] || ASSET_EXT.test(abs) || isBookUrl(abs)) continue;
      seen[abs] = 1;
      out.push({ url: abs, title: label.replace(/\s+/g, ' ').trim().slice(0, 200), format: (label.match(/\b(pdf|epub)\b/i) || [])[1].toLowerCase(), indirect: true });
    }
    return out;
  }

  /* روابط صفحات تانية على نفس الموقع — بنمشي عليها خطوة واحدة بس، وبسقف */
  function pageLinks(html, baseUrl, opts2) {
    const sameOrigin = [];
    try { sameOrigin.push(new URL(baseUrl).origin); } catch (e) {}
    const out = [];
    const seen = {};
    const re = /<a\b[^>]*href=["']([^"']+)["']/gi;
    let m;
    while ((m = re.exec(String(html)))) {
      let abs;
      try { abs = new URL(m[1], baseUrl).toString(); } catch (e) { continue; }
      if (!/^https?:/i.test(abs)) continue;
      if (isBookUrl(abs) || ASSET_EXT.test(abs)) continue;
      if (sameOrigin.length && abs.indexOf(sameOrigin[0]) !== 0) continue;
      if (seen[abs]) continue;
      seen[abs] = 1;
      out.push(abs);
    }
    return out.slice(0, (opts2 && opts2.maxPages) || 8);
  }

  function readRobots(url) {
    return get(url).then(function (res) {
      if (res.status !== 200) return { disallow: [] };
      return httpMod.parseRobots(res.body.toString('utf8'));
    }, function () { return { disallow: [] }; });
  }

  /* اكتشاف الكتب في صفحة مكتبة: الصفحة نفسها + خطوة واحدة بعدها، بسقف صفحات وسقف كتب */
  async function discover(url, options) {
    const o = options || {};
    const maxBooks = o.maxBooks || Number(process.env.MARSAD_BOOKS_MAX || 40);
    const maxPages = o.maxPages || Number(process.env.MARSAD_BOOKS_PAGES || 6);
    const books = [];
    const seen = {};
    const visited = [];
    const blocked = [];
    let title = '';

    const robots = await readRobots(url);
    let pathname = '/';
    try { pathname = new URL(url).pathname; } catch (e) {}
    if (!httpMod.robotsAllows(robots, pathname)) {
      return { url: url, books: [], visited: [], blocked: [{ url: url, why: 'robots.txt بيمنع المسار ده' }], found: 0 };
    }
    let res;
    try { res = await get(url, { maxBytes: 4 * 1024 * 1024, timeoutMs: 20000 }); }
    catch (e) { return { url: url, books: [], visited: [], blocked: [{ url: url, why: 'فشل الطلب: ' + arabicWhy(e) }], found: 0 }; }
    const wall = loginWall(res);
    if (wall) return { url: url, books: [], visited: [], blocked: [{ url: url, why: wall }], found: 0 };
    if (res.status < 200 || res.status >= 300) return { url: url, books: [], visited: [], blocked: [{ url: url, why: statusWhy(res.status) }], found: 0 };

    const html = res.body.toString('utf8');
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    title = tm ? tm[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
    visited.push(url);
    bookLinks(html, res.finalUrl).forEach(function (b) {
      if (books.length >= maxBooks || seen[b.url]) return;
      seen[b.url] = 1;
      books.push(b);
    });

    /* خطوة واحدة بس: صفحات الكتب اللي الصفحة بتشاور عليها، وبسقف */
    const follow = pageLinks(html, res.finalUrl, { maxPages: maxPages });
    for (let i = 0; i < follow.length && books.length < maxBooks; i++) {
      const u = follow[i];
      if (visited.indexOf(u) >= 0) continue;
      visited.push(u);
      let r2;
      try { r2 = await get(u, { maxBytes: 4 * 1024 * 1024, timeoutMs: 15000 }); }
      catch (e) { blocked.push({ url: u, why: 'فشل الطلب: ' + arabicWhy(e) }); continue; }
      const w2 = loginWall(r2);
      if (w2) { blocked.push({ url: u, why: w2 }); continue; }
      if (r2.status < 200 || r2.status >= 300) { blocked.push({ url: u, why: statusWhy(r2.status) }); continue; }
      bookLinks(r2.body.toString('utf8'), r2.finalUrl).forEach(function (b) {
        if (books.length >= maxBooks || seen[b.url]) return;
        seen[b.url] = 1;
        books.push(b);
      });
    }
    log({ event: 'books-discovered', url: url, found: books.length, pages: visited.length, blocked: blocked.length });
    return { url: url, title: title, books: books, visited: visited, blocked: blocked, found: books.length };
  }

  /* تسجيل مكتبة: الكتب اللي اتلاقت بتتحفظ بحالة «مستني»، والحالة بتتحدّث بعد كل كتاب */
  function register(result) {
    return atomic.updateJson(file, { catalogues: [] }, function (doc) {
      if (!doc.catalogues) doc.catalogues = [];
      let cat = doc.catalogues.filter(function (c) { return c.url === result.url; })[0];
      if (!cat) {
        cat = { url: result.url, title: result.title || '', discoveredAt: now(), books: [], visited: [], blocked: [] };
        doc.catalogues.push(cat);
      }
      cat.title = result.title || cat.title;
      cat.visited = result.visited || [];
      cat.blocked = result.blocked || [];
      cat.lastDiscoveryAt = now();
      if (!cat.books) cat.books = [];
      (result.books || []).forEach(function (b) {
        if (cat.books.some(function (x) { return x.url === b.url; })) return;
        cat.books.push({ url: b.url, title: b.title || '', format: b.format || formatOf(b.url), state: 'waiting', jobId: null, reason: '', addedAt: now() });
      });
      return cat;
    });
  }

  /* الكتب اللي لسه مستنية، بسقف عدد في المرة: مكتبة فيها مئات مايملاش القرص في مرة */
  function waiting(limit) {
    const doc = read();
    const out = [];
    doc.catalogues.forEach(function (c) {
      c.books.forEach(function (b) {
        if (b.state !== 'waiting') return;
        if (out.length >= (limit || 1000)) return;
        out.push({ catalogue: c.url, book: b });
      });
    });
    return out;
  }

  function markBook(url, patch) {
    return atomic.updateJson(file, { catalogues: [] }, function (doc) {
      let hit = null;
      (doc.catalogues || []).forEach(function (c) {
        (c.books || []).forEach(function (b) { if (b.url === url) { Object.assign(b, patch); hit = b; } });
      });
      return hit;
    });
  }

  function status() {
    const doc = read();
    return doc.catalogues.map(function (c) {
      const count = function (s) { return c.books.filter(function (b) { return b.state === s; }).length; };
      return {
        url: c.url, title: c.title, total: c.books.length,
        done: count('done'), waiting: count('waiting'), queued: count('queued'), failed: count('failed'), unreadable: count('unreadable'),
        blocked: (c.blocked || []).length, lastDiscoveryAt: c.lastDiscoveryAt || null,
        books: c.books.map(function (b) {
          return {
            url: b.url, title: b.title, format: b.format, state: b.state, reason: b.reason || '',
            /* الكتاب اللي اتقري منه جزء: العدد بيظهر للمستخدم، مش بندّعي إن الكتاب اتقري كله */
            pagesRefused: b.pagesRefused || null
          };
        })
      };
    });
  }

  /* تنزيل ملف الكتاب. السقف كبير (كتاب PDF ممكن يكون ٤٠ ميجا) وبنسجّل الحجم الحقيقي. */
  async function fetchBook(url, destDir) {
    const res = await get(url, { maxBytes: Number(process.env.MARSAD_BOOK_MAX_BYTES || 80 * 1024 * 1024), timeoutMs: 120000 });
    if (res.status < 200 || res.status >= 300) throw new Error('الموقع رجّع ' + res.status + ' للكتاب');
    const wall = loginWall(res);
    if (wall) throw new Error(wall);
    fs.mkdirSync(destDir, { recursive: true });
    const fmt = formatOf(url) || (/epub/i.test(res.contentType) ? 'epub' : 'pdf');
    const name = crypto.createHash('sha256').update(res.body).digest('hex').slice(0, 12) + '.' + fmt;
    const dest = path.join(destDir, name);
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, res.body);
    return { file: dest, bytes: res.body.length, format: fmt, url: url };
  }

  /* قراءة ملف: PDF أو EPUB. بيرجّع مستند موحّد + حكم على الطبقة النصية. */
  function readFile(filePath, format) {
    const fmt = format || (BOOK_EXT.test(filePath) ? formatOf(filePath) : '');
    if (fmt === 'epub') {
      const r = epub.extract(filePath);
      const segments = [];
      r.chapters.forEach(function (c) {
        c.paragraphs.forEach(function (p) {
          segments.push({ id: 'c' + c.chapter + '.' + p.paragraph, chapter: c.chapter, chapterTitle: c.title, paragraph: p.paragraph, text: p.text });
        });
      });
      return {
        format: 'epub', title: r.title || '', segments: segments, quality: r.quality, locator: 'chapter',
        chapters: r.chapters.length,
        dropped: (r.quality && r.quality.dropped) || null,
        refused: r.refused || null
      };
    }
    if (fmt === 'txt') {
      /* نص عادي: فقرة لكل بلوك مفصول بسطر فاضي، ولو النص كله بلوك واحد بنقسمه سطور.
         مفيش تحليل لغوي هنا — النص بيتقري زي ما هو، والبوابة هي اللي بتحكم عليه. */
      const raw = fs.readFileSync(filePath, 'utf8').replace(/\r\n?/g, '\n');
      const blocks = raw.split(/\n\s*\n+/).map(function (t) { return t.trim(); }).filter(Boolean);
      const parts = blocks.length > 1 ? blocks : raw.split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
      const segments = parts.map(function (t, i) {
        return { id: 't' + (i + 1), paragraph: i + 1, text: t.replace(/\s+/g, ' ') };
      });
      return { format: 'txt', title: '', segments: segments, quality: { usable: true, ok: true, refusedPages: [] }, locator: 'paragraph' };
    }
    const r = pdf.extract(filePath);
    const segments = [];
    /* الصفحة اللي طبقتها مش موثوقة مابتتحولش لمقاطع: الباقي بيفضل مقتبس، والصفحات
       المرفوضة بتتسجل بأرقامها عشان تقال للمستخدم. */
    r.pages.filter(function (p) { return p.ok !== false; }).forEach(function (p) {
      /* كل صفحة بتتقسم مقاطع: السطر سطر مش مفيد للبوابة، والمقطع الطويل بيتقسم */
      const lines = p.lines || [];
      let buf = [];
      let idx = 0;
      const flush = function () {
        const text = buf.join(' ').replace(/\s+/g, ' ').trim();
        buf = [];
        if (!text) return;
        idx++;
        segments.push({ id: 'p' + p.page + '.' + idx, page: p.page, paragraph: idx, text: text });
      };
      lines.forEach(function (l) {
        buf.push(l);
        if (buf.join(' ').length > 320) flush();
      });
      flush();
    });
    return {
      format: 'pdf', title: '', segments: segments, quality: r.quality, locator: 'page',
      pages: r.pages.length,
      refusedPages: (r.quality && r.quality.refusedPages) || []
    };
  }

  /* سقف القرص: الكتب بتتحسب زي الفيديو، مش أقل. قبل أي تنزيل بنقيس المجلد كله. */
  function diskMb(dir) {
    let total = 0;
    const walk = function (d) {
      let list = [];
      try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
      list.forEach(function (e) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else { try { total += fs.statSync(p).size; } catch (err) {} }
      });
    };
    walk(dir);
    return Math.round(total / 1048576);
  }

  function capCheck(maxMb) {
    const used = diskMb(path.join(root, 'media'));
    const max = maxMb || Number(process.env.MARSAD_DISK_MAX_MB || 4000);
    return { ok: used <= max, usedMb: used, maxMb: max, why: used > max ? ('القرص وصل ' + used + ' ميجا من ' + max + ' — وقفت تنزيل كتب جديدة') : '' };
  }

  /* ضخّ الكتب للطابور: بيتوقف تمامًا لما القرص يوصل السقف، والكتاب بيتحط 'capped' مش 'waiting'
     — عشان الضخّ مايعيدش يحطه في الطابور في كل دورة (ده كان بيعمل حلقة بتضيف آلاف الشغلانات). */
  function enqueueWaiting(store, options) {
    const o = options || {};
    const batch = o.batch || Number(process.env.MARSAD_BOOKS_BATCH || 2);
    const disk = capCheck(o.maxMb);
    if (!disk.ok) {
      const waitingBooks = waiting(1000);
      waitingBooks.slice(0, 200).forEach(function (w) { markBook(w.book.url, { state: 'capped', reason: disk.why }); });
      return { added: 0, capped: true, reason: disk.why, usedMb: disk.usedMb };
    }
    /* المساحة رجعت: الكتب اللي وقفت عند السقف ترجع «مستنية» عشان الشغل يكمّل */
    status().forEach(function (c) {
      (c.books || []).forEach(function (b) { if (b.state === 'capped') markBook(b.url, { state: 'waiting', reason: '' }); });
    });
    const list = waiting(batch);
    const jobs = [];
    list.forEach(function (w) {
      const job = store.addJob({ kind: 'book', source: '', sourceUrl: w.book.url, format: w.book.format, title: w.book.title, catalogue: w.catalogue });
      markBook(w.book.url, { state: 'queued', jobId: job.id });
      jobs.push(job.id);
    });
    return { added: jobs.length, capped: false, jobs: jobs };
  }

  return {
    discover: discover, register: register, waiting: waiting, markBook: markBook, status: status, diskMb: diskMb, capCheck: capCheck, enqueueWaiting: enqueueWaiting,
    fetchBook: fetchBook, readFile: readFile, file: file,
    _internals: { bookLinks: bookLinks, pageLinks: pageLinks, loginWall: loginWall }
  };
}

module.exports = { createBooks: createBooks, isBookUrl: isBookUrl, formatOf: formatOf, looksSingleBook: looksSingleBook, BOOK_EXT: BOOK_EXT, UNCATEGORIZED: UNCATEGORIZED, scanBookFolder: scanBookFolder, copyLocalBook: copyLocalBook, statusWhy: statusWhy, catalogueOutcome: catalogueOutcome };

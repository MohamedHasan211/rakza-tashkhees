/* مرصد — فحص طبقة النص في الـPDF من جوه الخط نفسه، مش من الكلمات.
   ليه: pdftotext بيرجّع كلمات صح في الغالب، بس فيه عيب في الملف بيخلي الاقتباس يطلع بحرفين مكان بعض:
   لو الخط بيرسم «لا» كشكل واحد (ligature) ومكتوب في خريطة الحروف إنه حرفين، poppler بيقلب السطر
   العربي حرف-بحرف، فالحرفين بيتقلبوا كمان: «لازم» تطلع «الزم». الحرفين نفس الحروف، والكلمة مش كلمة.
   ده مش حاجة نصلحها بقاعدة على النص (دي تخمين)، هي عيب في بيانات الخط: بنقرا خريطة ToUnicode
   وكودات الحروف اللي اتستخدمت فعلاً في الصفحة، وبنقول للمستخدم إن الملف مش صالح للاقتباس وليه.

   المخرج: { unreliable, why, fonts:[{name, arabic, entries, drawn, ligature, unmapped, share}], parsed } */
'use strict';
const fs = require('fs');
const zlib = require('zlib');

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
/* أي عتبة هنا على بيانات الخط، مش على الكلمات: خط عربي فيه أكتر من خُمس الحروف المستخدمة
   من غير مقابل في خريطة ToUnicode = طبقة نص ناقصة، والاستخراج بيسدّ الفراغ بتخمين. */
const UNMAPPED_LIMIT = 0.2;

/* سقف على فك الضغط: ملف PDF متحمّل من النت ممكن يكون قنبلة deflate. لو عدّى السقف
   بنقول إننا ماقدرناش نفحصه، ومابنوقعش العامل. */
const MAX_INFLATE = 24 * 1024 * 1024;
function inflate(raw, dict) {
  if (!/FlateDecode/.test(dict)) return raw;
  try { return zlib.inflateSync(raw, { maxOutputLength: MAX_INFLATE }); } catch (e) {
    try { return zlib.inflateSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: MAX_INFLATE }); } catch (e2) { return null; }
  }
}

function objects(buf) {
  const s = buf.toString('latin1');
  const out = [];
  const re = /(\d+)\s+0\s+obj([\s\S]*?)endobj/g;
  let m;
  while ((m = re.exec(s))) {
    const body = m[2];
    let stream = null;
    const sm = /stream\r?\n([\s\S]*?)\r?\nendstream/.exec(body);
    if (sm) {
      const raw = Buffer.from(sm[1], 'latin1');
      if (raw.length <= 8 * 1024 * 1024) stream = inflate(raw, body);
    }
    out.push({ num: +m[1], body: body, stream: stream });
  }
  return out.concat(objectStreams(out));
}

/* بعض البرامج (LibreOffice) بتحط قاموس الخطوط جوه object stream مضغوط. بنفكّه
   عشان نعرف أي اسم خط (/F2) بيروح لأنه أوبجكت. */
function objectStreams(objs) {
  const inner = [];
  objs.forEach(function (o) {
    if (!/\/Type\s*\/ObjStm/.test(o.body) || !o.stream) return;
    const n = /\/N\s+(\d+)/.exec(o.body);
    const first = /\/First\s+(\d+)/.exec(o.body);
    if (!n || !first) return;
    const text = o.stream.toString('latin1');
    const head = text.slice(0, +first[1]).trim().split(/\s+/);
    for (let i = 0; i + 1 < head.length && i < +n[1] * 2; i += 2) {
      const num = +head[i];
      const off = +head[i + 1];
      const nextOff = (i + 3 < head.length) ? +head[i + 3] : text.length - +first[1];
      const body = text.slice(+first[1] + off, +first[1] + (nextOff || 0));
      if (body) inner.push({ num: num, body: body, stream: null, inner: true });
    }
  });
  return inner;
}

function hexToStr(hex) {
  const b = Buffer.from(hex.length % 4 ? hex.padStart(Math.ceil(hex.length / 4) * 4, '0') : hex, 'hex');
  let out = '';
  for (let i = 0; i + 1 < b.length; i += 2) out += String.fromCharCode(b.readUInt16BE(i));
  return out;
}

function parseCMap(text) {
  const map = new Map();
  const multi = [];
  let m;
  const bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
  while ((m = bfchar.exec(text))) {
    const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let p;
    while ((p = re.exec(m[1]))) {
      const str = hexToStr(p[2]);
      if (!str) continue;
      map.set(parseInt(p[1], 16), str);
        if ([...str].length > 1 && AR.test(str)) multi.push(parseInt(p[1], 16));
    }
  }
  const bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrange.exec(text))) {
    const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([\s\S]*?)\])/g;
    let p;
    while ((p = re.exec(m[1]))) {
      const lo = parseInt(p[1], 16);
      const hi = parseInt(p[2], 16);
      if (hi < lo || hi - lo > 70000) continue;
      if (p[3]) {
        const base = hexToStr(p[3]);
        const cp = base.codePointAt(0) || 0;
        for (let c = lo; c <= hi; c++) map.set(c, String.fromCodePoint(cp + (c - lo)));
      } else if (p[4]) {
        const items = [];
        const rr = /<([0-9A-Fa-f]+)>/g;
        let q;
        while ((q = rr.exec(p[4]))) items.push(hexToStr(q[1]));
        for (let i = 0; i < items.length && lo + i <= hi; i++) {
          map.set(lo + i, items[i]);
          if ([...items[i]].length > 1 && AR.test(items[i])) multi.push(lo + i);
        }
      }
    }
  }
  return { map: map, multi: multi };
}

/* أسماء الخطوط اللي الصفحة بتناديها (/F1 ...) وأرقام الأوبجكتس بتاعتها */
function fontNames(objs) {
  const names = new Map();
  const byNum = new Map();
  objs.forEach(function (o) { byNum.set(o.num, o); });
  const add = function (dict) {
    const re = /\/([A-Za-z0-9#+._-]+)\s+(\d+)\s+0\s+R/g;
    let p;
    while ((p = re.exec(dict))) {
      const list = names.get(p[1]) || [];
      if (list.indexOf(+p[2]) < 0) list.push(+p[2]);
      names.set(p[1], list);
    }
  };
  objs.forEach(function (o) {
    /* قاموس الخطوط ممكن يكون مباشر: /Font<</F1 9 0 R>> */
    const m = /\/Font\s*<<([\s\S]*?)>>/.exec(o.body);
    if (m) add(m[1]);
    /* أو أوبجكت لوحده (LibreOffice): /Resources<</Font 20 0 R>> */
    const ind = /\/Font\s+(\d+)\s+0\s+R/.exec(o.body);
    if (ind) {
      const target = byNum.get(+ind[1]);
      if (target) add(target.body);
    }
  });
  return names;
}

/* أي خط بيستخدمه كل صفحة: بنقرا /Resources ثم /Font (مباشر أو بالرقم) */
/* قاموس متداخل: /Font<</F4 4 0 R>> جوّه /Resources<</ExtGState<</G3 3 0 R>>/Font<<...>>>> —
   تعبير عادي بيقف عند أول >> جوه قاموس تاني، فبنعدّ الأقواس. */
function dictAfter(body, key) {
  const re = new RegExp('/' + key + '\\s*<<');
  const m = re.exec(body);
  if (!m) return '';
  const start = m.index + m[0].length - 2;
  let depth = 0;
  for (let k = start; k < body.length - 1; k++) {
    if (body[k] === '<' && body[k + 1] === '<') { depth++; k++; continue; }
    if (body[k] === '>' && body[k + 1] === '>') { depth--; k++; if (depth === 0) return body.slice(start, k + 1); continue; }
  }
  return '';
}

function pageFonts(objs) {
  const byNum = new Map();
  objs.forEach(function (o) { byNum.set(o.num, o); });
  const refBody = function (body, key) {
    const ref = new RegExp('/' + key + '\\s+(\\d+)\\s+0\\s+R').exec(body);
    if (ref) { const t = byNum.get(+ref[1]); return t ? t.body : ''; }
    return body;
  };
  const pages = [];
  objs.forEach(function (o) {
    if (!/\/Type\s*\/Page[^s]/.test(o.body)) return;
    const res = refBody(o.body, 'Resources');
    const fontRef = res ? refBody(res, 'Font') : '';
    const dict = fontRef ? (dictAfter(fontRef, 'Font') || fontRef) : '';
    const nums = [];
    if (dict) {
      const re = /\/([A-Za-z0-9#+._-]+)\s+(\d+)\s+0\s+R/g;
      let p;
      while ((p = re.exec(dict))) nums.push(+p[2]);
    }
    /* الخطوط جوّه /XObject: الترويسة والعلامة المائية والصفحة المستوردة بتحط خطها في
       /Resources بتاع الـForm XObject، فالصفحة نفسها مابيبانش إنها بتستخدمه. */
    const collectXFonts = function (resBody, depth) {
      if (depth > 4 || !resBody) return;
      /* /XObject ممكن يكون قاموس جوّه الموارد، أو أوبجكت لوحده */
      const inline = dictAfter(resBody, 'XObject');
      const xo = inline || refBody(resBody, 'XObject');
      if (!xo) return;
      const re = /(\d+)\s+0\s+R/g;
      let q;
      while ((q = re.exec(xo))) {
        const x = byNum.get(+q[1]);
        if (!x || !/\/Subtype\s*\/Form/.test(x.body)) continue;
        const xres = refBody(x.body, 'Resources');
        if (!xres) continue;
        const xfont = refBody(xres, 'Font');
        const xdict = xfont ? (dictAfter(xfont, 'Font') || xfont) : '';
        const re2 = /\/([A-Za-z0-9#+._-]+)\s+(\d+)\s+0\s+R/g;
        let r2;
        while ((r2 = re2.exec(xdict))) if (nums.indexOf(+r2[2]) < 0) nums.push(+r2[2]);
        collectXFonts(xres, depth + 1);
      }
    };
    collectXFonts(res, 0);

    /* محتوى الصفحة: /Contents N 0 R أو مصفوفة */
    const streams = [];
    const cm = /\/Contents\s*(\[[^\]]*\]|\d+\s+0\s+R)/.exec(o.body);
    if (cm) {
      const re2 = /(\d+)\s+0\s+R/g;
      let q;
      while ((q = re2.exec(cm[1]))) {
        const st = byNum.get(+q[1]);
        if (st && st.stream) streams.push(st.stream.toString('latin1'));
      }
    }
    pages.push({ fonts: nums, streams: streams });
  });
  return pages;
}

function isArabicMap(map) {
  let hit = false;
  map.forEach(function (str) { if (AR.test(str)) hit = true; });
  return hit;
}

function check(file) {
  const res = { parsed: false, unreliable: false, why: '', fonts: [] };
  let buf;
  try { buf = fs.readFileSync(file); } catch (e) { return res; }
  const objs = objects(buf);
  if (!objs.length) return res;
  const byNum = new Map();
  objs.forEach(function (o) { byNum.set(o.num, o); });

  /* خطوط: الخريطة + النوع */
  const fonts = new Map();
  objs.forEach(function (o) {
    const tu = /\/ToUnicode\s+(\d+)\s+0\s+R/.exec(o.body);
    if (!tu) return;
    const tuObj = byNum.get(+tu[1]);
    if (!tuObj || !tuObj.stream) return;
    const base = /\/BaseFont\s*\/([#A-Za-z0-9+._-]+)/.exec(o.body);
    const name = base ? base[1].replace(/#([0-9A-Fa-f]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }) : ('font-' + o.num);
    const cm = parseCMap(tuObj.stream.toString('latin1'));
    const cid = /\/Subtype\s*\/Type0/.test(o.body) || /\/Identity-[HV]/.test(o.body);
    fonts.set(o.num, { num: o.num, name: name, cid: cid, map: cm.map, multi: cm.multi, arabic: isArabicMap(cm.map) || /arabic/i.test(name) });
  });
  if (!fonts.size) return res;
  res.parsed = true;

  /* الكودات اللي اتستخدمت فعلاً في الصفحات */
  const names = fontNames(objs);
  const drawn = new Map();
  objs.forEach(function (o) {
    if (!o.stream || !/BT/.test(o.stream.toString('latin1'))) return;
    const text = o.stream.toString('latin1');
    if (!/(Tj|TJ)/.test(text)) return;
    const parts = text.split(/\/([A-Za-z0-9#+._-]+)\s+[\d.-]+\s+Tf/);
    for (let i = 1; i < parts.length; i += 2) {
      const seg = parts[i + 1] || '';
      const hexes = seg.match(/<([0-9A-Fa-f\s]+)>/g) || [];
      const codes = [];
      hexes.forEach(function (h) {
        const body = h.slice(1, -1).replace(/\s+/g, '');
        if (body.length < 2) return;
        codes.push(body);
      });
      if (!codes.length) continue;
      const cands = (names.get(parts[i]) || []).filter(function (n) { return fonts.has(n); });
      if (!cands.length) continue;
      /* لو الاسم بيروح لأكتر من خط، نختار اللي خريطته بتغطي أكتر كودات */
      let best = cands[0];
      let bestHit = -1;
      cands.forEach(function (n) {
        const f = fonts.get(n);
        const width = f.cid ? 4 : 2;
        let hit = 0;
        codes.forEach(function (hex) {
          for (let k = 0; k + width <= hex.length; k += width) {
            if (f.map.has(parseInt(hex.slice(k, k + width), 16))) hit++;
          }
        });
        if (hit > bestHit) { bestHit = hit; best = n; }
      });
      const f = fonts.get(best);
      const width = f.cid ? 4 : 2;
      const set = drawn.get(best) || new Set();
      codes.forEach(function (hex) {
        for (let k = 0; k + width <= hex.length; k += width) set.add(parseInt(hex.slice(k, k + width), 16));
      });
      drawn.set(best, set);
    }
  });

  const bad = [];
  fonts.forEach(function (f) {
    if (!f.arabic) return;
    const used = drawn.get(f.num);
    const codes = used ? Array.from(used) : [];
    const ligature = codes.filter(function (c) { return f.multi.indexOf(c) >= 0; }).length;
    const unmapped = codes.filter(function (c) { return !f.map.has(c); }).length;
    const share = codes.length ? unmapped / codes.length : 0;
    const target = (codes.map(function (c) { return f.map.get(c); }).filter(function (v) { return v && [...v].length > 1 && AR.test(v); })[0]) || '';
    const row = {
      name: f.name, arabic: true, entries: f.map.size, drawn: codes.length,
      ligature: ligature, unmapped: unmapped, share: Math.round(share * 1000) / 1000
    };
    res.fonts.push(row);
    /* الحكم على «لا» بس. الحروف اللي مالهاش مقابل في الخريطة مش حكم: ملفات ويكيبيديا
       فيها ٢٥٪ منها وبتتقرا صح، فلو رفضناها هنرفض كتب سليمة. */
    if (ligature > 0) bad.push({ num: f.num, font: f.name, kind: 'ligature', n: ligature, drawn: codes.length, target: target,
      codes: codes.filter(function (c) { const v = f.map.get(c); return v && [...v].length > 1 && AR.test(v); }),
      why: 'الخط ' + f.name + ' بيرسم حرف واحد على إنه «' + target + '» (' + ligature + ' شكل من ' + codes.length + ' مستخدم)، وقارئ الـPDF بيقلب السطر العربي حرف-بحرف فترتيب الحروف بيتقلب' });
  });

  if (!bad.length) return res;
  res.unreliable = true;
  /* الصفحة بتترفض لو هي بنفسها بترسم الشكل البايب — مش لمجرد إن الخط مستخدم فيها.
     كده كتاب ٣٠٠ صفحة فيه شكل بايب واحد بيترفض منه صفحة واحدة، مش الكتاب كله. */
  const pg = pageFonts(objs);
  const claimed = {};
  res.pageTargets = [];
  res.pages = pg.map(function (page) {
    const hits = [];
    const targets = [];
    bad.forEach(function (b) {
      if (page.fonts.indexOf(b.num) < 0) return;
      const f = fonts.get(b.num);
      const width = f.cid ? 4 : 2;
      const codes = b.codes || [];
      const draws = page.streams.some(function (txt) {
        const hexes = txt.match(/<([0-9A-Fa-f\s]+)>/g) || [];
        return hexes.some(function (h) {
          const body = h.slice(1, -1).replace(/\s+/g, '');
          for (let k = 0; k + width <= body.length; k += width) {
            if (codes.indexOf(parseInt(body.slice(k, k + width), 16)) >= 0) return true;
          }
          return false;
        });
      });
      if (draws) { hits.push(b.why); claimed[b.num] = true; if (b.target) targets.push(b.target); }
    });
    res.pageTargets.push(targets[0] || '');
    return hits.join(' · ');
  });
  /* محتوى جوّه /XObject (ترويسة، علامة مائية، صفحة مستوردة) بيستخدم الخط من غير ما الصفحة
     تبان بترسمه. لو خط بايظ ومفيش صفحة ادّعت إنها بترسمه، بنرفض كل صفحة بتستخدمه —
     الحكم المتحفظ، مش إن الملف يعدّي وهو بيطلع «باهلل». */
  bad.forEach(function (b) {
    if (claimed[b.num]) return;
    pg.forEach(function (page, i) {
      if (page.fonts.indexOf(b.num) < 0) return;
      res.pages[i] = res.pages[i] ? (res.pages[i] + ' · ' + b.why) : b.why;
      if (!res.pageTargets[i] && b.target) res.pageTargets[i] = b.target;
    });
  });
  res.why = bad.map(function (b) { return b.why; }).join(' · ');
  res.target = (bad[0] && bad[0].target) || '';
  return res;
}

/* بصمة تانية للعيب نفسه، في النص المستخرج: «اا» ورا بعض جوه كلمة.
   لما «لا» (حرفين) تتقلب «ال» جوه سطر مقلوب، «الامر» تطلع «االمر» — ألفين ورا بعض.
   دي علامة على الملف مش تصحيح للنص: مابنعيدش ترتيب ولا بنغيّر حرف. */
function doubledAlef(text) {
  const hits = String(text).match(/[\u0621-\u064A]*\u0627\u0627[\u0621-\u064A]*/g) || [];
  const samples = [];
  hits.forEach(function (w) { if (samples.indexOf(w) < 0 && samples.length < 3) samples.push(w); });
  return { count: hits.length, samples: samples };
}

module.exports = { check: check, parseCMap: parseCMap, doubledAlef: doubledAlef, UNMAPPED_LIMIT: UNMAPPED_LIMIT };

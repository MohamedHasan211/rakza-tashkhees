/* مرصد — قارئ PDF بلغة جافاسكريبت بس (مفيش أي مكتبة برّه، زي باقي البرنامج).
   اللي بيعمله: بيفك ضغط الستريمات (zlib المدمج)، بيقرا شجرة الصفحات، بيقرا الخطوط،
   وبيحوّل أكواد الحروف لحروف حقيقية من خريطة ToUnicode اللي جوّه الملف نفسه.
   القاعدة: النص العربي لازم يطلع عربي صح، ولو الطبقة النصية بايظة بنقول كده للكتاب ده —
   مابنطلّعش نص ملخبط ونعتبره محتوى. */
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const FORMS = require('./arabic-forms');

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const AR_G = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
const PRES_G = /[\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const PRESENTATION = /[\uFB50-\uFDFF\uFE70-\uFEFF]/;

/* ---------- قراءة الكائنات ---------- */
function latin1(buf) { return buf.toString('latin1'); }

function parseObjects(buf) {
  const s = latin1(buf);
  const objs = {};
  const re = /(?:^|[\r\n\s])(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const num = Number(m[1]);
    const start = m.index + m[0].length;
    let end = s.indexOf('endobj', start);
    if (end < 0) end = s.length;
    const body = s.slice(start, end);
    objs[num] = { num: num, body: body, offset: start };
  }
  return objs;
}

function streamOf(buf, obj, s) {
  const b = obj.body;
  const i = b.indexOf('stream');
  if (i < 0) return null;
  let start = obj.offset + i + 6;
  if (s[start] === '\r') start++;
  if (s[start] === '\n') start++;
  let end = s.indexOf('endstream', start);
  if (end < 0) return null;
  let data = buf.slice(start, end);
  /* سطر جديد زيادة قبل endstream مش جزء من البيانات */
  if (data.length >= 2 && data[data.length - 2] === 0x0d && data[data.length - 1] === 0x0a) data = data.slice(0, -2);
  else if (data.length >= 1 && (data[data.length - 1] === 0x0a || data[data.length - 1] === 0x0d)) data = data.slice(0, -1);
  const dict = b.slice(0, i);
  return { data: data, dict: dict };
}

function filterNames(dict) {
  const m = dict.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/);
  if (!m) return [];
  return (m[1].match(/\/\w+/g) || []).map(function (x) { return x.slice(1); });
}

function decodeStream(stream) {
  if (!stream) return Buffer.alloc(0);
  const filters = filterNames(stream.dict);
  let data = stream.data;
  filters.forEach(function (f) {
    if (f === 'FlateDecode' || f === 'Fl') {
      try { data = zlib.inflateSync(data); }
      catch (e) { try { data = zlib.inflateRawSync(data); } catch (e2) { data = Buffer.alloc(0); } }
    } else if (f === 'ASCIIHexDecode' || f === 'AHx') {
      const hex = data.toString('latin1').replace(/[^0-9A-Fa-f]/g, '');
      data = Buffer.from(hex.length % 2 ? hex + '0' : hex, 'hex');
    } else if (f === 'ASCII85Decode' || f === 'A85') {
      data = ascii85(data.toString('latin1'));
    } else if (f === 'LZWDecode') {
      data = lzw(data);
    }
  });
  return data;
}

function ascii85(txt) {
  const s = String(txt).replace(/^<~|~>$/g, '').replace(/\s+/g, '');
  const out = [];
  let group = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'z' && !group.length) { out.push(0, 0, 0, 0); continue; }
    const v = s.charCodeAt(i) - 33;
    if (v < 0 || v > 84) continue;
    group.push(v);
    if (group.length === 5) {
      let n = 0;
      group.forEach(function (g) { n = n * 85 + g; });
      out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      group = [];
    }
  }
  if (group.length) {
    while (group.length < 5) group.push(84);
    let n = 0;
    group.forEach(function (g) { n = n * 85 + g; });
    const bytes = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    for (let i = 0; i < group.length - 1; i++) out.push(bytes[i]);
  }
  return Buffer.from(out);
}

/* LZW مش مستعمل كتير، بس لو ملف قديم استعمله بنفكّه بدل ما نقول «مش مقروء» */
function lzw(buf) {
  const out = [];
  let dict = [];
  const reset = function () { dict = []; for (let i = 0; i < 256; i++) dict.push([i]); dict.push(null, null); };
  reset();
  let bitPos = 0, codeLen = 9, prev = null;
  const totalBits = buf.length * 8;
  function readCode() {
    let v = 0;
    for (let i = 0; i < codeLen; i++) {
      const p = bitPos + i;
      if (p >= totalBits) return -1;
      const bit = (buf[p >> 3] >> (7 - (p & 7))) & 1;
      v = (v << 1) | bit;
    }
    bitPos += codeLen;
    return v;
  }
  for (;;) {
    const code = readCode();
    if (code < 0 || code === 257) break;
    if (code === 256) { reset(); codeLen = 9; prev = null; continue; }
    let entry;
    if (code < dict.length && dict[code]) entry = dict[code];
    else if (prev) entry = prev.concat([prev[0]]);
    else break;
    entry.forEach(function (b) { out.push(b); });
    if (prev) dict.push(prev.concat([entry[0]]));
    prev = entry;
    if (dict.length + 1 >= (1 << codeLen) && codeLen < 12) codeLen++;
  }
  return Buffer.from(out);
}

/* كائنات مضغوطة جوه ObjStm — الملفات الحديثة بتحط الصفحات والخطوط جواها */
function expandObjectStreams(buf, objs, s) {
  Object.keys(objs).forEach(function (k) {
    const o = objs[k];
    if (!/\/Type\s*\/ObjStm/.test(o.body)) return;
    const st = streamOf(buf, o, s);
    if (!st) return;
    const data = decodeStream(st);
    const n = Number((o.body.match(/\/N\s+(\d+)/) || [])[1] || 0);
    const first = Number((o.body.match(/\/First\s+(\d+)/) || [])[1] || 0);
    if (!n || !first) return;
    const txt = data.toString('latin1');
    const nums = txt.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n; i++) {
      const num = nums[i * 2], off = nums[i * 2 + 1];
      if (!isFinite(num) || !isFinite(off)) continue;
      const from = first + off;
      const to = i + 1 < n ? first + nums[(i + 1) * 2 + 1] : txt.length;
      if (objs[num]) continue;
      objs[num] = { num: num, body: txt.slice(from, to), offset: -1 };
    }
  });
}

/* ---------- القواميس ---------- */
function dictRef(body, key) {
  const m = body.match(new RegExp('/' + key + '\\s+(\\d+)\\s+\\d+\\s+R'));
  return m ? Number(m[1]) : null;
}
function dictVal(body, key) {
  const m = body.match(new RegExp('/' + key + '\\s*([^\\/\\[\\]<>\\r\\n]+)'));
  return m ? m[1].trim() : null;
}
function refOf(str) {
  const m = String(str || '').match(/(\d+)\s+\d+\s+R/);
  return m ? Number(m[1]) : null;
}

function pagesInOrder(objs) {
  const order = [];
  const seen = {};
  let catalog = null;
  Object.keys(objs).forEach(function (k) {
    if (/\/Type\s*\/Catalog/.test(objs[k].body)) catalog = objs[k];
  });
  function walk(num) {
    if (!num || seen[num]) return;
    seen[num] = 1;
    const o = objs[num];
    if (!o) return;
    if (/\/Type\s*\/Pages/.test(o.body)) {
      const kids = o.body.match(/\/Kids\s*\[([^\]]*)\]/);
      if (kids) {
        (kids[1].match(/(\d+)\s+\d+\s+R/g) || []).forEach(function (r) { walk(refOf(r)); });
      }
    } else {
      order.push(num);
    }
  }
  if (catalog) {
    const root = dictRef(catalog.body, 'Pages');
    walk(root);
  }
  if (!order.length) {
    Object.keys(objs).map(Number).sort(function (a, b) { return a - b; }).forEach(function (num) {
      if (/\/Type\s*\/Page\b/.test(objs[num].body)) order.push(num);
    });
  }
  return order;
}

/* ---------- محتوى الصفحة ---------- */
function contentOf(buf, objs, s, pageObj) {
  const parts = [];
  const cRef = dictRef(pageObj.body, 'Contents');
  if (cRef) parts.push(cRef);
  const arr = pageObj.body.match(/\/Contents\s*\[([^\]]*)\]/);
  if (arr) (arr[1].match(/(\d+)\s+\d+\s+R/g) || []).forEach(function (r) { parts.push(refOf(r)); });
  let out = [];
  parts.forEach(function (num) {
    const o = objs[num];
    if (!o) return;
    const st = streamOf(buf, o, s);
    out.push(decodeStream(st).toString('latin1'));
  });
  return out.join('\n');
}

/* خريطة ToUnicode: أكواد الحروف → حروف حقيقية */
function parseCMap(txt) {
  const map = {};
  const s = String(txt || '');
  const bf = /beginbfchar([\s\S]*?)endbfchar/g;
  let m;
  while ((m = bf.exec(s))) {
    const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let p;
    while ((p = re.exec(m[1]))) {
      const src = parseInt(p[1], 16);
      map[src] = hexToStr(p[2]);
    }
  }
  const br = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = br.exec(s))) {
    const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g;
    let p;
    while ((p = re.exec(m[1]))) {
      const lo = parseInt(p[1], 16), hi = parseInt(p[2], 16);
      if (hi - lo > 65535) continue;
      if (p[4] !== undefined) {
        const base = parseInt(p[4], 16);
        const width = p[4].length / 2;
        for (let c = lo; c <= hi; c++) {
          map[c] = hexToStr((base + (c - lo)).toString(16).padStart(width * 2, '0'));
        }
      } else if (p[5] !== undefined) {
        const items = p[5].match(/<([0-9A-Fa-f]+)>/g) || [];
        items.forEach(function (h, i) { map[lo + i] = hexToStr(h.replace(/[<>]/g, '')); });
      }
    }
  }
  return map;
}

function hexToStr(hex) {
  let h = String(hex || '');
  if (h.length % 4 === 0 && h.length > 2) {
    /* UTF-16BE */
    let out = '';
    for (let i = 0; i < h.length; i += 4) out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
    return out;
  }
  let out = '';
  for (let i = 0; i < h.length; i += 2) out += String.fromCharCode(parseInt(h.slice(i, i + 2), 16));
  return out;
}

const CP1252 = { 0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8A: 'Š', 0x8B: '‹', 0x8C: 'Œ', 0x8E: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9A: 'š', 0x9B: '›', 0x9C: 'œ', 0x9E: 'ž', 0x9F: 'Ÿ' };

function fontInfo(buf, objs, s, fontNum) {
  const o = objs[fontNum];
  const info = { map: null, twoByte: false, arabic: false, name: '' };
  if (!o) return info;
  info.twoByte = /\/Subtype\s*\/Type0/.test(o.body);
  const tu = dictRef(o.body, 'ToUnicode');
  if (tu && objs[tu]) {
    info.map = parseCMap(decodeStream(streamOf(buf, objs[tu], s)).toString('latin1'));
    const keys = Object.keys(info.map);
    info.arabic = keys.some(function (k) { return AR.test(info.map[k]); });
  }
  const bf = dictVal(o.body, 'BaseFont');
  info.name = bf || '';
  return info;
}

/* قاموس متداخل: بنعد الأقواس بدل ما نمسك أول >> (كان بيقطع قاموس الخطوط جوه Resources) */
function balancedDict(body, key) {
  const at = body.search(new RegExp('/' + key + '\\b'));
  if (at < 0) return null;
  let i = body.indexOf('<<', at);
  const ref = body.slice(at, at + 60).match(/\/\w+\s+(\d+)\s+\d+\s+R/);
  if (ref && ref.index === 0 && (i < 0 || at + ref[0].length < i)) return { ref: Number(ref[1]) };
  if (i < 0) return null;
  let depth = 0;
  for (let p = i; p < body.length - 1; p++) {
    if (body[p] === '<' && body[p + 1] === '<') { depth++; p++; continue; }
    if (body[p] === '>' && body[p + 1] === '>') { depth--; p++; if (!depth) return { body: body.slice(i + 2, p - 1) }; }
  }
  return null;
}

function pageFonts(buf, objs, s, pageObj) {
  const fonts = {};
  const res = balancedDict(pageObj.body, 'Resources');
  let resBody = null;
  if (res && res.ref && objs[res.ref]) resBody = objs[res.ref].body;
  else if (res && res.body !== undefined) resBody = res.body;
  if (!resBody) return fonts;
  const f = balancedDict(resBody, 'Font');
  let fBody = null;
  if (f && f.ref && objs[f.ref]) fBody = objs[f.ref].body;
  else if (f && f.body !== undefined) fBody = f.body;
  if (!fBody) return fonts;
  const re = /\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+\d+\s+R/g;
  let m;
  while ((m = re.exec(fBody))) fonts[m[1]] = Number(m[2]);
  return fonts;
}

/* فكّ النص من المحتوى: كل عملية عرض نص بتتسجل بموضعها (x,y) وحجمها،
   وبعدين السطور بتتبني من المواضع — مش من ترتيب الأوامر. ده اللي بيخلّي العربي
   (اللي بيتكتب من اليمين) يطلع بكلمات مش حروف متناثرة. */
function extractFromContent(content, fonts) {
  const runs = [];
  const stats = { glyphs: 0, unmapped: 0, presentation: 0, arabic: 0, arabicFont: false };
  const stack = [];
  let font = null;
  let size = 12;
  let leading = 14;
  let tm = { x: 0, y: 0 };
  let lm = { x: 0, y: 0 };
  const txt = content;
  let i = 0;

  function currentFont() { return font || { map: null, twoByte: false }; }
  function decode(str) {
    const f = currentFont();
    let res = '';
    if (f.map) {
      const step = f.twoByte ? 2 : 1;
      for (let p = 0; p < str.length; p += step) {
        const code = step === 2 ? (str.charCodeAt(p) << 8) | str.charCodeAt(p + 1) : str.charCodeAt(p);
        stats.glyphs++;
        const ch = f.map[code];
        if (ch === undefined) { stats.unmapped++; res += ''; }
        else res += ch;
      }
    } else {
      for (let p = 0; p < str.length; p++) {
        const c = str.charCodeAt(p);
        stats.glyphs++;
        res += CP1252[c] || String.fromCharCode(c);
      }
    }
    if (PRESENTATION.test(res)) {
      stats.presentation += (res.match(PRESENTATION) || []).length;
      res = res.replace(/[\uFB50-\uFDFF\uFE70-\uFEFF]/g, function (ch) { return FORMS[ch.charCodeAt(0)] || ch; });
    }
    stats.arabic += (res.match(AR) || []).length;
    return res;
  }
  function widthOf(str) { return String(str).length * size * 0.5; }
  function show(str) {
    const text = decode(str);
    if (!text) return;
    runs.push({ x: tm.x, y: tm.y, size: size, text: text, font: font ? font.name : '' });
    tm.x += widthOf(text);
  }
  function readString(at) {
    let depth = 0, p = at, out = '';
    for (; p < txt.length; p++) {
      const c = txt[p];
      if (c === '\\') {
        const n = txt[p + 1];
        const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
        if (n in map) { out += map[n]; p++; continue; }
        const oct = txt.slice(p + 1, p + 4).match(/^[0-7]{1,3}/);
        if (oct) { out += String.fromCharCode(parseInt(oct[0], 8)); p += oct[0].length; continue; }
        continue;
      }
      if (c === '(') { depth++; if (depth === 1) continue; }
      if (c === ')') { depth--; if (depth === 0) { p++; break; } }
      out += c;
    }
    return { value: out, next: p };
  }
  function readHex(at) {
    let p = at + 1, out = '';
    while (p < txt.length && txt[p] !== '>') { out += txt[p]; p++; }
    out = out.replace(/[^0-9A-Fa-f]/g, '');
    if (out.length % 2) out += '0';
    return { value: out.replace(/(..)/g, function (h) { return String.fromCharCode(parseInt(h, 16)); }), next: p + 1 };
  }
  function numsIn(list) { return list.filter(function (x) { return x.t === 'num'; }).map(function (x) { return x.v; }); }

  while (i < txt.length) {
    const c = txt[i];
    if (c === '%') { while (i < txt.length && txt[i] !== '\n') i++; continue; }
    if (c === '(') { const r = readString(i); stack.push({ t: 'str', v: r.value }); i = r.next; continue; }
    if (c === '<' && txt[i + 1] !== '<') { const r = readHex(i); stack.push({ t: 'str', v: r.value }); i = r.next; continue; }
    if (c === '[' || c === ']' || c === '<' || c === '>') { stack.push({ t: c }); i++; continue; }
    if (c === '/') {
      let p = i + 1, name = '';
      while (p < txt.length && /[^\s\/\[\]<>()]/.test(txt[p])) { name += txt[p]; p++; }
      stack.push({ t: 'name', v: name });
      i = p;
      continue;
    }
    const numMatch = txt.slice(i).match(/^[-+]?\d*\.?\d+/);
    if (numMatch) { stack.push({ t: 'num', v: parseFloat(numMatch[0]) }); i += numMatch[0].length; continue; }
    const opMatch = txt.slice(i).match(/^[A-Za-z'"*]+/);
    if (opMatch) {
      const op = opMatch[0];
      i += op.length;
      const nums = numsIn(stack);
      if (op === 'Tf') {
        const nm = stack.filter(function (x) { return x.t === 'name'; }).pop();
        if (nums.length) size = Math.abs(nums[nums.length - 1]) || size;
        font = nm ? (fontInfoCache[nm.v] || null) : null;
        if (font && font.arabic) stats.arabicFont = true;
      } else if (op === 'TL') {
        if (nums.length) leading = Math.abs(nums[nums.length - 1]);
      } else if (op === 'Tm') {
        if (nums.length >= 6) { lm = { x: nums[4], y: nums[5] }; tm = { x: lm.x, y: lm.y }; }
      } else if (op === 'Td' || op === 'TD') {
        if (nums.length >= 2) {
          lm = { x: lm.x + nums[0], y: lm.y + nums[1] };
          tm = { x: lm.x, y: lm.y };
        }
      } else if (op === 'T*') {
        lm = { x: lm.x, y: lm.y - leading };
        tm = { x: lm.x, y: lm.y };
      } else if (op === 'Tj' || op === "'" || op === '"') {
        if (op !== 'Tj') { lm = { x: lm.x, y: lm.y - leading }; tm = { x: lm.x, y: lm.y }; }
        const str = stack.filter(function (x) { return x.t === 'str'; }).pop();
        if (str) show(str.v);
      } else if (op === 'TJ') {
        let depth = 0;
        for (let k = stack.length - 1; k >= 0; k--) {
          if (stack[k].t === '[') { depth = k; break; }
        }
        for (let k = depth + 1; k < stack.length; k++) {
          const x = stack[k];
          if (x.t === 'str') show(x.v);
          else if (x.t === 'num' && x.v <= -180) tm.x += size * 0.28;
        }
      }
      stack.length = 0;
      continue;
    }
    i++;
  }

  /* السطور من المواضع: نفس y = سطر، والفراغ بيتحسب من المسافة بين آخر حرف وأول اللي بعده */
  const sorted = runs.slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; });
  const lines = [];
  let cur = null;
  sorted.forEach(function (r) {
    const tol = Math.max(2, r.size * 0.45);
    if (!cur || Math.abs(cur.y - r.y) > tol) { cur = { y: r.y, size: r.size, items: [] }; lines.push(cur); }
    cur.items.push(r);
  });
  const out = lines.map(function (line) {
    const items = line.items.slice().sort(function (a, b) { return a.x - b.x; });
    let text = '';
    let endX = null;
    items.forEach(function (it) {
      if (endX !== null) {
        const gap = it.x - endX;
        if (gap > Math.max(1.5, it.size * 0.28)) text += ' ';
      }
      text += it.text;
      endX = it.x + widthOf(it.text);
    });
    return text.replace(/\s+/g, ' ').trim();
  }).filter(function (l) { return l; });
  return { lines: out, stats: stats };
}
let fontInfoCache = {};

/* ---------- اتجاه النص: العربي بيتكتب من اليمين، وكثير من ملفات PDF بتحفظه بالعكس ---------- */
/* كلمات عربية شايعة: بندقق بيها ترتيب السطر (منطقي ولا مرسوم بالعكس).
   مفيش قاموس كامل هنا — ده مقياس اتجاه، مش تصحيح لغوي. */
const FREQ = ('في من على عن الى إلى مع ان أن إن اللي التي الذي هو هي هم احنا انا انت كان كانت يكون تكون مش عشان ' +
  'علشان لكن كمان كده جدا قوي اوي أو او ثم بعد قبل كل بعض اي فين ازاي ايه ليه ده دي دول زي لما لو حاجة يعني ' +
  'لا نعم هذا هذه ذلك التي التى ما اذا إذا كان قد لم لن نفس غير بين حتى كيف متى أين لماذا عدد سكان الريف الحضر ' +
  'المجموع الذكور الإناث إجمالي نسبة معدل العام عام سنة سنوات شهر أشهر يوم أيام مليون ألف مليار نسمة تعداد ' +
  'المصدر مصادر بيانات حسب وفق بناء عليه كما أيضا أيضاً فقط أكثر أقل أكبر أصغر أول آخر جميع معظم بعض ' +
  'يمكن لا بد يجب سوف سيكون كانت هناك هنا الآن اليوم الأمس غدا بعد بين خلال حول ضد نحو منذ عند لدى').split(/\s+/);

function wordScore(s) {
  const words = String(s).split(/\s+/).filter(Boolean);
  let score = 0;
  words.forEach(function (w) {
    const clean = w.replace(/[^\u0621-\u064A]/g, '');
    if (!clean) return;
    if (FREQ.indexOf(clean) >= 0) score += 4;
    else if (/^ال[\u0621-\u064A]{2,}$/.test(clean)) score += 2;   // أداة تعريف في أول الكلمة = كلمة عربية سليمة
    else if (clean.length >= 3) score += 0.5;
  });
  return score;
}

/* تحويل سطر مرسوم من الشمال لليمين إلى ترتيب منطقي: الوحدات العربية بتتعكس،
   والأرقام والكلام اللاتيني بيفضل زي ما هو */
function visualToLogical(line) {
  const units = String(line).match(/[\u0600-\u06FF]+|[A-Za-z0-9]+|[^\s\u0600-\u06FFA-Za-z0-9]+|\s+/g) || [];
  const words = [];
  let cur = '';
  units.forEach(function (u) {
    if (/^\s+$/.test(u)) { if (cur) { words.push(cur); cur = ''; } return; }
    cur += u;
  });
  if (cur) words.push(cur);
  const fixed = words.map(function (w) {
    if (/^[A-Za-z0-9]+$/.test(w)) return w;
    const parts = w.match(/[\u0600-\u06FF]|[A-Za-z0-9]+|./g) || [];
    return parts.reverse().join('');
  });
  return fixed.reverse().join(' ');
}

/* الملف كله بيقول ترتيبه إيه: بنقيس السطور زي ما هي وبعد العكس، واللي كلماته عربية سليمة أكتر بيكسب.
   مفيش تخمين لسطر لوحده — سطر فيه أرقام وعربي مع بعض بيتعكس كوحدة واحدة. */
function chooseOrientation(lines) {
  let asIs = 0, flipped = 0;
  lines.forEach(function (l) {
    if (!AR.test(l)) return;
    asIs += wordScore(l);
    flipped += wordScore(visualToLogical(l));
  });
  return { order: flipped > asIs * 1.15 + 3 ? 'visual' : 'logical', asIs: asIs, flipped: flipped };
}

function maybeFixDirection(line, order) {
  if (!AR.test(line)) return line;
  return order === 'visual' ? visualToLogical(line) : line;
}

/* ---------- الحكم على الطبقة النصية ---------- */
function assess(pages, stats) {
  const text = pages.map(function (p) { return p.text; }).join('\n');
  const arabicLetters = (text.match(AR_G) || []).length;
  const presentation = (text.match(PRES_G) || []).length;
  const latinLetters = (text.match(/[A-Za-z]/g) || []).length;
  const replacement = (text.match(/\uFFFD/g) || []).length;
  const unmappedRatio = stats.glyphs ? stats.unmapped / stats.glyphs : 0;
  const chars = text.replace(/\s/g, '').length;
  const why = [];
  if (!chars) why.push('مفيش نص مستخرج خالص');
  if (stats.glyphs > 40 && unmappedRatio > 0.2) why.push('أكواد الحروف في الملف مش مربوطة بحروف (' + Math.round(unmappedRatio * 100) + '٪ من الأكواد مش معروفة)');
  if (stats.arabicFont && arabicLetters === 0 && chars > 40) why.push('الخط عربي بس مفيش ولا حرف عربي في النص المستخرج');
  if (presentation > 20 && arabicLetters < presentation) why.push('النص كله أشكال حروف مرسومة مش حروف');
  /* كلام حقيقي = كلمات من ٣ حروف على الأقل. النص اللي طالع رموز مش كلمات بيتقال عليه بايظ. */
  const words = (text.match(/[\u0600-\u06FF]{3,}|[A-Za-z]{3,}/g) || []).length;
  const symbolRatio = chars ? (text.match(/[^\u0600-\u06FFA-Za-z0-9\s.,:;!?()\[\]«»\-—٪%\/'"٠-٩0-9]/g) || []).length / chars : 1;
  if (chars > 60 && words < Math.max(3, chars / 60)) why.push('النص المستخرج رموز مش كلمات (' + words + ' كلمة من ' + chars + ' حرف)');
  if (chars > 60 && symbolRatio > 0.35) why.push('أغلب النص رموز غريبة (' + Math.round(symbolRatio * 100) + '٪)');
  if (stats.arabicFont && arabicLetters === 0 && chars > 40) why.push('الخط عربي بس مفيش ولا حرف عربي في النص المستخرج');
  return {
    usable: why.length === 0,
    words: words,
    why: why.join(' · '),
    arabicLetters: arabicLetters,
    latinLetters: latinLetters,
    presentationForms: presentation,
    replacementChars: replacement,
    glyphs: stats.glyphs,
    unmappedRatio: Math.round(unmappedRatio * 1000) / 1000,
    chars: chars
  };
}

/* ---------- الواجهة ---------- */
function extract(file, opts) {
  opts = opts || {};
  const buf = fs.readFileSync(file);
  const s = latin1(buf);
  const objs = parseObjects(buf);
  expandObjectStreams(buf, objs, s);
  const order = pagesInOrder(objs);
  if (!order.length) {
    return { format: 'pdf', pages: [], quality: { usable: false, why: 'مفيش صفحات مقروءة في الملف', chars: 0 }, meta: { bytes: buf.length } };
  }
  const stats = { glyphs: 0, unmapped: 0, presentation: 0, arabic: 0, arabicFont: false };
  const pages = [];
  const allLines = [];
  order.forEach(function (num, idx) {
    const pageObj = objs[num];
    if (!pageObj) return;
    const fonts = pageFonts(buf, objs, s, pageObj);
    fontInfoCache = {};
    Object.keys(fonts).forEach(function (nm) { fontInfoCache[nm] = fontInfo(buf, objs, s, fonts[nm]); });
    const content = contentOf(buf, objs, s, pageObj);
    const got = extractFromContent(content, fonts);
    stats.glyphs += got.stats.glyphs;
    stats.unmapped += got.stats.unmapped;
    stats.presentation += got.stats.presentation;
    stats.arabic += got.stats.arabic;
    stats.arabicFont = stats.arabicFont || got.stats.arabicFont;
    const lines = got.lines.filter(function (l) { return l.trim(); });
    allLines.push.apply(allLines, lines);
    pages.push({ page: idx + 1, lines: lines, text: '' });
  });
  /* الاتجاه مرة واحدة للملف كله، وبعدين النص النهائي لكل صفحة */
  const orientation = chooseOrientation(allLines);
  pages.forEach(function (pg) {
    pg.lines = pg.lines.map(function (l) { return maybeFixDirection(l, orientation.order); });
    pg.text = pg.lines.join('\n');
  });
  const quality = assess(pages, stats);
  quality.textOrder = orientation.order;
  return {
    format: 'pdf', pages: pages, quality: quality,
    meta: { bytes: buf.length, pages: pages.length, producer: (objs[Object.keys(objs)[0]] || {}).body ? '' : '' }
  };
}

module.exports = { extract: extract, assess: assess, parseCMap: parseCMap, pageFonts: pageFonts, fontInfo: fontInfo, visualToLogical: visualToLogical, maybeFixDirection: maybeFixDirection, chooseOrientation: chooseOrientation, parseObjects: parseObjects };

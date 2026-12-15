/* مرصد — فكّ ملفات ZIP (اللي جواه EPUB) بجافاسكريبت بس.
   zlib المدمج بيفك الضغط، والباقي قراءة الفهرس المركزي — مفيش مكتبات برّه. */
'use strict';
const fs = require('fs');
const zlib = require('zlib');

function readZip(file) {
  const buf = fs.readFileSync(file);
  return readZipBuffer(buf);
}

function readZipBuffer(buf) {
  /* آخر علامة الفهرس المركزي: 0x06054b50 — بنلاقيها من الآخر */
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 65558; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('الملف مش ZIP صالح (مفيش فهرس مركزي)');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const rawSize = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.slice(off + 46, off + 46 + nameLen).toString('utf8');
    entries.push({ name: name, method: method, compSize: compSize, rawSize: rawSize, localOff: localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return {
    entries: entries,
    names: function () { return entries.map(function (e) { return e.name; }); },
    read: function (name) {
      const e = entries.filter(function (x) { return x.name === name; })[0];
      if (!e) return null;
      const lo = e.localOff;
      if (buf.readUInt32LE(lo) !== 0x04034b50) return null;
      const nameLen = buf.readUInt16LE(lo + 26);
      const extraLen = buf.readUInt16LE(lo + 28);
      const start = lo + 30 + nameLen + extraLen;
      const data = buf.slice(start, start + e.compSize);
      if (e.method === 0) return data;
      if (e.method === 8) return zlib.inflateRawSync(data);
      throw new Error('ضغط مش مدعوم في ZIP: ' + e.method);
    },
    readText: function (name) {
      const b = this.read(name);
      return b ? b.toString('utf8') : null;
    }
  };
}

module.exports = { readZip: readZip, readZipBuffer: readZipBuffer };

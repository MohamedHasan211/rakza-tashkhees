/* مرصد — انضباط الموارد: شغلانة واحدة في المرة، تراجع لو الجهاز مشغول، وسقف يومي.
   المبدأ: يبطّأ ويستنى، مايفشلش ومايرميش شغلانة. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const atomic = require('./atomic');

function cores() { return Math.max(1, os.cpus().length); }

function loadRatio() {
  const l = os.loadavg()[0] || 0;
  return l / cores();
}

/* مشغول = الحمل أعلى من ٧٠٪ من عدد الأنوية */
function busy(threshold) {
  const r = loadRatio();
  return { busy: r > (threshold || 0.7), ratio: +r.toFixed(2), load1: +os.loadavg()[0].toFixed(2), cores: cores() };
}

function usagePath(root) { return path.join(root, 'usage.json'); }

/* اليوم بتوقيت محمد المحلي، مش UTC — كان بيقفل السقف الساعة ٢ أو ٣ الفجر */
function today() {
  const d = new Date();
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function readUsage(root) {
  const r = atomic.readJsonBackup(usagePath(root), null);
  if (r.corrupt) {
    /* ملف مقطوع = مش معناها صفر استهلاك. بنحتفظ بالنسخة البايظة وبنسجّل قراءة محافظة. */
    return { day: today(), heavySeconds: 0, corrupt: true, backup: r.backup || '' };
  }
  const u = r.doc;
  if (!u || typeof u.heavySeconds !== 'number') return { day: today(), heavySeconds: 0 };
  return u;
}

function noteHeavy(root, seconds) {
  const u = readUsage(root);
  if (u.day !== today()) { u.day = today(); u.heavySeconds = 0; }
  u.heavySeconds += Math.max(0, Math.round(seconds));
  atomic.writeJson(usagePath(root), u);
  return u;
}

function capped(root, capMinutes) {
  const u = readUsage(root);
  const cap = (capMinutes || 180) * 60;
  if (u.day !== today()) return { capped: false, usedMinutes: 0, capMinutes: capMinutes || 180 };
  return { capped: u.heavySeconds >= cap, usedMinutes: Math.round(u.heavySeconds / 60), capMinutes: capMinutes || 180 };
}

module.exports = { busy, noteHeavy, capped, loadRatio, cores, readUsage };

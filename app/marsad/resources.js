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

/* السقف اليومي للشغل التقيل: ١٨ ساعة. محمد قال «خليه 18 ساعه في اليوم» (١٥ ديسمبر)،
   والسقف الافتراضي قبل كده كان ١٨٠ دقيقة. الرقم هنا مرة واحدة — worker.js بياخده
   من هنا، عشان مايبقاش فيه رقمين يتفرقوا مع الوقت. */
const DEFAULT_CAP_MINUTES = 1080;

function capMinutesOf(capMinutes) {
  return Number(capMinutes) > 0 ? Number(capMinutes) : DEFAULT_CAP_MINUTES;
}

function capped(root, capMinutes) {
  const cap0 = capMinutesOf(capMinutes);
  const u = readUsage(root);
  const cap = cap0 * 60;
  if (u.day !== today()) return { capped: false, usedMinutes: 0, capMinutes: cap0 };
  return { capped: u.heavySeconds >= cap, usedMinutes: Math.round(u.heavySeconds / 60), capMinutes: cap0 };
}

/* السقف بالكلام اللي محمد هيقراه في سبب توقف الشغلانة: ١٨ ساعة مش «1080 دقيقة» */
function hoursText(h) {
  if (h === 1) return 'ساعة';
  if (h === 2) return 'ساعتين';
  if (h >= 3 && h <= 10) return h + ' ساعات';
  return h + ' ساعة';
}

function capText(capMinutes) {
  const m = capMinutesOf(capMinutes);
  const h = Math.floor(m / 60), r = m % 60;
  if (!h) return m + ' دقيقة';
  if (!r) return hoursText(h);
  return hoursText(h) + ' و' + r + ' دقيقة';
}

/* السقف من ملف الدور، بيتقرا وقت السؤال مش وقت بداية العملية: محمد بيغيّر الرقم من
   الشاشة، ولو العامل قراه مرة عند البدء كان التغيير محتاج إعادة تشغيل (ومعاها موت
   شغلانة شغالة). ملف مقطوع أو رقم مش صالح بيرجّع الافتراضي بدل ما يوقع. */
function capMinutesFromRole(rolePath, fallback) {
  let m = fallback;
  if (rolePath) {
    try {
      const raw = JSON.parse(fs.readFileSync(rolePath, 'utf8'));
      if (Number(raw && raw.dailyCapMinutes) > 0) m = Number(raw.dailyCapMinutes);
    } catch (e) { /* ملف مش موجود أو مقطوع: الافتراضي */ }
  }
  return capMinutesOf(m);
}

module.exports = { busy, noteHeavy, capped, loadRatio, cores, readUsage, DEFAULT_CAP_MINUTES, capMinutesOf, capText, capMinutesFromRole };

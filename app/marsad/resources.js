/* مرصد — انضباط الموارد: شغلانة واحدة في المرة، تراجع لو الجهاز مشغول، وسقف يومي.
   المبدأ: يبطّأ ويستنى، مايفشلش ومايرميش شغلانة. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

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

function today() { return new Date().toISOString().slice(0, 10); }

function readUsage(root) {
  try { return JSON.parse(fs.readFileSync(usagePath(root), 'utf8')); } catch (e) { return { day: today(), heavySeconds: 0 }; }
}

function noteHeavy(root, seconds) {
  const u = readUsage(root);
  if (u.day !== today()) { u.day = today(); u.heavySeconds = 0; }
  u.heavySeconds += Math.max(0, Math.round(seconds));
  fs.writeFileSync(usagePath(root), JSON.stringify(u, null, 2));
  return u;
}

function capped(root, capMinutes) {
  const u = readUsage(root);
  const cap = (capMinutes || 180) * 60;
  if (u.day !== today()) return { capped: false, usedMinutes: 0, capMinutes: capMinutes || 180 };
  return { capped: u.heavySeconds >= cap, usedMinutes: Math.round(u.heavySeconds / 60), capMinutes: capMinutes || 180 };
}

module.exports = { busy, noteHeavy, capped, loadRatio, cores, readUsage };

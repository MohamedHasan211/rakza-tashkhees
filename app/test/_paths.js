/* _paths.js — بيدوّر على build/paths.js من مكانه هو (فوق لفوق)، مش بخطوة نسبية.
   الاختبارات في نسخة الريبو تحت app/test/ و build/ في الجذر، فـ'../build' مش هتوصل. */
'use strict';
const fs = require('fs');
const path = require('path');

function find(start) {
  let d = path.resolve(start);
  for (let i = 0; i < 12; i++) {
    const p = path.join(d, 'build', 'paths.js');
    if (fs.existsSync(p)) return require(p);
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  throw new Error('build/paths.js مش موجود فوق ' + start);
}

module.exports = find(__dirname);

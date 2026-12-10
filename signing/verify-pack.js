#!/usr/bin/env node
/* التحقق من الحزمة زي ما البرنامج بيعمل بالظبط: بصمة + توقيع.
   بيتشغّل في الـ workflow قبل التغليف، فلو الحزمة اتغيّرت من غير توقيع جديد البيلد بيفشل. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PUB_B64 = 'MCowBQYDK2VwAyEARO+NzCcvPTS+LcDPGfJclCmUcOP6RE5Mu6yhnpFdBXc=';
let P;
try { P = require('../build/paths'); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
const root = P.root;
const rulesPath = path.join(P.uiDir, 'rules.js');
const manPath = path.join(P.uiDir, 'pack.json');

const src = fs.readFileSync(rulesPath);
const text = src.toString('utf8');
const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
const sha = crypto.createHash('sha256').update(Buffer.from(text.replace(/\r\n/g, '\n'), 'utf8')).digest('hex');
const pub = crypto.createPublicKey({ key: Buffer.from(PUB_B64, 'base64'), format: 'der', type: 'spki' });

if (man.sha256 !== sha) {
  console.error('الحزمة اتغيّرت بعد التوقيع: البصمة في pack.json مش زي ملف القواعد. شغّل node signing/sign-pack.js');
  process.exit(1);
}
let ok = false;
try { ok = crypto.verify(null, Buffer.from(sha, 'hex'), pub, Buffer.from(man.signature, 'base64')); } catch (e) {}
if (!ok) { console.error('التوقيع مش صح على الحزمة'); process.exit(1); }
console.log('الحزمة سليمة وموقّعة: ' + man.version + ' · ' + man.rulesTotal + ' قاعدة');

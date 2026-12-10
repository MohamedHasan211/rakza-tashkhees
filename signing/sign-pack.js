#!/usr/bin/env node
/* توقيع حزمة القواعد.
   بيقرا ui/rules.js، بيحسب بصمة sha256، وبيكتب ui/pack.json موقّع بمفتاح الإصدار.
   المفتاح الخاص (signing/pack-key.json) مش بينزل مع البرنامج ولا بيتحط في المستودع.
   البرنامج معاه المفتاح العام بس، فبيقدر يتأكد إن الحزمة هي اللي خرجت من هنا. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const rulesPath = path.join(root, 'ui', 'rules.js');
const outPath = path.join(root, 'ui', 'pack.json');
const keyPath = path.join(__dirname, 'pack-key.json');
const logPath = path.join(__dirname, 'changelog.json');

const src = fs.readFileSync(rulesPath);
const text = src.toString('utf8');
const sha = crypto.createHash('sha256').update(Buffer.from(text.replace(/\r\n/g, '\n'), 'utf8')).digest('hex');

/* نشوف الحزمة بتشتغل فعلاً قبل ما نوقّعها */
const sandbox = { window: {} };
vm.runInNewContext(text, sandbox, { filename: 'rules.js' });
const R = sandbox.window.RakzaRules;
if (!R || !Array.isArray(R.RULES)) { console.error('rules.js مابيعرّفش RakzaRules'); process.exit(1); }

const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
const priv = crypto.createPrivateKey(key.privateKey);
const signature = crypto.sign(null, Buffer.from(sha, 'hex'), priv).toString('base64');

const changelog = JSON.parse(fs.readFileSync(logPath, 'utf8'));
if (!changelog.length) { console.error('changelog.json فاضي'); process.exit(1); }
const top = changelog[0];
if (top.version !== R.VERSION) {
  console.error('الإصدار في rules.js (' + R.VERSION + ') مش زي أول سطر في changelog (' + top.version + ')');
  process.exit(1);
}

const manifest = {
  version: R.VERSION,
  date: top.date,
  rulesTotal: R.RULES.length,
  pairsTotal: (R.PAIRS || []).length,
  confirmsTotal: (R.CONFIRMS || []).length,
  sha256: sha,
  alg: 'ed25519',
  keyId: 'rakza-pack-1',
  signature: signature,
  changelog: changelog
};
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n');
console.log('موقّعة: ' + manifest.version + ' · ' + manifest.rulesTotal + ' قاعدة · ' + sha.slice(0, 16) + '…');

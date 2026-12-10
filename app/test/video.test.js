/* video.test.js — منطق تقطيع الفيديو: الوقت، المدى، أوامر ffmpeg، واسم الملف. */
const P = require('./_paths');
const path = require('path');
'use strict';
const assert = require('assert');
const V = require(path.join(P.uiDir, 'video.js'));
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }

ok(V.parseTime('1:02:03') === 3723, 'ساعة:دقيقة:ثانية');
ok(V.parseTime('02:03') === 123, 'دقيقة:ثانية');
ok(V.parseTime('75') === 75, 'ثواني لوحدها');
ok(V.parseTime('١:٣٠') === 90, 'أرقام عربية');
ok(V.parseTime('abc') === null, 'نص مش وقت');
ok(V.parseTime('1:2:3:4') === null, 'أربع خانات مرفوضة');
ok(V.fmtTime(3723) === '1:02:03', 'تنسيق ساعة');
ok(V.fmtTime(123) === '2:03', 'تنسيق دقيقة');
ok(V.fmtTime(-5) === '0:00', 'السالب بيوقف على صفر');

const bad = V.checkRange({ start: '5:00', end: '1:00', duration: 600 });
ok(bad.ok === false && bad.why.indexOf('بعد البداية') >= 0, 'مدى مقلوب');
ok(V.checkRange({ start: '0:00', end: '11:00', duration: 600 }).ok === false, 'نهاية بعد آخر الفيديو');
ok(V.checkRange({ start: '11:00', end: '11:30', duration: 600 }).ok === false, 'بداية بعد آخر الفيديو');
const good = V.checkRange({ start: '1:00', end: '2:30', duration: 600 });
ok(good.ok === true && good.length === 90, 'المدى الصح طوله ٩٠ ثانية');

const c = V.cutArgs({ input: 'in.mp4', output: 'out.mp4', start: '1:00', end: '2:30', duration: 600 });
ok(c.ok === true, 'أوامر القص');
ok(c.args.indexOf('-c') >= 0 && c.args[c.args.indexOf('-c') + 1] === 'copy', 'لازم نسخ بدون إعادة ترميز');
ok(c.args[c.args.length - 1] === 'out.mp4' && c.args[c.args.indexOf('-i') + 1] === 'in.mp4', 'المدخل والمخرج');
ok(V.cutArgs({ input: 'in.mp4', output: 'o.mp4', start: 'x', end: '2:30' }).ok === false, 'وقت غلط مرفوض');

const p = V.probeSummary({ format: { duration: '125.4', size: '1048576' }, streams: [{ codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080 }, { codec_type: 'audio', codec_name: 'aac' }] });
ok(p.duration === 125.4 && p.video === 'h264' && p.audio === 'aac' && p.width === 1920, 'ملخص الفحص');
ok(p.durationText === '2:05', 'مدة مقروءة');
ok(V.probeSummary({}).duration === 0, 'فحص فاضي');

ok(V.outName('/x/درس.mp4', '1:00') === '/x/درس — مقطع 1-00.mp4', 'اسم الملف: ' + V.outName('/x/درس.mp4', '1:00'));

console.log('video.test.js: ' + n + ' تحقق');

/* posts.test.js — مولّد البوستات: من التشخيصات، من غير أسماء عملاء ولا فلوس، وبيعدّي نقطة العبور. */
const PATHS = require('./_paths');
const path = require('path');
'use strict';
const assert = require('assert');
global.window = {};
require(path.join(PATHS.uiDir, 'crossing.js'));
require(path.join(PATHS.uiDir, 'posts.js'));
const P = window.RakzaPosts;
let n = 0;
function ok(c, m) { assert.ok(c, m); n++; }

const analyses = [
  { client: 'أحمد سمير', dims: [{ id: 'process', count: 3 }, { id: 'offer', count: 1 }] },
  { client: 'شركة النور', dims: [{ id: 'process', count: 2 }] },
  { client: 'منى', dims: [{ id: 'team', count: 1 }] }
];
const r = P.build({ analyses, limit: 4 });
ok(r.ok === true, 'المولّد رجّع مفيش بوستات');
ok(r.posts.length === 3, 'عدد البوستات ' + r.posts.length + ' مش ٣');
ok(r.posts[0].dim === 'process', 'الأول مش المحور اللي اتكرر أكتر');
ok(r.posts[0].clients === 2 && r.posts[0].signals === 5, 'الأرقام غلط: ' + r.posts[0].clients + '/' + r.posts[0].signals);

const all = r.posts.map(p => p.title + '\n' + p.body).join('\n');
['أحمد', 'سمير', 'النور', 'منى'].forEach(name => ok(all.indexOf(name) < 0, 'اسم عميل ظهر في البوست: ' + name));
ok(!/جنيه|ريال|دولار|ج\.م/.test(all), 'فيه فلوس في البوست');
ok(!/هامش|ضمان|استرداد/.test(all), 'فيه هامش أو وعد في البوست');

r.posts.forEach(p => {
  ok(!p.blocked, 'بوست مرفوض من نقطة العبور: ' + JSON.stringify(p.blocked));
  const g = window.RakzaCrossing.cross('post', p.title + '\n' + p.body);
  ok(g.ok === true, 'نقطة العبور رفضت: ' + JSON.stringify(g.hits));
  ok(p.body.indexOf('اعمل الحاجات دي') >= 0, 'البوست من غير خطوات عملية');
});

const empty = P.build({ analyses: [] });
ok(empty.ok === false && empty.posts.length === 0, 'المولّد بيطلّع بوستات من غير تشخيصات');
const one = P.build({ analyses, limit: 1 });
ok(one.posts.length === 1, 'الحد الأقصى مش شغال');
const unknown = P.build({ analyses: [{ dims: [{ id: 'nope', count: 9 }] }] });
ok(unknown.posts.length === 0, 'محور مش معروف طلّع بوست');

console.log('posts.test.js: ' + n + ' تحقق');

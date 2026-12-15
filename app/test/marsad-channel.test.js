/* marsad-channel.test.js — قناة يوتيوب: قايمة فيديوهات، وطابور واحد ورا التاني، ومكمّل بعد التوقف.
   الاختبار بيفشل لو:
   ١) رابط القناة مابيتعرفش (وبيتعامل كفيديو واحد).
   ٢) القايمة مابتتسحبش بسقف، أو الفيديوهات بتتكرر.
   ٣) كل الفيديوهات بتتحط في الطابور مرة واحدة (ده اللي بيملا القرص).
   ٤) الحالة مابتتحفظش على القرص (يعني التوقف بيلغي الشغل).
   ٥) مفيش سقف حجم على القرص. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const chMod = require(path.join(PATHS.marsadDir, 'channel.js'));

/* ١) تمييز روابط القنوات */
ok(chMod.isChannelUrl('https://www.youtube.com/@somechannel') === true, 'رابط @ مش قناة');
ok(chMod.isChannelUrl('https://www.youtube.com/channel/UC12345678901234567890') === true, 'رابط channel/ مش قناة');
ok(chMod.isChannelUrl('https://youtube.com/c/Name') === true, 'رابط c/ مش قناة');
ok(chMod.isChannelUrl('https://www.youtube.com/watch?v=abcdefghijk') === false, 'رابط فيديو اتعامل كقناة');
ok(chMod.isChannelUrl('https://www.youtube.com/playlist?list=PL1') === false, 'قايمة تشغيل اتعاملت كقناة');
ok(chMod.isChannelUrl('https://example.org/@x') === false, 'رابط مش يوتيوب اتعامل كقناة');

/* ٢) السحب: بسقف، ومن غير تكرار */
(async function () {
  const calls = [];
  const run = function (cmd, args) {
    calls.push(args);
    return Promise.resolve({ stdout: [
      'vid0000001\tالحلقة الأولى',
      'vid0000002\tالحلقة التانية',
      'vid0000001\tالحلقة الأولى',
      'vid0000003\tالحلقة التالتة',
      'مش-معرّف\tسطر بايظ'
    ].join('\n'), stderr: '' });
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-'));
  const ch = chMod.createChannels({ root: root, run: run, ytdlp: function () { return { available: function () { return true; } }; }, ytdlpPath: '/usr/bin/yt-dlp', maxVideos: 25, batch: 2, log: function () {} });

  const got = await ch.enumerate('https://www.youtube.com/@somechannel');
  ok(got.videos.length === 3, 'عدد الفيديوهات ' + got.videos.length + ' مش ٣');
  ok(got.capped === 25, 'السقف مش متبعت للأداة');
  const args = calls[0].join(' ');
  ok(args.indexOf('--flat-playlist') >= 0, 'السحب مش في وضع القايمة (بينزّل!)');
  ok(args.indexOf('--playlist-end 25') >= 0, 'السقف مش متحط على الأداة');
  ok(args.indexOf('/videos') >= 0, 'مابيطلبش صفحة الفيديوهات');

  ch.register(got);
  const st = ch.status()[0];
  ok(st.total === 3 && st.waiting === 3, 'حالة القناة بعد السحب غلط: ' + JSON.stringify({ t: st.total, w: st.waiting }));

  /* ٣) الطابور: بسقف في المرة */
  const jobs = [];
  const store = {
    addJob: function (j) { const rec = Object.assign({ id: 'job-' + (jobs.length + 1) }, j); jobs.push(rec); return rec; },
    queue: function () { return { jobs: jobs }; }
  };
  const first = ch.enqueueNext(store, {});
  ok(first.added === 2, 'عدد اللي دخل الطابور في المرة ' + first.added + ' مش ٢');
  ok(jobs.every(function (j) { return j.kind === 'url' && /watch\?v=vid/.test(j.sourceUrl); }), 'الشغلانة مش فيديو يوتيوب');
  ok(jobs.every(function (j) { return j.videoId && j.channel; }), 'الشغلانة من غير ربط بالقناة');
  const second = ch.enqueueNext(store, {});
  ok(second.added === 1, 'الدورة التانية مش مكمّلة: ' + second.added);
  const third = ch.enqueueNext(store, {});
  ok(third.added === 0, 'في فيديوهات زيادة دخلت الطابور');

  /* ٤) الحالة بتتحفظ على القرص وبتتحدّث من الطابور (التوقف والاستكمال) */
  jobs[0].state = 'done';
  jobs[1].state = 'failed';
  jobs[1].reason = 'التفريغ فشل';
  ch.syncFromJobs(store);
  const again = chMod.createChannels({ root: root, log: function () {} });
  const st2 = again.status()[0];
  ok(st2.done === 1 && st2.failed === 1, 'الحالة مش محفوظة على القرص: ' + JSON.stringify({ d: st2.done, f: st2.failed }));
  ok(st2.videos.filter(function (v) { return v.state === 'failed'; })[0].reason === 'التفريغ فشل', 'سبب الفشل مش محفوظ');

  /* ٥) سقف الحجم: قرص مليان = مفيش سحب جديد */
  const big = fs.mkdtempSync(path.join(os.tmpdir(), 'ch2-'));
  fs.mkdirSync(path.join(big, 'media'), { recursive: true });
  fs.writeFileSync(path.join(big, 'media', 'x.mp4'), Buffer.alloc(2 * 1024 * 1024));
  const ch2 = chMod.createChannels({ root: big, diskMaxMb: 1, log: function () {} });
  ch2.register(got);
  const jobs2 = [];
  const r2 = ch2.enqueueNext({ addJob: function (j) { jobs2.push(j); return { id: 'j' }; }, queue: function () { return { jobs: [] }; } }, {});
  ok(r2.added === 0 && /القرص/.test(r2.reason || ''), 'سقف القرص مش شغال: ' + JSON.stringify(r2));

  /* ٦) الوصلة: العامل بيعرف القناة، والشاشة بتعرض خلص/مستني */
  const worker = fs.readFileSync(path.join(PATHS.marsadDir, 'worker.js'), 'utf8');
  ok(/kind === 'channel'/.test(worker), 'العامل مابيعرفش شغلانة قناة');
  ok(/enqueueNext\(store/.test(worker) && /syncFromJobs\(store\)/.test(worker), 'العامل مابيضخّش فيديوهات القناة للطابور');
  const main = fs.readFileSync(PATHS.mainFile, 'utf8');
  ok(/isChannelUrl\(u\)/.test(main), 'main.js مابيفرّقش رابط القناة');
  ok(/marsad:channels/.test(main), 'مفيش قناة لحالة القنوات');
  const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
  ok(/api\.marsad\.channels\(\)/.test(ui), 'الشاشة مابتقراش حالة القنوات');

  console.log('marsad-channel.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
})();

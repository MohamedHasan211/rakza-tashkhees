/* مرصد — قنوات يوتيوب: رابط قناة → قايمة فيديوهات → الطابور واحد ورا التاني.
   التفريغ هو الخط البطيء، فالتصميم كله على إن الشغل يتوقف ويكمّل: كل فيديو ليه حالة على القرص،
   والطابور هو اللي بيقول مين شغال، واللي خلص مابيتعادش.
   حدود مقصودة: سقف عدد الفيديوهات اللي بتتسحب من القناة، وسقف اللي بيتحوّل للطابور في المرة،
   وسقف حجم على القرص — قناة فيها مئات الفيديوهات مابتملاش الجهاز في ليلة. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { arabicWhy } = require('./why');
const atomic = require('./atomic');

function nowIso() { return new Date().toISOString(); }

function isChannelUrl(url) {
  const u = String(url || '');
  if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(u)) return false;
  if (/\/(watch|playlist|shorts\/[^\/?]+|embed)\b/i.test(u)) return false;
  return /youtube\.com\/(@[^\/?]+|channel\/[^\/?]+|c\/[^\/?]+|user\/[^\/?]+)/i.test(u);
}

/* نفس الفيديو بصور مختلفة: بنوحّد الرابط قبل ما نقارن */
function videoUrl(id) { return 'https://www.youtube.com/watch?v=' + id; }

/* نوع الفشل: يوتيوب رفضنا (شبكة/بوت/دخول) ولا الفيديو نفسه فيه مشكلة */
function failureKind(reason) {
  const r = String(reason || '');
  if (/Sign in to confirm|not a bot|bot check|HTTP Error 403|HTTP Error 429|cookies|رفض التنزيل|confirm you/i.test(r)) return 'refused';
  return 'video';
}

function createChannels(opts) {
  opts = opts || {};
  const root = opts.root;
  const log = opts.log || function () {};
  const file = opts.file || path.join(root, 'channels.json');
  const mediaDir = opts.mediaDir || path.join(root, 'media');
  const run = opts.run || function (cmd, args, o) {
    return new Promise(function (resolve, reject) {
      execFile(cmd, args, Object.assign({ maxBuffer: 1 << 26 }, o || {}), function (err, stdout, stderr) {
        if (err) return reject(new Error(String(stderr || err.message || '').slice(-300)));
        resolve({ stdout: String(stdout), stderr: String(stderr) });
      });
    });
  };
  const ytdlp = opts.ytdlp || function () { try { return require('./collector'); } catch (e) { return null; } };
  const ytdlpPath = opts.ytdlpPath || '';
  const maxVideos = opts.maxVideos || Number(process.env.MARSAD_CHANNEL_MAX || 30);
  const batch = opts.batch || Number(process.env.MARSAD_CHANNEL_BATCH || 2);
  const diskMaxMb = opts.diskMaxMb || Number(process.env.MARSAD_DISK_MAX_MB || 4000);

  function read() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { channels: Array.isArray(d.channels) ? d.channels : [] };
    } catch (e) { return { channels: [] }; }
  }
  function write(doc) { atomic.writeJson(file, doc); return doc; }

  function dirSizeMb(dir) {
    let total = 0;
    const walk = function (d) {
      let list = [];
      try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
      list.forEach(function (e) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else { try { total += fs.statSync(p).size; } catch (err) {} }
      });
    };
    walk(dir);
    return Math.round(total / 1048576);
  }

  /* سحب قايمة الفيديوهات من القناة: yt-dlp في وضع القايمة بس، من غير تنزيل.
     السقف بيتحط على الأداة نفسها (--playlist-end) عشان مانسحبش قناة كاملة في الذاكرة. */
  /* RSS القناة: بديل للقايمة لما yt-dlp يترفض. بيرجّع آخر الفيديوهات بس (١٥ في الغالب)،
     ومابينفعش للتنزيل — للقايمة بس. */
  async function rssList(channelId, limit) {
    const { get } = require('./http');
    const res = await get('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(channelId), { maxBytes: 2 * 1024 * 1024, timeoutMs: 20000 });
    if (res.status !== 200) throw new Error('RSS القناة رجّع ' + res.status);
    const xml = res.body.toString('utf8');
    const out = [];
    const re = /<entry>[\s\S]*?<yt:videoId>([^<]+)<\/yt:videoId>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<published>([^<]+)<\/published>[\s\S]*?<\/entry>/g;
    let m;
    while ((m = re.exec(xml)) && out.length < limit) {
      out.push({ id: m[1], title: decodeXml(m[2]), url: videoUrl(m[1]), published: m[3] });
    }
    return out;
  }

  function decodeXml(t) {
    return String(t || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  }

  /* رقم القناة من صفحتها: RSS بيحتاج channel_id مش @اسم */
  async function channelIdFor(url) {
    const m = /\/channel\/(UC[\w-]+)/.exec(String(url || ''));
    if (m) return m[1];
    try {
      const { get } = require('./http');
      const res = await get(url, { maxBytes: 3 * 1024 * 1024, timeoutMs: 20000 });
      if (res.status !== 200) return '';
      const html = res.body.toString('utf8');
      const id = /"channelId":"(UC[\w-]+)"/.exec(html) || /channel_id=(UC[\w-]+)/.exec(html) || /<meta itemprop="identifier" content="(UC[\w-]+)"/.exec(html);
      return id ? id[1] : '';
    } catch (e) { return ''; }
  }

  async function enumerate(url, options) {
    const o = options || {};
    const limit = o.max || maxVideos;
    /* المسار: اللي اتحدد هنا، أو اللي الجامع لقاه فعلاً. قبل كده كان بيتحط null
       لما الأداة موجودة، فالشغلانة كانت بتموت وهي بتقول «محتاج yt-dlp» والأداة متسطّبة. */
    const col = ytdlp();
    const found = (col && typeof col.path === 'function') ? col.path() : '';
    const exe = o.ytdlpPath || ytdlpPath || found || (o.binPath || '');
    if (!exe) {
      throw new Error('محتاج أداة تنزيل للروابط (yt-dlp) عشان يسحب قايمة فيديوهات القناة. ' +
        (col && col.whereToPut ? col.whereToPut() : ''));
    }
    const target = /\/videos\/?$/i.test(url) ? url : url.replace(/\/+$/, '') + '/videos';
    const args = ['--flat-playlist', '--no-warnings', '--no-progress', '--ignore-errors',
      '--playlist-end', String(limit), '--print', '%(id)s\t%(title)s', '--', target];
    let r = null;
    try {
      r = await run(exe, args, { timeout: 180000 });
    } catch (e) {
      /* القايمة فشلت (رفض بوت مثلاً): بنجرّب RSS القناة قبل ما نقول إنها مستحيلة. */
      const cid = await channelIdFor(url);
      if (cid) {
        try {
          const vids = await rssList(cid, limit);
          if (vids.length) {
            log({ event: 'channel-rss-fallback', url: url, videos: vids.length });
            return { url: url, videos: vids, capped: limit, via: 'rss', why: 'yt-dlp رفض: ' + String(e && e.message || e).slice(0, 120) };
          }
        } catch (e2) {}
      }
      throw e;
    }
    const videos = [];
    const seen = {};
    r.stdout.split('\n').forEach(function (line) {
      const parts = line.split('\t');
      const id = (parts[0] || '').trim();
      if (!/^[A-Za-z0-9_-]{6,}$/.test(id) || seen[id]) return;
      seen[id] = 1;
      videos.push({ id: id, title: (parts[1] || '').trim().slice(0, 300), state: 'waiting', jobId: null, reason: '' });
    });
    return { url: url, videos: videos, capped: limit };
  }

  function register(result) {
    return atomic.updateJson(file, { channels: [] }, function (doc) {
      if (!doc.channels) doc.channels = [];
      let ch = doc.channels.filter(function (c) { return c.url === result.url; })[0];
      if (!ch) {
        ch = { url: result.url, title: result.title || '', addedAt: nowIso(), videos: [] };
        doc.channels.push(ch);
      }
      ch.lastEnumeratedAt = nowIso();
      ch.capped = result.capped;
      if (!ch.videos) ch.videos = [];
      (result.videos || []).forEach(function (v) {
        if (ch.videos.some(function (x) { return x.id === v.id; })) return;
        ch.videos.push(v);
      });
      return ch;
    });
  }

  function markVideo(videoId, patch) {
    return atomic.updateJson(file, { channels: [] }, function (doc) {
      let hit = null;
      (doc.channels || []).forEach(function (c) {
        (c.videos || []).forEach(function (v) { if (v.id === videoId) { Object.assign(v, patch); hit = v; } });
      });
      return hit;
    });
  }

  /* الفيديو اللي بيتحول للطابور: واحد واحد، وبسقف في المرة.
     الشغل نفسه بيقعد في الطابور، فلو البرنامج اتقفل وهو شغال، الفيديو بيرجع «في الطابور» ويكمّل. */
  function enqueueNext(store, options) {
    const o = options || {};
    const perRun = o.batch || batch;
    const used = dirSizeMb(mediaDir);
    const addedJobs = [];
    if (used > diskMaxMb) {
      return { added: 0, reason: 'القرص وصل ' + used + ' ميجا من ' + diskMaxMb + ' — وقفت سحب فيديوهات جديدة' };
    }
    /* الاختيار والوسم جوه قفل واحد، وإضافة الشغلانة بتاخد قفل الطابور لوحده —
       مفيش لحظة بنقرا فيها قايمة قديمة ونكتب فوقها */
    atomic.withLock(file, function () {
      const doc = read();
      (doc.channels || []).forEach(function (c) {
        if (c.paused === true) return; /* القناة موقوفة: مفيش محاولات جديدة */
        (c.videos || []).forEach(function (v) {
          if (addedJobs.length >= perRun) return;
          if (v.state !== 'waiting') return;
          const job = store.addJob({ kind: 'url', source: '', sourceUrl: videoUrl(v.id), channel: c.url, videoId: v.id, title: v.title });
          v.state = 'queued';
          v.jobId = job.id;
          v.queuedAt = nowIso();
          addedJobs.push({ video: v.id, job: job.id });
        });
      });
      if (addedJobs.length) write(doc);
    });
    if (addedJobs.length) log({ event: 'channel-enqueued', count: addedJobs.length, videos: addedJobs });
    return { added: addedJobs.length, jobs: addedJobs };
  }

  /* بعد ما شغلانة تخلص: الفيديو بتاعها بيتكتب خلص أو فشل بسببه */
  function syncFromJobs(store) {
    const q = store.queue();
    const changed = atomic.updateJson(file, { channels: [] }, function (doc) {
      let n = 0;
      (doc.channels || []).forEach(function (c) {
        (c.videos || []).forEach(function (v) {
          if (!v.jobId) return;
          const job = (q.jobs || []).filter(function (j) { return j.id === v.jobId; })[0];
          if (!job) return;
          if (job.state === 'done' || job.state === 'awaiting_review') {
            if (v.state !== 'done') { v.state = 'done'; v.finishedAt = nowIso(); c.streak = 0; n++; }
          } else if (job.state === 'failed' || job.state === 'capped') {
            if (v.state !== 'failed') {
              v.state = 'failed';
              v.reason = job.reason || '';
              v.kind = failureKind(job.reason);
              v.finishedAt = nowIso();
              n++;
              /* فشل متتالي = مشكلة قناة/شبكة، مش فيديو ورا فيديو. بعد ٣ بنوقف القناة
                 بدل ما نكمل على نفس الطرف اللي رفضنا. */
              c.streak = (c.streak || 0) + 1;
              if (c.streak >= 3 && c.paused === true) {
                /* القناة موقوفة أصلاً وشغلانة كانت في الطريق فشلت: العدد في الرسالة بيتحدّث
                   عشان مايبقاش فيه رقم في الشاشة أقل من اللي حصل فعلاً */
                c.pauseWhy = c.pauseWhy.replace(/بعد \d+ محاولات/, 'بعد ' + c.streak + ' محاولات')
                  .replace(/آخر \d+ محاولات/, 'آخر ' + c.streak + ' محاولات');
              }
              if (c.streak >= 3 && c.paused !== true) {
                c.paused = true;
                c.pausedAt = nowIso();
                /* العدد في الرسالة هو عدد المحاولات اللي فشلت فعلاً (مش ٣ ثابتة) */
                c.pauseWhy = v.kind === 'refused'
                  ? 'يوتيوب رفض التنزيل من الشبكة دي — وقفت القناة بعد ' + c.streak + ' محاولات فاشلة ورا بعض. جرّب تشغيلها تاني بعد شوية أو من شبكة تانية.'
                  : 'آخر ' + c.streak + ' محاولات فشلت ورا بعض — وقفت القناة. شوف سبب الفشل، وبعدين شغّلها تاني.';
              }
            }
          }
        });
      });
      return n;
    });
    return changed;
  }

  /* تشغيل القناة تاني بعد وقفة: الفيديوهات اللي ماتحاولناش فيها بترجع «مستنية»،
     والفيديوهات اللي فشلت بتفضل فاشلة بسبابها (مش بنمسح تاريخها). */
  function resume(url) {
    return atomic.updateJson(file, { channels: [] }, function (doc) {
      const c = (doc.channels || []).filter(function (x) { return x.url === url; })[0];
      if (!c) return null;
      c.paused = false;
      c.streak = 0;
      c.resumedAt = nowIso();
      c.pauseWhy = '';
      /* الفيديوهات اللي فشلت لأن يوتيوب رفض الشبكة مابتتفشلش على merits: بترجع «مستنية».
         اللي فشل لسبب في الفيديو نفسه بيفضل فاشل بسببه. */
      let back = 0;
      (c.videos || []).forEach(function (v) {
        if (v.state !== 'failed' || v.kind !== 'refused') return;
        v.state = 'waiting';
        v.reason = '';
        v.kind = '';
        v.jobId = null;
        v.retriedAt = nowIso();
        back++;
      });
      return { url: c.url, paused: false, requeued: back };
    });
  }

  function status() {
    const doc = read();
    return doc.channels.map(function (c) {
      const count = function (s) { return c.videos.filter(function (v) { return v.state === s; }).length; };
      return {
        url: c.url, title: c.title, total: c.videos.length, capped: c.capped,
        done: count('done'), waiting: count('waiting'), queued: count('queued'), failed: count('failed'),
        paused: c.paused === true, pauseWhy: c.pauseWhy || '', streak: c.streak || 0,
        lastEnumeratedAt: c.lastEnumeratedAt || null,
        videos: c.videos.map(function (v) { return { id: v.id, title: v.title, state: v.state, reason: v.reason || '' }; })
      };
    });
  }

  return {
    enumerate: enumerate, register: register, markVideo: markVideo, enqueueNext: enqueueNext,
    syncFromJobs: syncFromJobs, resume: resume, status: status, file: file, dirSizeMb: dirSizeMb
  };
}

module.exports = { createChannels: createChannels, isChannelUrl: isChannelUrl, videoUrl: videoUrl };

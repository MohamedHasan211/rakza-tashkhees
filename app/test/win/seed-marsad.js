/* seed-marsad.js — بيانات حقيقية لشاشة مرصد، من نفس الـStore اللي العامل بيكتب فيه.

   بتستخدمها صورتين: واحدة من الواجهة الحقيقية في إلكترون (shot-marsad.js)، وواحدة
   من نفس الصفحة في كروم (render-marsad.js). البيانات مش ملف HTML مكتوب بإيد:
   Store حقيقي + نفس الشكل اللي main.js بيبعته للواجهة. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const APP_DIR = path.resolve(__dirname, '..', '..');
const { Store } = require(path.join(APP_DIR, 'marsad', 'store.js'));
const progress = require(path.join(APP_DIR, 'marsad', 'progress.js'));

function seed() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-shot-'));
  const root = path.join(work, 'marsad-data', 'rakza');
  fs.mkdirSync(path.join(work, 'marsad'), { recursive: true });
  fs.mkdirSync(root, { recursive: true });

  /* العامل مابيبدأش في الصورة: الإعداد بيقفل «مرصد يشتغل» عشان مانشغّلش شغل على
     بيانات مصطنعة. الشاشة بتقرا الطابور من الملف زي ما هو. */
  fs.writeFileSync(path.join(work, 'settings.json'), JSON.stringify({
    marsad: true, marsadBackground: true, marsadStartWithWindows: false, marsadWanted: false, marsadFetch: true
  }, null, 2));
  fs.writeFileSync(path.join(work, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: ['youtube', 'web', 'books'], measures: ['captions', 'transcript', 'scenes', 'ocr', 'motion']
  }, null, 2));

  const store = new Store(root);
  const q1 = store.addJob({ kind: 'book', source: '/books/فقه/أصول-الفقه.pdf', sourceUrl: '/books/فقه/أصول-الفقه.pdf', title: 'أصول الفقه — عبد الوهاب خلاف' });
  const q2 = store.addJob({ kind: 'book', source: '/books/تفسير/الميزان.pdf', sourceUrl: '/books/تفسير/الميزان.pdf', title: 'الميزان في التفسير — الجزء الأول' });
  const q3 = store.addJob({ kind: 'book', source: '/books/فقه/الموافقات.pdf', sourceUrl: '/books/فقه/الموافقات.pdf', title: 'الموافقات — الشاطبي' });
  store.prioritize(q3.id);

  const running = store.addJob({ kind: 'book', source: '/books/فقه/الوجيز.pdf', sourceUrl: '/books/فقه/الوجيز.pdf', title: 'الوجيز في أصول الفقه' });
  store.updateJob(running.id, { state: 'running', stage: 'timeline', done: { fetch: 1, extract: 1 }, stageStartedAt: new Date(Date.now() - 74000).toISOString() });

  const unknown = store.addJob({ kind: 'probe-run', source: '/x/thing', title: 'شغلانة نوعها مش معروف' });
  store.updateJob(unknown.id, { state: 'queued', stage: null });

  /* مسارات صناعية: مفيش مسار جهاز ولا اسم مستخدم في أي ملف بيتحفظ أو صورة بتتعرض.
     شكل الرسالة زي الحقيقي (أداة فشلت بسبب المخزن) بس بمسار نسبي. */
  const old = store.addJob({ kind: 'local-video', source: 'مجلد-تجريبي\\Succession.S01E01.mkv', title: 'Succession S01E01' });
  store.updateJob(old.id, {
    state: 'failed', stage: 'scenes', done: { probe: 1, audio: 1, transcribe: 1 },
    reason: 'vendor\\ffmpeg\\ffmpeg.exe failed: stdout maxBuffer length exceeded',
    updatedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString()
  });

  /* ملف الجامع اسمه collector.json (مش sources.json) — sources.json سجل أدلة البوابة. */
  /* نفس شكل الصف في صورة محمد بالحرف: entrepreneur feed، ٦ عناصر في القايمة،
     والحالة «شغال» ومعاها فشل متسجل من غير وقت — السجل القديم بالظبط. */
  fs.writeFileSync(path.join(root, 'collector.json'), JSON.stringify({
    sources: [
      { url: 'https://www.entrepreneur.com/latest.rss', kind: 'feed', state: 'ok', reason: '',
        lastError: 'فشل الطلب: حصل خطأ تقني — التفاصيل في السجل',
        lastFetchAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(), tries: 70, items: 6, collected: 0, title: '' },
      { url: 'https://www.ethos3.com/feed/', kind: 'feed', state: 'ok', reason: '',
        lastFetchAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(), tries: 12, items: 5, collected: 0, title: '' },
      { url: 'https://hbrarabic.com/', kind: 'page', state: 'ok', reason: '',
        lastFetchAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(), tries: 4, items: 0, collected: 1, title: '' },
      { url: 'https://www.new-edu.com/', kind: 'page', state: 'new', reason: '', lastFetchAt: null, tries: 0, items: 0, collected: 0, title: '' }
    ],
    requests: []
  }, null, 1));

  fs.writeFileSync(path.join(root, 'heartbeat.json'), JSON.stringify({ pid: 4242, state: 'working', job: running.id, ts: new Date().toISOString() }));

  function jobView(j) {
    return {
      id: j.id, kind: j.kind, state: j.state, stage: j.stage || null, reason: j.reason || '', note: j.note || '',
      source: j.sourceUrl || j.source || '', createdAt: j.createdAt, updatedAt: j.updatedAt,
      name: j.title || path.basename(String(j.sourceUrl || j.source || '')),
      shortSource: String(j.sourceUrl || j.source || '').split('/').slice(-2).join('/'),
      priority: !!j.priorityAt, stageStartedAt: j.stageStartedAt || null,
      progress: progress.progressOf(j), done: Object.keys(j.done || {})
    };
  }

  return {
    userData: work,
    root: root,
    jobs: store.queue().jobs.map(jobView),
    sources: JSON.parse(fs.readFileSync(path.join(root, 'collector.json'), 'utf8')).sources,
    runningId: running.id
  };
}

module.exports = { seed };

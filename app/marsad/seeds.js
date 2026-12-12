/* مرصد — نقطة البداية: مصادر عامة في مجالات التدريب والبيع والإقناع والبزنس والعرض وتقييم الفيديو.
   كل رابط هنا اتجاب فعلاً من جهاز التطوير (HTTP 200) واتحسب عدد العناصر اللي طلعت منه.
   HTTP عادي بس: مفيش تسجيل دخول، مفيش كوكيز، مفيش متصفح.
   اللي بيفشل بعد كده بيبان في «المصادر» بسببه، ومابيمنعش الباقي. */
'use strict';

const SEEDS = [
  { url: 'https://hbrarabic.com/feed/', kind: 'feed', field: 'بزنس وإدارة (عربي)',
    verified: { at: '2026-12-12', status: 200, items: 20 } },
  { url: 'https://www.new-educ.com/feed', kind: 'feed', field: 'تعليم وتدريب (عربي)',
    verified: { at: '2026-12-12', status: 200, items: 12 } },
  { url: 'https://www.arabnet.me/feed', kind: 'feed', field: 'بزنس وتقنية (عربي)',
    verified: { at: '2026-12-12', status: 200, items: 6 } },
  { url: 'https://www.wamda.com/feed', kind: 'feed', field: 'ريادة أعمال (عربي)',
    verified: { at: '2026-12-12', status: 200, items: 20 } },
  { url: 'https://blog.hubspot.com/sales/rss.xml', kind: 'feed', field: 'بيع',
    verified: { at: '2026-12-12', status: 200, items: 50 } },
  { url: 'https://blog.hubspot.com/marketing/rss.xml', kind: 'feed', field: 'تسويق وإقناع',
    verified: { at: '2026-12-12', status: 200, items: 50 } },
  { url: 'https://www.ethos3.com/feed/', kind: 'feed', field: 'تصميم العروض',
    verified: { at: '2026-12-12', status: 200, items: 5 } },
  { url: 'https://blog.visme.co/feed/', kind: 'feed', field: 'عروض وتدريب (بيانات)',
    verified: { at: '2026-12-12', status: 200, items: 12 } },
  { url: 'https://www.entrepreneur.com/latest.rss', kind: 'feed', field: 'بزنس',
    verified: { at: '2026-12-12', status: 200, items: 10 } },
  { url: 'https://www.fastcompany.com/rss', kind: 'feed', field: 'بزنس وفيديو',
    verified: { at: '2026-12-12', status: 200, items: 19 } }
];

function seedUrls() {
  return SEEDS.map(function (s) { return s.url; });
}

module.exports = { SEEDS: SEEDS, seedUrls: seedUrls };

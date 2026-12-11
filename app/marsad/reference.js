/* مرصد — المرجع حسب الوجهة.
   نفس الفيديو ليه مرجع مختلف حسب فين هيتنشر: سوشيال مش تلفزيون.
   وفرق مهم: بعض الأرقام دي **منشورة رسميًا** من صاحب المنصة، وبعضها **مقاسة بالملاحظة**
   ومحدش نشرها. الفرق ده مكتوب في كل بند، ومش بنقدّم المقاس على إنه مواصفة.
   مفيش رقم هنا إلا وله مصدر في `source` أو مكتوب عليه `published: false`. */
'use strict';

const DESTINATIONS = {
  social: {
    id: 'social',
    label: 'سوشيال: يوتيوب · إنستجرام · فيسبوك · تيك توك',
    lufs: -14,
    truePeakDb: -1,
    published: false,
    whoSays: 'يوتيوب إعداداته ظاهرة في «Stats for nerds» ومتقاسة (‎−14 LUFS). إنستجرام وفيسبوك وتيك توك **محدش نشر لهم رقم**، والقياس بيتجمّع حوالين ‎−14 كتقدير.',
    source: 'https://www.meterplugs.com/blog/2019/09/18/youtube-changes-loudness-reference-to-14-lufs.html · https://www.sounddesignrv.com/en/insights/what-lufs-to-deliver-a-video-instagram-youtube-tv-cinema/',
    caveat: 'يوتيوب بينزّل الصوت العالي ومابيرفعش الهادي — يعني الفيديو الأهدى من المرجع بيتشغّل أهدى فعلاً جنب اللي قبله في الترتيب.'
  },
  broadcastEu: {
    id: 'broadcastEu',
    label: 'تلفزيون أوروبي (EBU R128)',
    lufs: -23,
    toleranceLu: 1,
    truePeakDb: -1,
    published: true,
    whoSays: 'EBU R128: مستوى البرنامج ‎−23.0 LUFS ±1.0 LU، والقمة الحقيقية ≤ ‎−1 dBTP.',
    source: 'https://tech.ebu.ch/files/live/sites/tech/files/shared/r/r128.pdf',
    caveat: 'ده معيار بث تلفزيوني، مش سوشيال. الفرق بينه وبين السوشيال حوالى ٩ LU.'
  },
  broadcastUs: {
    id: 'broadcastUs',
    label: 'تلفزيون أمريكي (ATSC A/85)',
    lufs: -24,
    truePeakDb: -2,
    published: true,
    whoSays: 'ATSC A/85: ‎−24 LKFS (نفس وحدة LUFS)، والقمة الحقيقية ‎−2 dBTP.',
    source: 'https://www.sounddesignrv.com/en/insights/what-lufs-to-deliver-a-video-instagram-youtube-tv-cinema/',
    caveat: 'معيار بث أمريكي.'
  },
  netflix: {
    id: 'netflix',
    label: 'نتفليكس',
    lufs: -27,
    truePeakDb: -2,
    published: true,
    whoSays: 'نتفليكس: ‎−27 LKFS ±2 على الحوار، والقمة ‎−2 dBTP.',
    source: 'https://www.sounddesignrv.com/en/insights/what-lufs-to-deliver-a-video-instagram-youtube-tv-cinema/',
    caveat: 'الحوار مش الميكس كله — القياس عندنا للفيديو كله.'
  },
  web: {
    id: 'web',
    label: 'موقع أو عرض تقديمي',
    lufs: -16,
    truePeakDb: -1,
    published: false,
    whoSays: 'ممارسة شائعة، مفيش جهة نشرت رقم.',
    source: 'https://www.sounddesignrv.com/en/insights/what-lufs-to-deliver-a-video-instagram-youtube-tv-cinema/',
    caveat: 'ممارسة مش معيار.'
  }
};

const DEFAULT_DESTINATION = 'social';

/* الأرقام في الجُمل عربي-هندي، والسالب بإشارة ناقص حقيقية مش شرطة */
function arNum(t) {
  return String(t).replace(/-/g, '−').replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }).replace(/%/g, '٪');
}

function get(id) {
  const d = DESTINATIONS[id] || DESTINATIONS[DEFAULT_DESTINATION];
  return Object.assign({}, d);
}

/* المقارنة: رقمه، المرجع، والفرق. والجملة بتقول الفرق بالاتجاه الصح. */
function compareLoudness(measuredLufs, destId, measuredTruePeakDb) {
  const d = get(destId);
  const out = {
    destination: d.id, label: d.label, referenceLufs: d.lufs, measuredLufs: measuredLufs,
    published: d.published, whoSays: d.whoSays, source: d.source, caveat: d.caveat,
    gapLu: null, direction: null, sentence: '', peak: null
  };
  if (typeof measuredLufs !== 'number' || !isFinite(measuredLufs)) {
    out.sentence = 'الجهارة مش مقاسة، فمفيش فرق نقوله.';
    return out;
  }
  const gap = Math.round((measuredLufs - d.lufs) * 10) / 10;
  out.gapLu = gap;
  out.direction = gap < 0 ? 'أهدى' : gap > 0 ? 'أعلى' : 'مطابق';
  out.sentence = gap === 0
    ? 'الجهارة مطابقة لمرجع ' + d.label + ' (' + arNum(d.lufs) + ' LUFS).'
    : 'الجهارة ' + arNum(Math.abs(gap)) + ' LU ' + out.direction + ' من مرجع ' + d.label + ' (' + arNum(d.lufs) + ' LUFS).'
      + (gap < 0 && d.id === 'social' ? ' يعني الفيديو بيتشغّل أهدى من اللي قبله في الترتيب.' : '');
  if (typeof measuredTruePeakDb === 'number' && isFinite(measuredTruePeakDb)) {
    out.peak = {
      measuredDb: measuredTruePeakDb, referenceDb: d.truePeakDb,
      over: Math.round((measuredTruePeakDb - d.truePeakDb) * 10) / 10
    };
  }
  return out;
}

module.exports = { DESTINATIONS: DESTINATIONS, DEFAULT_DESTINATION: DEFAULT_DESTINATION, get: get, compareLoudness: compareLoudness };

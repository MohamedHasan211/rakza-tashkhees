/* posts.js — مولّد بوستات المدرب من التشخيصات.
   الكود بيختار المحور اللي اتكرر، والصياغة من قوالب مكتوبة، والأرقام من التشخيص نفسه.
   ممنوع: اسم عميل، سعر، وعد، أو رقم من عندنا. النص بيعدّي على نقطة العبور قبل ما يتعرض. */
window.RakzaPosts = (function () {
  'use strict';
  var VERSION = '1.0.0';

  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }

  var DIM_AR = {
    offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع',
    problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره'
  };

  /* قوالب: كل محور له زاوية، والنص بيتكتب من الأرقام مش من رأي */
  var ANGLES = {
    offer: {
      title: 'عرضك واضح لنفسك، مش لناس بتشتري',
      hook: 'أكتر حاجة بتوقف الصفقة إن العميل ما فهمش انت بتبيع إيه بالظبط في أول ٣٠ ثانية.',
      steps: ['اكتب عرضك في ٣ سطور من غير كلمة «متميز»', 'قوله ل٣ ناس مش في مجالك', 'اسألهم: فهمتوا ببيع إيه؟']
    },
    team: {
      title: 'المشكلة مش في المندوب، في اللي بيقيسه',
      hook: 'لما كل مندوب بيبيع بطريقته، النتيجة بتختلف من واحد للتاني ومحدش عارف السبب.',
      steps: ['اكتب ٣ خطوات لازم كل مكالمة تعدّي عليها', 'اسمع ٣ مكالمات وقارنهم بالخطوات', 'صحّح خطوة واحدة في الأسبوع']
    },
    process: {
      title: 'بتقول السعر بدري، وده اللي بيقفل الصفقة',
      hook: 'السعر قبل ما العميل يحس إنك فهمت مشكلته بيبقى رقم في مقارنة، مش حل.',
      steps: ['خلي السعر بعد ٣ أسئلة على الأقل', 'اسأل: إيه اللي بيخليك تختار؟', 'اربط السعر بالنتيجة اللي قالها']
    },
    problem: {
      title: 'بتفترض إن العميل عارف مشكلته',
      hook: 'معظم العملاء بيوصفوا الأعراض، والمشكلة الحقيقية بتبان بعد سؤالين تلاتة.',
      steps: ['اسأل: ده بيحصل إمتى؟', 'اسأل: جربت إيه قبل كده؟', 'لخّص اللي قاله قبل ما تقترح أي حل']
    },
    money: {
      title: 'بتدير شغلك بأحاسيس مش بأرقام',
      hook: 'لما مفيش رقم ثابت لتكلفة العميل، كل سعر بيبقى تخمين.',
      steps: ['احسب تكلفة الحصول على عميل واحد', 'اعرف هامشك على آخر ٣ صفقات', 'حدد أقل سعر تقبل بيه قبل المكالمة']
    },
    buyer: {
      title: 'بتكلم الشخص الغلط',
      hook: 'لو اللي بتكلمه مش صاحب القرار، كل متابعة بتضيع وقت.',
      steps: ['اسأل في أول مكالمة: مين غيرك بيشارك في القرار؟', 'اطلب مقابلة قصيرة معاه', 'ابعت ملخص مكتوب بعد كل مكالمة']
    }
  };

  /* build: بياخد تحليلات العملاء ويرجّع بوستات مرتبة بالمحور اللي اتكرر */
  function build(opts) {
    var o = opts || {};
    var analyses = o.analyses || [];
    var limit = Math.max(1, Math.min(6, Number(o.limit) || 3));
    var per = {};
    analyses.forEach(function (a) {
      var dims = (a && a.analysis && a.analysis.dims) || (a && a.dims) || [];
      dims.forEach(function (d) {
        if (!d || !d.id) return;
        if (!per[d.id]) per[d.id] = { id: d.id, count: 0, clients: 0 };
        var c = Number(d.count) || 0;
        per[d.id].count += c;
        if (c > 0) per[d.id].clients++;
      });
    });
    var list = Object.keys(per).filter(function (id) { return ANGLES[id] && per[id].clients > 0; })
      .map(function (id) { return per[id]; })
      .sort(function (a, b) { return (b.clients - a.clients) || (b.count - a.count); })
      .slice(0, limit);

    var posts = list.map(function (p) {
      var A = ANGLES[p.id];
      var body = [];
      body.push(A.hook);
      body.push('');
      if (p.clients > 0) body.push('ده اللي ظهر في ' + arN(p.clients) + ' تشخيص اتعمل، و' + arN(p.count) + ' إشارة على المحور ده.');
      body.push('');
      body.push('اعمل الحاجات دي:');
      A.steps.forEach(function (st, i) { body.push(arN(i + 1) + '. ' + st); });
      return { dim: p.id, dimName: DIM_AR[p.id] || p.id, title: A.title, body: body.join('\n'), signals: p.count, clients: p.clients };
    });

    /* نقطة العبور: أي نص بيوصل لحد برّه لازم يعدّي منها */
    if (window.RakzaCrossing) {
      posts = posts.map(function (p) {
        var g = window.RakzaCrossing.cross('post', p.title + '\n' + p.body);
        return g.ok ? p : { dim: p.dim, dimName: p.dimName, title: p.title, body: p.body, blocked: (g.hits || []).map(function (h) { return h.why; }) };
      });
    }
    return { ok: posts.length > 0, posts: posts, scanned: analyses.length, dims: list.length };
  }

  return { VERSION: VERSION, build: build, ANGLES: ANGLES, DIM_AR: DIM_AR, arN: arN };
})();

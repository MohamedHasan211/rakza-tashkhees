/* ui-part2.js — كروت التقرير (الجزء التاني من الواجهة).
   الكروت هنا بتاخد أدواتها من الوسيط اللي بيبعته ui.js وقت التشغيل،
   فمفيش نسخة تانية من الحالة ولا من الحساب. الترتيب في index.html: الملف ده قبل ui.js. */
window.RakzaUICards = function (B) {
  'use strict';
  var el = B.el, api = B.api, toast = B.toast, ar = B.ar, fmtDate = B.fmtDate,
      nowISO = B.nowISO, saveNow = B.saveNow, render = B.render, state = B.state;

  function correctionsCard(rec) {
    var C = window.RakzaCorrections;
    if (!C) return el('div');
    var sum = C.summary(rec);
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'تصحيحاتي على العميل ده' }),
      el('p', { class: 'hint', text: 'كل مرة تعدّل حاجة البرنامج طلّعها (إجابة، سؤال، سعر، نص، خطة) بتتسجل هنا. الرقم المفروض ينزل مع الوقت — يعني البرنامج بيتعلم من تصحيحك مش بيكرّره.' }),
      el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
        el('div', { class: 'qhelp-head', text: 'العدد' }),
        el('div', { text: sum.line })
      ])
    ]);

    var fKind = el('select', { class: 'inp inp-wide' });
    Object.keys(C.KINDS).forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = C.KINDS[k]; fKind.appendChild(o);
    });
    var fNote = el('input', { type: 'text', class: 'inp inp-wide', placeholder: 'التصحيح كان إيه؟ (اختياري)', 'data-fkey': 'corr:note' });
    card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('span', { class: 'tag', text: 'نوع التصحيح' }), fKind, fNote,
      el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
        var res = C.bump(rec, fKind.value, { at: nowISO(), note: fNote.value });
        if (!res.ok) { toast(res.why.join(' · ')); return; }
        rec.updatedAt = nowISO();
        saveNow();
        render();
        toast('اتسجل — بقى ' + ar(res.count) + ' تصحيح');
      } }, [document.createTextNode('سجّل تصحيح')])
    ]));

    var rows = (rec.corrections || []).slice(-5);
    if (rows.length) {
      var box = el('div', { style: 'margin-top:8px' });
      rows.forEach(function (c) {
        box.appendChild(el('div', { class: 'hint', text: fmtDate(c.at) + ' · ' + (C.KINDS[c.kind] || c.kind) + (c.note ? ' · ' + c.note : '') }));
      });
      card.appendChild(box);
    }
    return card;
  }

  return { correctionsCard: correctionsCard };
};

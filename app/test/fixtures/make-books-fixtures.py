#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مولّد فيكستشرات الكتب: PDF عربي سليم، PDF عربي طبقة نصه بايظة، وEPUB عربي.
بيتشغّل مرة وينتج ملفات صغيرة تتسجل في الريبو:
    python3 make-books-fixtures.py
الملفات:
    ar-book.pdf        — صفحتين عربي، خط CID مع خريطة ToUnicode، النص مرسوم من اليمين (زي الملفات الحقيقية)
    ar-scrambled.pdf   — نفس الشكل بس الخريطة بتربط الأكواد بحروف لاتينية غلط (طبقة نص بايظة)
    ar-shifted.pdf     — خريطة مزحلقة حرف واحد: كلام عربي شكله سليم وهو غلط (لازم يترفض)
    ar-numbers.pdf     — سنين ونسب وأرقام بفواصل (لازم تطلع زي ما هي، مش معكوسة)
    ar-book.epub       — كتاب إلكتروني عربي بفصلين
"""
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))


def build_pdf(path, lines, mapping):
    """lines: قائمة سطور، كل سطر قائمة (حرف، كود). mapping: كود → حرف يونيكود (أو نص لاتيني غلط)."""
    objs = {}

    def cmap_bytes():
        out = ["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
               "/CMapName /Test def", "/CMapType 2 def",
               "1 begincodespacerange", "<0000> <FFFF>", "endcodespacerange"]
        items = sorted(mapping.items())
        for i in range(0, len(items), 100):
            chunk = items[i:i + 100]
            out.append("%d beginbfchar" % len(chunk))
            for code, uni in chunk:
                dst = ''.join('%04X' % ord(c) for c in uni)
                out.append("<%04X> <%s>" % (code, dst))
            out.append("endbfchar")
        out += ["endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end"]
        return '\n'.join(out).encode('ascii')

    def content_bytes():
        parts = []
        y = 760
        for line in lines:
            parts.append('BT /F1 14 Tf 1 0 0 1 60 %d Tm' % y)
            # زي الملفات الحقيقية: الحروف مرسومة بالترتيب المرئي من الشمال لليمين،
            # والسطر نفسه مقلوب قبل الرسم (آخر حرف منطقي هو أول حرف مرسوم)
            x = 60
            for ch, code in line:
                parts.append('1 0 0 1 %d %d Tm <%04X> Tj' % (x, y, code))
                x += 7
            parts.append('ET')
            y -= 30
        return '\n'.join(parts).encode('ascii')

    cm = cmap_bytes()
    ct = content_bytes()
    objs[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objs[2] = b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>"
    objs[3] = b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"
    objs[4] = b"<< /Type /Font /Subtype /Type0 /BaseFont /AAAAAA+TestArabic /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 7 0 R >>"
    objs[5] = b"<< /Length %d >>\nstream\n" % len(ct) + ct + b"\nendstream"
    objs[6] = b"<< /Type /Font /Subtype /CIDFontType2 /BaseFont /AAAAAA+TestArabic /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 1000 >>"
    objs[7] = b"<< /Length %d >>\nstream\n" % len(cm) + cm + b"\nendstream"

    out = bytearray(b"%PDF-1.4\n")
    offsets = {}
    for num in sorted(objs):
        offsets[num] = len(out)
        out += b"%d 0 obj\n" % num + objs[num] + b"\nendobj\n"
    xref_at = len(out)
    out += b"xref\n0 %d\n" % (len(objs) + 1)
    out += b"0000000000 65535 f \n"
    for num in sorted(objs):
        out += b"%010d 00000 n \n" % offsets[num]
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref_at)
    open(path, 'wb').write(bytes(out))


def codes_for(text, mapping):
    """بيحوّل نص عربي لأكواد الخط، وبيضيف الخريطة. النص المرسوم بيرجع بترتيب الرسم (من اليمين)."""
    out = []
    for ch in text:
        if ch == ' ':
            mapping[0x0020] = ' '
            out.append((' ', 0x0020))
            continue
        code = None
        for c, u in mapping.items():
            if u == ch:
                code = c
                break
        if code is None:
            code = max([k for k in mapping if k != 0x0020] or [0]) + 1
            mapping[code] = ch
        out.append((ch, code))
    return out


def visual_order(row):
    """ترتيب الرسم زي محرك bidi حقيقي: مقاطع العربي بتتعكس، والأرقام واللاتيني بيفضل زي ما هو،
    وبعدين ترتيب المقاطع نفسه بيتعكس. ده اللي بيخلي الرقم على الشاشة صح وهو جوّه سطر عربي."""
    runs = []
    cur = []
    cur_kind = None
    for ch, code in row:
        kind = 'ar' if '\u0600' <= ch <= '\u06FF' else ('num' if (ch.isdigit() or ch in ',.' or ch == '٪') else 'other')
        if kind != cur_kind and cur:
            runs.append((cur_kind, cur))
            cur = []
        cur_kind = kind
        cur.append((ch, code))
    if cur:
        runs.append((cur_kind, cur))
    out = []
    for kind, chunk in reversed(runs):
        if kind == 'ar':
            out.extend(reversed(chunk))
        else:
            out.extend(chunk)
    return out


def main():
    # ١) PDF عربي سليم: كل حرف ليه كود، والخريطة بترجّعه لحرفه
    mapping = {}
    sentences = [
        'العرض في السوق المصري بيتحسم بالسعر قبل القيمة',
        'المندوب اللي بيسأل قبل ما يعرض بيفوز أكتر',
        'الخصم بيدفع العميل يطلب تاني',
    ]
    lines = []
    for s in sentences:
        row = codes_for(s, mapping)
        lines.append(visual_order(row))
    build_pdf(os.path.join(HERE, 'ar-book.pdf'), lines, mapping)

    # ٢) نفس الشكل بس الخريطة غلط: الأكواد بترجع حروف لاتينية مش كلمات
    bad = {}
    garbage = ['Ã', '©', '¶', '§', '¨', 'ª', '«', '¬', '®', '¯', '°', '±']
    code = 1
    lines2 = []
    for s in sentences:
        row = []
        for ch in s:
            if ch == ' ':
                bad[0x0020] = ' '
                row.append((' ', 0x0020))
                continue
            bad[code] = garbage[code % len(garbage)]
            row.append((ch, code))
            code += 1
        lines2.append(visual_order(row))
    build_pdf(os.path.join(HERE, 'ar-scrambled.pdf'), lines2, bad)

    # ٢ب) خريطة مزحلقة: كل كود بيرجّع الحرف اللي بعده في الأبجدية — كلام عربي شكله سليم وهو غلط
    alpha = [chr(c) for c in range(0x0621, 0x064B)]
    mapping3 = {}
    lines3 = []
    for s in sentences:
        row = codes_for(s, mapping3)
        lines3.append(visual_order(row))
    shifted = {}
    for code, ch in mapping3.items():
        if code == 0x0020:
            shifted[code] = ' '
            continue
        try:
            i = alpha.index(ch)
        except ValueError:
            shifted[code] = ch
            continue
        shifted[code] = alpha[(i + 1) % len(alpha)]
    build_pdf(os.path.join(HERE, 'ar-shifted.pdf'), lines3, shifted)

    # ٢ج) أرقام عربية: سنين ونسب وأرقام بفواصل — لاختبار إن الأرقام مابتتعكسش
    mapping4 = {}
    lines4 = []
    for s in ['سنة 1990 كان 40٪ من 250 عميل', 'المجموع 1,250 جنيه في 2019']:
        row = codes_for(s, mapping4)
        lines4.append(visual_order(row))
    build_pdf(os.path.join(HERE, 'ar-numbers.pdf'), lines4, mapping4)

    # ٣) EPUB عربي: فصلين
    epub = os.path.join(HERE, 'ar-book.epub')
    with zipfile.ZipFile(epub, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('mimetype', 'application/epub+zip')
        z.writestr('META-INF/container.xml',
                   '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
                   '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr('OEBPS/content.opf',
                   '<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">'
                   '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>البيع بالقيمة</dc:title></metadata>'
                   '<manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>'
                   '<item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/></manifest>'
                   '<spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>')
        z.writestr('OEBPS/ch1.xhtml',
                   '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>الفصل الأول</title></head>'
                   '<body><h1>السعر مش القيمة</h1>'
                   '<p>العميل اللي بيقول غالي مش بيقول رقم، بيقول إنه مش شايف فرق.</p>'
                   '<p>المندوب اللي بيسأل «غالي بالنسبة لإيه» قبل ما يدافع بيعرف يقارن.</p></body></html>')
        z.writestr('OEBPS/ch2.xhtml',
                   '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>الفصل الثاني</title></head>'
                   '<body><h1>المتابعة بعد العرض</h1>'
                   '<p>أرخص تغيير في المسار كله هو متابعة بعد عرض السعر.</p></body></html>')
    print('اتكتبت: ar-book.pdf · ar-scrambled.pdf · ar-book.epub في', HERE)


if __name__ == '__main__':
    main()

# -*- coding: utf-8 -*-
"""تحويل فويس نوت لمكتوب — بيشتغل على الجهاز بس، مفيش أي حاجة بتطلع للنت.
الاستخدام:  python transcribe.py "path\\to\\audio.ogg"
أو اسحب ملف الصوت على transcribe.bat
"""
import os
import sys

def out(s):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    print(s)

def main():
    if len(sys.argv) > 1:
        path = sys.argv[1]
    else:
        path = input("Drop the audio file here then press Enter: ").strip().strip('"')
    path = path.strip().strip('"')
    if not path or not os.path.exists(path):
        out("مش لاقي الملف: " + str(path))
        return 1

    model_name = os.environ.get("RAKZA_MODEL", "large-v3")
    out("بجهّز الموديل (" + model_name + ") على المعالج. أول مرة بياخد وقت في التحميل…")

    from faster_whisper import WhisperModel
    model = WhisperModel(model_name, device="cpu", compute_type="int8")

    out("بفرّغ الصوت…")
    segments, info = model.transcribe(
        path,
        language="ar",
        vad_filter=True,
        beam_size=5,
        condition_on_previous_text=False,
    )
    lines = []
    for seg in segments:
        lines.append(seg.text.strip())
    text = "\n".join([l for l in lines if l])

    base = os.path.splitext(path)[0]
    txt_path = base + ".txt"
    with open(txt_path, "w", encoding="utf-8") as f:
        f.write(text)

    out("")
    out(text)
    out("")
    out("اتحفظ في: " + txt_path)
    out("انسخ النص ده وحطه في خانة «تصميم الفورم» في الأداة.")
    return 0

if __name__ == "__main__":
    sys.exit(main())

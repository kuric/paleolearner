#!/usr/bin/env python3
"""Перекодування аудіо-кліпів із MP3 (48 kbps) у Opus (24 kbps, `-application voip`).

Для 3708 коротких фраз (≈1.9 с) це зрізає ~64% розміру: 42.2 МБ → 15.1 МБ.
Opus підтримується всіма сучасними WebView (Chromium 72+, WebKit) і на
Android, і у браузері, і в Tauri WebView.

Що робить скрипт (ідемпотентно):
  • читає `audio_clips.file_path` з `src-tauri/resources/ainu.sqlite`;
  • для кожного `audio/<hash>.mp3` генерує `audio/<hash>.opus` у
    `public/audio/` і `src-tauri/resources/audio/` (через `ffmpeg`);
  • оновлює `file_path` → `audio/<hash>.opus`, `mime_type` → `audio/opus`;
  • старі `.mp3` видаляє з обох каталогів (якщо всі файли успішно перекодовані);
  • дублює оновлену БД у `public/ainu.sqlite`.

Увага: після переходу на embedded-асети єдиним місцем для аудіо є
`public/audio/` (Quasar копіює його у `dist/spa/audio/`). `src-tauri/resources/audio`
більше не входить в APK (див. `bundle.resources` у `tauri.conf.json`) — тримаємо
його синхронним лише для dev-сумісності / старих скриптів.

Запуск:
  python3 tools/reencode_audio_opus.py [шлях/до/ainu.sqlite] [--bitrate 24k] [--keep-mp3]
"""
from __future__ import annotations

import os
import shutil
import sqlite3
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SRC = os.path.join(ROOT, "src-tauri", "resources", "ainu.sqlite")
DIRS = [
    os.path.join(ROOT, "public", "audio"),
    os.path.join(ROOT, "src-tauri", "resources", "audio"),
]
DEFAULT_BITRATE = "24k"


def encode_one(src_mp3: str, dst_opus: str, bitrate: str) -> bool:
    cmd = [
        "ffmpeg",
        "-v", "error",
        "-y",
        "-i", src_mp3,
        "-c:a", "libopus",
        "-b:a", bitrate,
        "-application", "voip",
        "-vbr", "on",
        dst_opus,
    ]
    try:
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return os.path.exists(dst_opus) and os.path.getsize(dst_opus) > 0
    except Exception:
        return False


def main() -> int:
    args = sys.argv[1:]
    bitrate = DEFAULT_BITRATE
    keep_mp3 = False
    if "--bitrate" in args:
        i = args.index("--bitrate")
        bitrate = args[i + 1]
        del args[i : i + 2]
    if "--keep-mp3" in args:
        keep_mp3 = True
        args.remove("--keep-mp3")
    db_path = os.path.abspath(args[0]) if args else DEFAULT_SRC

    if not os.path.exists(db_path):
        print(f"❌ Не знайдено БД: {db_path}")
        return 1
    if not shutil.which("ffmpeg"):
        print("❌ Не знайдено ffmpeg")
        return 1

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    rows = cur.execute("SELECT phrase_key, file_path, mime_type FROM audio_clips").fetchall()

    # Пропускаємо вже перекодовані (file_path закінчується на .opus)
    todo = [
        (k, p, m)
        for k, p, m in rows
        if p and not p.endswith(".opus")
    ]
    print(f"audio_clips: {len(rows)} рядків; до перекодування: {len(todo)}")

    if not todo:
        print("✅ Уже все в Opus.")
        return 0

    ok = 0
    fail = 0
    updated: list[tuple[int, str, str]] = []  # id-like: phrase_key, file_path, mime
    for idx, (key, rel_path, _mime) in enumerate(todo, 1):
        base = os.path.basename(rel_path)
        stem, _ext = os.path.splitext(base)
        src_mp3 = None
        for d in DIRS:
            cand = os.path.join(d, base)
            if os.path.exists(cand):
                src_mp3 = cand
                break
        if src_mp3 is None:
            fail += 1
            continue
        dst_opus_rel = os.path.join(os.path.dirname(rel_path), f"{stem}.opus").replace("\\", "/")
        # Кодируемо з першого наявного каталогу, результат кладемо в обидва.
        tmp_out = os.path.join(DIRS[0], f"{stem}.opus")
        if not encode_one(src_mp3, tmp_out, bitrate):
            fail += 1
            continue
        for d in DIRS:
            out = os.path.join(d, f"{stem}.opus")
            if os.path.abspath(out) != os.path.abspath(tmp_out):
                shutil.copyfile(tmp_out, out)
        updated.append((key, dst_opus_rel, "audio/opus"))
        ok += 1
        if ok % 200 == 0 or idx == len(todo):
            print(f"[{idx}/{len(todo)}] ok={ok} fail={fail}")

    if fail:
        print(f"⚠️ Не вдалося перекодувати {fail} файлів — БД не змінюємо, mp3 лишаємо.")
        conn.close()
        return 1

    cur.executemany(
        "UPDATE audio_clips SET file_path = ?, mime_type = ? WHERE phrase_key = ?",
        [(p, m, k) for k, p, m in updated],
    )
    conn.commit()
    conn.close()

    if not keep_mp3:
        removed = 0
        for d in DIRS:
            if not os.path.isdir(d):
                continue
            for fn in os.listdir(d):
                if fn.endswith(".mp3"):
                    os.remove(os.path.join(d, fn))
                    removed += 1
        print(f"🧹 Видалено .mp3: {removed}")

    # синхронізуємо public/ainu.sqlite
    sibling = os.path.join(ROOT, "public", "ainu.sqlite")
    if os.path.exists(sibling) and os.path.abspath(sibling) != db_path:
        shutil.copyfile(db_path, sibling)

    print(f"✅ Перекодовано {ok} файлів у Opus ({bitrate}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
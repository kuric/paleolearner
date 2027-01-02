#!/usr/bin/env python3
"""Перевірка, що JSON-файли контенту на місці для ВСІХ записів із `ainu.sqlite`.

Після optimize-а (`tools/optimize_ainu_db.py` + `tools/export_content_files.py`)
колонки `lessons.content` і `texts.content` у БД = NULL, а сам контент лежить
у `public/content/lessons/<id>.json` і `public/content/texts/<id>.json`.
Якщо файл загубився (не експортувався / інший id після перегенерації БД),
урок на пристрої відкриється порожнім. Цей скрипт ловить це ще до збірки.

Використання:
  python3 tools/check_content_files.py [шлях/до/ainu.sqlite] [--dir <content>]
Коди виходу: 0 — усе на місці, 1 — бракує файлів (друкує перелік).
"""
from __future__ import annotations

import os
import re
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB = os.path.join(ROOT, "src-tauri", "resources", "ainu.sqlite")
DEFAULT_CONTENT = os.path.join(ROOT, "public", "content")


def safe_name(value: str) -> str:
    """Те саме перетворення, що й `safe_name` у `tools/export_content_files.py`."""
    return re.sub(r"[^a-zA-Z0-9._-]", "_", value)


def main() -> int:
    args = sys.argv[1:]
    content_dir = DEFAULT_CONTENT
    if "--dir" in args:
        i = args.index("--dir")
        content_dir = os.path.abspath(args[i + 1])
        del args[i : i + 2]
    db_path = args[0] if args else DEFAULT_DB
    db_path = os.path.abspath(db_path)

    if not os.path.exists(db_path):
        print(f"❌ Не знайдено БД: {db_path}")
        return 1
    if not os.path.isdir(content_dir):
        print(f"❌ Не знайдено каталог контенту: {content_dir}")
        return 1

    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cur = conn.cursor()

    def check(kind: str, rows: list[tuple[str, object]]) -> list[str]:
        missing = []
        for item in rows:
            (rid,) = item
            p = os.path.join(content_dir, kind, f"{safe_name(rid)}.json")
            if not os.path.exists(p):
                missing.append(p)
        return missing

    lessons = cur.execute("SELECT id FROM lessons").fetchall()
    texts = cur.execute("SELECT id FROM texts").fetchall()
    # audio файли: `audio_clips.file_path` = `audio/<hash>.opus` (або `.mp3` у старих БД)
    audio_rows = cur.execute("SELECT file_path FROM audio_clips").fetchall()
    conn.close()

    missing_lessons = check("lessons", lessons)
    missing_texts = check("texts", texts)
    missing_audio = []
    for (rel_path,) in audio_rows:
        if not rel_path:
            continue
        p = os.path.join(os.path.dirname(content_dir), rel_path)
        if not os.path.exists(p):
            missing_audio.append(rel_path)

    total = len(lessons) + len(texts) + len(audio_rows)
    missing = missing_lessons + missing_texts + missing_audio
    print(
        f"Контент: уроки {len(lessons)} / тексти {len(texts)} / аудіо {len(audio_rows)} "
        f"(очікується {total} файлів у {content_dir})"
    )
    if missing:
        print(f"❌ Бракує {len(missing)} файлів (перші 10):")
        for p in missing[:10]:
            print(f"   • {p}")
        print(
            "   Причина: `tools/export_content_files.py` не прогнано після зміни БД, "
            "або id у БД не збігається з іменами файлів."
        )
        print("   Перегенеруйте: python3 tools/export_content_files.py && pnpm run build")
        print("   Для аудіо: python3 tools/reencode_audio_opus.py (якщо в БД ще .mp3).")
        return 1
    print("✅ Усі файли контенту на місці.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
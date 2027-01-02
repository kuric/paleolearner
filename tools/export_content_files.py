#!/usr/bin/env python3
"""Експорт важкого контенту з `ainu.sqlite` у окремі файли (план `OptimizeDB.md`).

Чому: один запис у БД тягне весь контент у RAM, а окремі файли читаються
на вимогу (lazy loading) — при відкритті уроку читається лише його ~15 КБ,
інші файли просто лежать на диску. Тому:

  • `lessons.content` → `content/lessons/<id>.json` (розпакований JSON,
    метадані уроку — у колонках таблиці lessons, а не в файлі);
  • `texts.content`   → `content/texts/<id>.json` (розпакований компактний JSON);
  • `audio/*.opus`    → уже окремі файли (mp3 перекодовано в opus), у БД лише `file_path`.

Файли пишуться **лише** в `public/content/...` (їх копіює у `dist/spa/`
Quasar/Vite, а Tauri вбудовує у frontendDist → `libaynu_itak.so` на Android).
Дублювання у `src-tauri/resources/content/` прибрано (+5.5 МБ у APK).

У БД колонки `lessons.content` та `texts.content` після цього чистяться
(NULL) — контент читається лише з файлів. Словник/лексикон лишаються
в SQLite (виняток із плану — вони невеликі).

Запуск: python3 tools/export_content_files.py [шлях/до/ainu.sqlite]
"""
from __future__ import annotations

import json
import os
import sqlite3
import sys
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SRC = os.path.join(ROOT, "src-tauri", "resources", "ainu.sqlite")
OUT_DIRS = [
    # Єдине місце: Quasar/Vite копіює public/content → dist/spa/content,
    # а Tauri вбудовує dist/spa як embedded-асети (без дублю у bundle.resources).
    os.path.join(ROOT, "public", "content"),
]


def unpack(raw) -> dict | None:
    if raw is None:
        return None
    if isinstance(raw, (bytes, bytearray)):
        try:
            raw = zlib.decompress(bytes(raw)).decode("utf-8")
        except zlib.error:
            raw = bytes(raw).decode("utf-8")
    if isinstance(raw, str):
        if raw == "":
            return None
        return json.loads(raw)
    return raw


def safe_name(value: str) -> str:
    return "".join(ch if ch.isalnum() or ch in "-_." else "_" for ch in value)


def write_all(rel_path: str, text: str) -> None:
    for base in OUT_DIRS:
        path = os.path.join(base, rel_path)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)


def dump_lesson(conn: sqlite3.Connection, lesson_id: str, raw) -> bool:
    obj = unpack(raw)
    if obj is None:
        return False
    # метадані беруться з колонок lessons — прибираємо їх із файлу
    if isinstance(obj, dict):
        for k in ("id", "number", "level", "title", "ainuTitle", "summary"):
            obj.pop(k, None)
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    write_all(os.path.join("lessons", f"{safe_name(lesson_id)}.json"), text)
    return True


def dump_text(conn: sqlite3.Connection, text_id: str, raw) -> bool:
    obj = unpack(raw)
    if obj is None:
        return False
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    write_all(os.path.join("texts", f"{safe_name(text_id)}.json"), text)
    return True


def main() -> int:
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    if not os.path.exists(src):
        print(f"❌ Не знайдено БД: {src}")
        return 1

    conn = sqlite3.connect(src)
    cur = conn.cursor()

    lessons = cur.execute("SELECT id, content FROM lessons").fetchall()
    texts = cur.execute("SELECT id, content FROM texts").fetchall()

    n_lessons = n_texts = 0
    for lesson_id, raw in lessons:
        # content може бути NULL (уже експортований раніше) — файл тоді лишається
        if raw is None:
            continue
        if dump_lesson(conn, lesson_id, raw):
            n_lessons += 1
    for text_id, raw in texts:
        if raw is None:
            continue
        if dump_text(conn, text_id, raw):
            n_texts += 1

    # контент у БД більше не потрібен — читаємо з файлів
    cur.execute("UPDATE lessons SET content = NULL WHERE content IS NOT NULL")
    cur.execute("UPDATE texts SET content = NULL WHERE content IS NOT NULL")
    conn.commit()

    # перевірка: усі файли на місці
    missing = []
    for base in OUT_DIRS:
        for lesson_id, _ in lessons:
            p = os.path.join(base, "lessons", f"{safe_name(lesson_id)}.json")
            if not os.path.exists(p):
                missing.append(p)
        for text_id, _ in texts:
            p = os.path.join(base, "texts", f"{safe_name(text_id)}.json")
            if not os.path.exists(p):
                missing.append(p)
    conn.close()

    print(
        f"✅ Експортовано: уроків {n_lessons}, текстів {n_texts} -> "
        f"{OUT_DIRS[0]} (і {OUT_DIRS[1]})"
    )
    if missing:
        print(f"⚠ Бракує файлів: {len(missing)} (напр. {missing[0]})")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

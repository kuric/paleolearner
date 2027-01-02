#!/usr/bin/env python3
"""Збірка `ainu.sqlite` з `public/ainu-content.js` (веб-контент).

Підтримує обидва формати значень content:
  • старий — звичайний JSON-рядок;
  • новий — `gzip:<base64>` (експорт після оптимізації, див. export_web_content.mjs).

Після створення БД прогоняється `tools/optimize_ainu_db.py`:
  - аудіо -> файли `public/audio/*.mp3` і `src-tauri/resources/audio/*.mp3` (далі reencode_audio_opus.py)
    + таблиця `audio_clips.file_path`;
  - стиснення JSON (zlib), чистка null/дублікатів, VACUUM.
"""
import base64
import gzip
import json
import os
import sqlite3
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "public", "ainu-content.js")
TARGETS = [
    os.path.join(ROOT, "src-tauri", "resources", "ainu.sqlite"),
    os.path.join(ROOT, "public", "ainu.sqlite"),
]


def decode_content(raw):
    """`gzip:<base64>` -> JSON-рядок; інакше — як є."""
    if isinstance(raw, str) and raw.startswith("gzip:"):
        return gzip.decompress(base64.b64decode(raw[5:])).decode("utf-8")
    return raw


def expand_text(obj):
    """Компактний текст `{m, l}` (export_web_content.mjs) -> повний TextContent.

    Рядок: [id, no, transcription, tokens, translation, japanese, translationUkrainian]
    Токен: [surface, uk, lemma, named, gloss, bound, ukrainian]
    Відсутній хвіст масиву — це null (оптимізатор обрізає саме null-и).
    """
    if not isinstance(obj, dict) or "l" not in obj or "m" not in obj:
        return obj
    lines = []
    for ln in obj["l"]:
        arr = list(ln) + [None] * (7 - len(ln))
        tokens = []
        for tk in arr[3] or []:
            t = list(tk) + [None] * (7 - len(tk))
            surface = t[0] or ""
            tokens.append(
                {
                    "surface": surface,
                    "uk": t[1] or surface,
                    "lemma": t[2],
                    "named": t[3],
                    "gloss": t[4],
                    "bound": bool(t[5]) if t[5] is not None else False,
                    "ukrainian": t[6],
                }
            )
        lines.append(
            {
                "id": arr[0] or "",
                "no": arr[1] or "",
                "transcription": arr[2] or "",
                "tokens": tokens,
                "translation": arr[4],
                "japanese": arr[5],
                "translationUkrainian": arr[6],
            }
        )
    return {**obj["m"], "lines": lines, "lineCount": len(lines)}


def main() -> int:
    with open(SOURCE, "r", encoding="utf-8") as f:
        raw = f.read().strip()

    idx = raw.find("{")
    end = raw.rfind("}")
    if idx == -1 or end == -1:
        raise ValueError("Не знайдено JSON-об'єкт у public/ainu-content.js")
    data = json.loads(raw[idx : end + 1])

    os.makedirs(os.path.dirname(TARGETS[0]), exist_ok=True)

    lesson_content = data.get("lessonContent", {})
    text_content = data.get("textContent", {})

    for db_path in TARGETS:
        if os.path.exists(db_path):
            os.remove(db_path)

        conn = sqlite3.connect(db_path)
        cur = conn.cursor()

        # 1. Таблиця language_meta
        cur.execute(
            """
            CREATE TABLE language_meta (
                code TEXT PRIMARY KEY,
                name_uk TEXT NOT NULL,
                name_en TEXT NOT NULL
            )
            """
        )
        cur.execute(
            "INSERT INTO language_meta (code, name_uk, name_en) VALUES (?, ?, ?)",
            ("ainu", "Айнська", "Ainu"),
        )

        # 2. Таблиця lessons
        lessons = data.get("lessons", [])
        if lessons:
            cols = [k for k in lessons[0].keys() if k != "content"]
            col_defs = ", ".join(
                f'"{c}" INTEGER' if isinstance(lessons[0][c], int) else f'"{c}" TEXT'
                for c in cols
            )
            cur.execute(f'CREATE TABLE lessons ({col_defs}, "content" TEXT)')
            placeholders = ", ".join(["?"] * (len(cols) + 1))
            col_names = ", ".join(f'"{c}"' for c in cols) + ', "content"'
            for row in lessons:
                vals = [
                    json.dumps(row.get(c), ensure_ascii=False)
                    if isinstance(row.get(c), (dict, list))
                    else row.get(c)
                    for c in cols
                ]
                vals.append(decode_content(lesson_content.get(row["id"], "")))
                cur.execute(f"INSERT INTO lessons ({col_names}) VALUES ({placeholders})", vals)

        # 3. Таблиця datasets
        datasets = data.get("datasets", {})
        cur.execute("CREATE TABLE datasets (id TEXT PRIMARY KEY, content TEXT)")
        for ds_id, ds_val in datasets.items():
            val_str = (
                ds_val
                if isinstance(ds_val, str)
                else json.dumps(ds_val, ensure_ascii=False)
            )
            cur.execute(
                "INSERT INTO datasets (id, content) VALUES (?, ?)",
                (ds_id, decode_content(val_str)),
            )

        # 4. Таблиця texts
        texts = data.get("texts", [])
        if texts:
            t_cols = [k for k in texts[0].keys() if k != "content"]
            t_col_defs = ", ".join(
                f'"{c}" INTEGER' if isinstance(texts[0][c], int) else f'"{c}" TEXT'
                for c in t_cols
            )
            cur.execute(f'CREATE TABLE texts ({t_col_defs}, "content" TEXT)')
            placeholders = ", ".join(["?"] * (len(t_cols) + 1))
            col_names = ", ".join(f'"{c}"' for c in t_cols) + ', "content"'
            for row in texts:
                vals = [
                    json.dumps(row.get(c), ensure_ascii=False)
                    if isinstance(row.get(c), (dict, list))
                    else row.get(c)
                    for c in t_cols
                ]
                raw_text = decode_content(text_content.get(row["id"], ""))
                try:
                    obj = json.loads(raw_text) if raw_text else None
                    if isinstance(obj, dict) and "l" in obj and "m" in obj:
                        raw_text = json.dumps(expand_text(obj), ensure_ascii=False)
                except (TypeError, ValueError):
                    pass
                vals.append(raw_text)
                cur.execute(f"INSERT INTO texts ({col_names}) VALUES ({placeholders})", vals)

        # 5. audio_clips (шляхи до файлів, без аудіо-байтів у БД)
        audio_paths = data.get("audioPaths", {})
        cur.execute(
            """
            CREATE TABLE audio_clips (
                phrase_key TEXT PRIMARY KEY,
                original_text TEXT NOT NULL DEFAULT '',
                mime_type TEXT NOT NULL DEFAULT 'audio/opus',
                file_path TEXT NOT NULL DEFAULT ''
            )
            """
        )
        cur.executemany(
            "INSERT INTO audio_clips (phrase_key, original_text, mime_type, file_path) VALUES (?, ?, ?, ?)",
            [
                (k, k, "audio/opus" if p.endswith(".opus") else "audio/mpeg", p)
                for k, p in audio_paths.items()
                if p
            ],
        )

        conn.commit()
        conn.close()
        print(
            f"✅ Згенеровано: {db_path} (уроків: {len(lessons)}, текстів: {len(texts)}, "
            f"датасетів: {len(datasets)}, аудіо: {len(audio_paths)})"
        )

    # Оптимізація: стиснення, чистка, VACUUM (аудіо вже без blob — скрипт лише
    # зафіксує його наявність).
    opt = os.path.join(ROOT, "tools", "optimize_ainu_db.py")
    if os.path.exists(opt):
        rc = subprocess.call([sys.executable, opt, TARGETS[0]])  # type: ignore[arg-type]
        if rc == 0:
            # Друга копія (public/ainu.sqlite) має бути ідентичною
            import shutil

            shutil.copyfile(TARGETS[0], TARGETS[1])
            print(f"✅ Оптимізовано й скопійовано: {TARGETS[1]}")

    # Виносимо контент уроків/текстів у окремі файли (lazy loading, OptimizeDB.md)
    exp = os.path.join(ROOT, "tools", "export_content_files.py")
    if os.path.exists(exp):
        subprocess.call([sys.executable, exp, TARGETS[0]])  # type: ignore[arg-type]
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

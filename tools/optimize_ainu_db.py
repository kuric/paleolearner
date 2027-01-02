#!/usr/bin/env python3
"""Оптимізація мовної бази `ainu.sqlite` за планом `OptimizeDB.md`.

Що робить скрипт (ідемпотентно, вхід — `src-tauri/resources/ainu.sqlite`):

  1. Аудіо. Виносить `audio_clips.audio_blob` у файли
     `public/audio/<sha1>.mp3` (веб-режим / dist) і
     `src-tauri/resources/audio/<sha1>.mp3` (Tauri-ресурс).
     У таблиці лишається тільки `file_path` (відносний шлях).
     Далі `tools/reencode_audio_opus.py` перекодовує mp3->opus (~60% менше).

  2. Датасети (`datasets.content`):
       - прибирає null-поля з кожного запису;
       - прибирає дублікати перекладів (`translation` == `meaningEn`,
         `ukrainian` == `meaningUa`);
       - скорочує ключі (dictionary: t/en/uk/g/h, lexicon: l/c/p/dt/g/uk);
       - компактний JSON без пробілів.

  3. Уроки (`lessons.content`): прибирає метадані, що вже лежать у колонках
     таблиці (`id`, `number`, `level`, `title`, `ainuTitle`, `summary`).

  4. Тексти корпусу (`texts.content`): компактний формат — масиви рядків і
     токенів (`l` / `m`) замість об'єктів із довгими ключами, без null-полів.

  5. Стиснення: `lessons.content`, `datasets.content`, `texts.content`
     стискаються zlib (zlib.compress, рівень 9) і пишуться в колонку `content`
     як BLOB. Маркер формату: перший байт 0x78 (zlib) — на відміну від
     TEXT-рядків, які завжди починаються з `{` / `[`.

  6. Перебудова файлу: `VACUUM` з `PRAGMA page_size = 1024`.

Запуск:  python3 tools/optimize_ainu_db.py [шлях/до/ainu.sqlite]
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sqlite3
import sys
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SRC = os.path.join(ROOT, "src-tauri", "resources", "ainu.sqlite")
AUDIO_DIRS = [
    os.path.join(ROOT, "public", "audio"),
    os.path.join(ROOT, "src-tauri", "resources", "audio"),
]
ZLIB_LEVEL = 9


def is_compressed(raw) -> bool:
    """BLOB від zlib: 0x78 + FLG (0x01/0x5e/0x9c/0xda — рівні стиснення 0-3)."""
    return (
        isinstance(raw, (bytes, bytearray))
        and len(raw) > 2
        and raw[0] == 0x78
        and raw[1] in (0x01, 0x5E, 0x9C, 0xDA)
    )


def pack_json(obj) -> bytes:
    """Компактний JSON -> zlib BLOB."""
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return zlib.compress(data, ZLIB_LEVEL)


def unpack_json(raw):
    """Читає JSON із TEXT або zlib-BLOB (потрібно лише скриптам, застосунок
    робить те саме у `src/boot/database.ts`)."""
    if is_compressed(raw):
        return json.loads(zlib.decompress(bytes(raw)).decode("utf-8"))
    if isinstance(raw, (bytes, bytearray)):
        raw = raw.decode("utf-8")
    return json.loads(raw)


# ---------------------------------------------------------------------------
# 1. Аудіо -> файли
# ---------------------------------------------------------------------------

def extract_audio(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    if not cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='audio_clips'"
    ).fetchone():
        print("  audio_clips немає — пропускаю")
        return

    cols = [r[1] for r in cur.execute("PRAGMA table_info(audio_clips)")]
    if "audio_blob" not in cols and "file_path" in cols:
        n = cur.execute("SELECT COUNT(*) FROM audio_clips").fetchone()[0]
        print(f"  аудіо вже винесено ({n} рядків, лише file_path)")
        return

    for d in AUDIO_DIRS:
        os.makedirs(d, exist_ok=True)

    rows = cur.execute(
        "SELECT phrase_key, original_text, mime_type, audio_blob FROM audio_clips"
    ).fetchall()
    entries = []
    written = 0
    for key, orig, mime, blob in rows:
        if blob:
            digest = hashlib.sha1(bytes(blob)).hexdigest()[:16]
            ext = "mp3" if "mpeg" in (mime or "") else "bin"
            fname = f"{digest}.{ext}"
            path = None
            for d in AUDIO_DIRS:
                p = os.path.join(d, fname)
                if not os.path.exists(p):
                    with open(p, "wb") as f:
                        f.write(bytes(blob))
                    written += 1
                path = path or p
            entries.append((key, orig or key, mime or "audio/mpeg", f"audio/{fname}"))
        else:
            entries.append((key, orig or key, mime or "audio/mpeg", ""))

    cur.execute("DROP TABLE IF EXISTS audio_clips_new")
    cur.execute(
        """CREATE TABLE audio_clips_new (
            phrase_key TEXT PRIMARY KEY,
            original_text TEXT NOT NULL DEFAULT '',
            mime_type TEXT NOT NULL DEFAULT 'audio/mpeg',
            file_path TEXT NOT NULL DEFAULT ''
        )"""
    )
    cur.executemany(
        "INSERT INTO audio_clips_new (phrase_key, original_text, mime_type, file_path) "
        "VALUES (?, ?, ?, ?)",
        entries,
    )
    cur.execute("DROP TABLE audio_clips")
    cur.execute("ALTER TABLE audio_clips_new RENAME TO audio_clips")
    conn.commit()
    print(f"  audio: винесено {written} нових файлів (рядків: {len(entries)})")


# ---------------------------------------------------------------------------
# 2. Датасети: null-и, дублікати, короткі ключі
# ---------------------------------------------------------------------------

DICT_KEYS = [
    ("transliteration", "t"),
    ("translation", "en"),
    ("grammar", "g"),
    ("href", "h"),
    ("ukrainian", "uk"),
]
LEX_KEYS = [
    ("lemma", "l"),
    ("count", "c"),
    ("pos", "p"),
    ("dictTranslation", "dt"),
    ("gloss", "g"),
    ("uk", "uk"),
]


def compact_dataset(ds_id: str, items):
    """Скорочує записи словника: без null, без дублікатів, короткі ключі."""
    if not isinstance(items, list):
        return items
    if ds_id == "ainu-dictionary":
        keymap = DICT_KEYS
    elif ds_id == "ainu-lexicon":
        keymap = LEX_KEYS
    else:
        # невідомий датасет — лише прибираємо null
        return [{k: v for k, v in r.items() if v is not None} if isinstance(r, dict) else r for r in items]

    # Ідемпотентність: якщо запис уже в скороченому вигляді (короткі ключі)
    # — не чіпаємо його. Інакше беремо значення за довгими ключами.
    short_keys = {new for _, new in keymap}
    out = []
    for r in items:
        if not isinstance(r, dict):
            out.append(r)
            continue
        if r and set(r.keys()).issubset(short_keys):
            out.append(r)
            continue
        e = {}
        for old, new in keymap:
            v = r.get(old)
            if v is None:
                continue
            if isinstance(v, str) and not v.strip():
                continue
            e[new] = v
        out.append(e)
    return out


def optimize_datasets(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    for ds_id, raw in cur.execute("SELECT id, content FROM datasets").fetchall():
        before = len(raw)
        # Декодуємо й проганяємо через compact_dataset навіть уже стиснений
        # датасет: після round-trip через веб-контент ключі можуть знову бути
        # довгими/з null-ами — так результат буде однаковим для будь-якого входу.
        obj = unpack_json(raw)
        obj = compact_dataset(ds_id, obj)
        blob = pack_json(obj)
        cur.execute("UPDATE datasets SET content = ? WHERE id = ?", (blob, ds_id))
        print(f"  dataset {ds_id}: {before} -> {len(blob)} B")
    conn.commit()


# ---------------------------------------------------------------------------
# 3. Уроки: метадані вже в колонках
# ---------------------------------------------------------------------------

LESSON_META_COLS = ("id", "number", "level", "title", "ainuTitle", "summary")


def optimize_lessons(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    rows = cur.execute(
        "SELECT id, lesson_number, level, title, ainu_title, summary, content FROM lessons"
    ).fetchall()
    before_total = after_total = 0
    for r in rows:
        raw = r[6]
        # Після export_content_files.py content = NULL: контент лежить у файлах
        if raw is None:
            continue
        size = len(raw)
        before_total += size
        if is_compressed(raw):
            after_total += size
            continue
        obj = unpack_json(raw)
        if isinstance(obj, dict):
            obj = {k: v for k, v in obj.items() if k not in LESSON_META_COLS}
        blob = pack_json(obj)
        cur.execute("UPDATE lessons SET content = ? WHERE id = ?", (blob, r[0]))
        after_total += len(blob)
    conn.commit()
    print(f"  lessons.content: {before_total} -> {after_total} B")


# ---------------------------------------------------------------------------
# 4. Тексти корпусу: компактні масиви + zlib
# ---------------------------------------------------------------------------

def compact_text(obj: dict) -> dict:
    """Текст -> {'m': метадані, 'l': [[line], ...]}.

    line:  [id, no, transcription, tokens, translation, japanese, translationUkrainian]
    token: [surface, uk, lemma, named, gloss, bound, ukrainian]

    Аби round-trip був точним, null-и та порожні рядки відрізняються:
      • None  -> null у JSON (зберігається як None),
      • ""    -> "" (порожній рядок).
    Відсутні хвостові елементи (обрізані) реконструюються як None для
    null-полів та як ""/false для решти — див. expandText у
    `CourseDatabaseService` та `tools/build_ainu_db.py`.
    """
    meta = {k: v for k, v in obj.items() if k not in ("lines", "id") and v is not None}
    lines = []
    for ln in obj.get("lines") or []:
        toks = []
        for tk in ln.get("tokens") or []:
            surface = tk.get("surface") or ""
            uk = tk.get("uk")
            if uk is None or uk == "":
                uk = surface
            # null -> None (лишається null у масиві); порожній рядок -> "".
            arr = [
                surface,
                uk,
                tk.get("lemma"),
                tk.get("named"),
                tk.get("gloss"),
                1 if tk.get("bound") else 0,
                tk.get("ukrainian"),
            ]
            # Обрізаємо лише хвіст із «порожніх» значень: відсутній елемент
            # масиву означає null (для *_нижче) — так компактніше.
            while arr and arr[-1] is None:
                arr.pop()
            toks.append(arr)
        line = [
            ln.get("id") or "",
            ln.get("no") or "",
            ln.get("transcription") or "",
            toks,
            ln.get("translation"),
            ln.get("japanese"),
            ln.get("translationUkrainian"),
        ]
        while line and line[-1] is None:
            line.pop()
        lines.append(line)
    return {"m": meta, "l": lines}


def optimize_texts(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    rows = cur.execute("SELECT id, content FROM texts").fetchall()
    before_total = after_total = 0
    for text_id, raw in rows:
        # Після export_content_files.py content = NULL: контент лежить у файлах
        if raw is None:
            continue
        before_total += len(raw)
        obj = unpack_json(raw)
        # Компактний формат уже має вигляд {m, l} — лишаємо як є;
        # старий (з lines) — стискаємо в компактний.
        if isinstance(obj, dict) and "lines" in obj:
            obj = compact_text(obj)
        blob = pack_json(obj)
        cur.execute("UPDATE texts SET content = ? WHERE id = ?", (blob, text_id))
        after_total += len(blob)
    conn.commit()
    print(f"  texts.content: {before_total} -> {after_total} B")


# ---------------------------------------------------------------------------
# 5. VACUUM
# ---------------------------------------------------------------------------

def rebuild(conn: sqlite3.Connection) -> None:
    conn.commit()
    conn.execute("PRAGMA page_size = 1024")
    conn.execute("VACUUM")
    conn.commit()


def main() -> int:
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    if not os.path.exists(src):
        print(f"❌ Не знайдено БД: {src}")
        return 1

    size_before = os.path.getsize(src)
    print(f"Оптимізація: {src} ({size_before / 1e6:.2f} MB)")

    tmp = src + ".opt.tmp"
    shutil.copyfile(src, tmp)
    conn = sqlite3.connect(tmp)
    try:
        extract_audio(conn)
        optimize_datasets(conn)
        optimize_lessons(conn)
        optimize_texts(conn)
        rebuild(conn)
    finally:
        conn.close()

    # між скриптами така сама копія, як і була, але менша
    size_after = os.path.getsize(tmp)
    os.replace(tmp, src)
    print(
        f"✅ Готово: {size_before / 1e6:.2f} MB -> {size_after / 1e6:.2f} MB "
        f"({(1 - size_after / size_before) * 100:.1f}% менше)"
    )
    # Сусідня копія (public/ainu.sqlite) має бути ідентичною.
    sibling = os.path.join(ROOT, "public", "ainu.sqlite")
    if os.path.exists(sibling):
        import shutil as _shutil

        _shutil.copyfile(src, sibling)
        print(f"✅ Синхронізовано: {sibling}")

    # Контент уроків/текстів -> окремі файли (lazy loading, OptimizeDB.md);
    # у БД ці колонки чистяться (NULL), тож пам'ять не тягнеться цілком.
    exp = os.path.join(ROOT, "tools", "export_content_files.py")
    if os.path.exists(exp):
        sys.path.insert(0, os.path.join(ROOT, "tools"))
        import export_content_files  # type: ignore

        export_content_files.main()
        if os.path.exists(sibling):
            import shutil as _shutil

            _shutil.copyfile(src, sibling)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

# Етап 2: Контент-пайплайн та Python-білдер мовних пакетів

Щоб легко додавати нові мови (айну, чольті, науатль, давньоєгипетську) без перезбірки самого застосунку, контент пакується у ZIP-архів (`.pquest` або папка), який містить `course.sqlite` та папки `audio/` і `images/`.

## 1. Формат вхідних даних (JSON для підготовки курсу)

Створіть структуру директорії `raw_courses/ainu/`:
```text
raw_courses/ainu/
├── course.json
├── audio/
│   ├── irankarapte.ogg
│   ├── kuani.ogg
│   └── ...
└── images/
    ├── greeting.png
    ├── suitcase.png
    └── ...
```

### Приклад `course.json` (Мова Айну):
```json
{
  "meta": {
    "code": "ainu",
    "name_uk": "Айну",
    "name_en": "Ainu",
    "native_name": "Aynu itak"
  },
  "terms": [
    {
      "key": "hello",
      "target_text": "Irankarapte",
      "transcription": "іранкарапте",
      "translation_uk": "Привіт (дозвольте торкнутися вашого серця)",
      "translation_en": "Hello",
      "audio": "audio/irankarapte.ogg",
      "image": "images/greeting.png",
      "part_of_speech": "phrase"
    },
    {
      "key": "water",
      "target_text": "Wakka",
      "transcription": "вакка",
      "translation_uk": "вода",
      "translation_en": "water",
      "audio": "audio/wakka.ogg",
      "image": "images/water.png",
      "part_of_speech": "noun"
    },
    {
      "key": "drink_verb",
      "target_text": "ku",
      "transcription": "ку",
      "translation_uk": "пити",
      "translation_en": "to drink",
      "audio": "audio/ku.ogg",
      "part_of_speech": "verb",
      "conjugations": [
        { "tense": "present", "person": "1sg", "pronoun": "Kani", "form": "ku=ku", "uk": "Я п'ю" },
        { "tense": "present", "person": "2sg", "pronoun": "Eani", "form": "e=ku", "uk": "Ти п'єш" },
        { "tense": "present", "person": "3sg", "pronoun": "Sinuma", "form": "ku", "uk": "Він/вона п'є" },
        { "tense": "present", "person": "1pl", "pronoun": "Ciokay", "form": "ci=ku", "uk": "Ми п'ємо" }
      ]
    }
  ],
  "categories": [
    {
      "title_uk": "Привіт",
      "title_en": "Hello",
      "icon": "images/cat_hello.png",
      "lessons": [
        {
          "title_uk": "Базові вітання",
          "title_en": "Basic Greetings",
          "type": "regular",
          "exercises": [
            {
              "type": "match_images",
              "term_keys": ["hello", "water"]
            },
            {
              "type": "fill_blank",
              "prompt_uk": "Я п'ю воду.",
              "sentence_parts": ["Wakka", "___"],
              "correct_key": "ku_1sg",
              "distractors": ["e=ku", "wakka", "irankarapte"]
            }
          ]
        }
      ]
    }
  ]
}
```

## 2. Python-скрипт білдера (`tools/pack_builder.py`)

```python
import json
import sqlite3
import shutil
import zipfile
from pathlib import Path
import sys

def build_language_pack(source_dir: str, output_dir: str):
    src = Path(source_dir)
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    with open(src / "course.json", "r", encoding="utf-8") as f:
        data = json.load(f)

    lang_code = data["meta"]["code"]
    temp_pack_dir = out / f"{lang_code}_build"
    if temp_pack_dir.exists():
        shutil.rmtree(temp_pack_dir)
    temp_pack_dir.mkdir()

    db_path = temp_pack_dir / f"{lang_code}.sqlite"
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()

    cur.executescript("""
    CREATE TABLE language_meta (
        code TEXT PRIMARY KEY,
        name_uk TEXT NOT NULL,
        name_en TEXT NOT NULL,
        native_name TEXT,
        total_words INTEGER DEFAULT 0,
        total_lessons INTEGER DEFAULT 0
    );

    CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_index INTEGER NOT NULL,
        title_uk TEXT NOT NULL,
        title_en TEXT NOT NULL,
        icon_asset TEXT NOT NULL
    );

    CREATE TABLE lessons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL,
        order_index INTEGER NOT NULL,
        title_uk TEXT NOT NULL,
        title_en TEXT NOT NULL,
        type TEXT DEFAULT 'regular',
        xp_reward INTEGER DEFAULT 20
    );

    CREATE TABLE terms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        term_key TEXT UNIQUE NOT NULL,
        target_text TEXT NOT NULL,
        transcription TEXT,
        translation_uk TEXT NOT NULL,
        translation_en TEXT NOT NULL,
        audio_path TEXT,
        image_path TEXT,
        part_of_speech TEXT
    );

    CREATE TABLE exercises (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lesson_id INTEGER NOT NULL,
        order_index INTEGER NOT NULL,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL
    );

    CREATE TABLE grammar_conjugations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        term_id INTEGER NOT NULL,
        tense TEXT NOT NULL,
        person_code TEXT NOT NULL,
        pronoun_target TEXT,
        form_target TEXT NOT NULL,
        translation_uk TEXT NOT NULL
    );
    """)

    term_key_to_id = {}
    for t in data["terms"]:
        cur.execute("""
            INSERT INTO terms (term_key, target_text, transcription, translation_uk, translation_en, audio_path, image_path, part_of_speech)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            t["key"], t["target_text"], t.get("transcription", ""),
            t["translation_uk"], t["translation_en"],
            t.get("audio", ""), t.get("image", ""), t.get("part_of_speech", "word")
        ))
        term_id = cur.lastrowid
        term_key_to_id[t["key"]] = term_id

        for conj in t.get("conjugations", []):
            cur.execute("""
                INSERT INTO grammar_conjugations (term_id, tense, person_code, pronoun_target, form_target, translation_uk)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (term_id, conj["tense"], conj["person"], conj.get("pronoun", ""), conj["form"], conj["uk"]))

    total_lessons = 0
    for cat_idx, cat in enumerate(data["categories"], start=1):
        cur.execute("""
            INSERT INTO categories (order_index, title_uk, title_en, icon_asset)
            VALUES (?, ?, ?, ?)
        """, (cat_idx, cat["title_uk"], cat["title_en"], cat["icon"]))
        cat_id = cur.lastrowid

        for les_idx, les in enumerate(cat["lessons"], start=1):
            total_lessons += 1
            cur.execute("""
                INSERT INTO lessons (category_id, order_index, title_uk, title_en, type)
                VALUES (?, ?, ?, ?, ?)
            """, (cat_id, les_idx, les["title_uk"], les["title_en"], les.get("type", "regular")))
            les_id = cur.lastrowid

            for ex_idx, ex in enumerate(les["exercises"], start=1):
                cur.execute("""
                    INSERT INTO exercises (lesson_id, order_index, type, payload_json)
                    VALUES (?, ?, ?, ?)
                """, (les_id, ex_idx, ex["type"], json.dumps(ex, ensure_ascii=False)))

    meta = data["meta"]
    cur.execute("""
        INSERT INTO language_meta (code, name_uk, name_en, native_name, total_words, total_lessons)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (lang_code, meta["name_uk"], meta["name_en"], meta.get("native_name", ""), len(data["terms"]), total_lessons))

    conn.commit()
    conn.close()

    for media_folder in ["audio", "images"]:
        if (src / media_folder).exists():
            shutil.copytree(src / media_folder, temp_pack_dir / media_folder)

    archive_path = out / f"{lang_code}.zip"
    with zipfile.ZipFile(archive_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for file in temp_pack_dir.rglob("*"):
            if file.is_file():
                zf.write(file, file.relative_to(temp_pack_dir))

    shutil.rmtree(temp_pack_dir)
    print(f"Пакет успішно зібрано: {archive_path}")

if __name__ == "__main__":
    build_language_pack(sys.argv[1], sys.argv[2])
```

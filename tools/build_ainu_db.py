import json
import os
import sqlite3

with open("public/ainu-content.js", "r", encoding="utf-8") as f:
    raw = f.read().strip()

# Вирізаємо JSON після 'globalThis.__PALEOQUEST_DB__ ='
idx = raw.find("{")
end = raw.rfind("}")
if idx == -1 or end == -1:
    raise ValueError("Не знайдено JSON-об'єкт у public/ainu-content.js")

data = json.loads(raw[idx : end + 1])

os.makedirs("src-tauri/resources", exist_ok=True)
targets = ["src-tauri/resources/ainu.sqlite", "public/ainu.sqlite"]

for db_path in targets:
    if os.path.exists(db_path):
        os.remove(db_path)

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()

    # 1. Таблиця language_meta
    cur.execute("""
        CREATE TABLE language_meta (
            code TEXT PRIMARY KEY,
            name_uk TEXT NOT NULL,
            name_en TEXT NOT NULL
        )
    """)
    cur.execute(
        "INSERT INTO language_meta (code, name_uk, name_en) VALUES (?, ?, ?)",
        ("ainu", "Айнська", "Ainu"),
    )

    # 2. Таблиця lessons (динамічно створюємо всі колонки з об'єктів lessons + content)
    lessons = data.get("lessons", [])
    lesson_content = data.get("lessonContent", {})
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
            vals.append(lesson_content.get(row["id"], ""))
            cur.execute(f"INSERT INTO lessons ({col_names}) VALUES ({placeholders})", vals)

    # 3. Таблиця datasets
    datasets = data.get("datasets", {})
    cur.execute("CREATE TABLE datasets (id TEXT PRIMARY KEY, content TEXT)")
    for ds_id, ds_val in datasets.items():
        val_str = ds_val if isinstance(ds_val, str) else json.dumps(ds_val, ensure_ascii=False)
        cur.execute("INSERT INTO datasets (id, content) VALUES (?, ?)", (ds_id, val_str))

    # 4. Таблиця texts
    texts = data.get("texts", [])
    text_content = data.get("textContent", {})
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
            vals.append(text_content.get(row["id"], ""))
            cur.execute(f"INSERT INTO texts ({col_names}) VALUES ({placeholders})", vals)

    conn.commit()
    conn.close()
    print(f"✅ Згенеровано: {db_path} (уроків: {len(lessons)}, текстів: {len(texts)}, датасетів: {len(datasets)})")

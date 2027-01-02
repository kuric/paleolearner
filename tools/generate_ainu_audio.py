import asyncio
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unicodedata
import edge_tts

# Голос: 'ja-JP-KeitaNeural' (чоловічий) або 'ja-JP-NanamiNeural' (жіночий)
VOICE = "ja-JP-KeitaNeural"
RATE = "-10%"  # Трохи повільніше для чіткого навчання

# Додаткові склади з айнської орфографії (зіставлення з катаканою)
SYLLABLES = {
    "kya": "キャ", "kyu": "キュ", "kyo": "キョ",
    "sha": "シャ", "shu": "シュ", "sho": "ショ", "shi": "シ",
    "cha": "チャ", "chu": "チュ", "cho": "チョ", "chi": "チ",
    "ca": "チャ", "ci": "チ", "cu": "チュ", "ce": "チェ", "co": "チョ",
    "sa": "サ", "si": "シ", "su": "ス", "se": "セ", "so": "ソ",
    "ta": "タ", "ti": "ティ", "tu": "トゥ", "te": "テ", "to": "ト",
    "ka": "カ", "ki": "キ", "ku": "ク", "ke": "ケ", "ko": "コ",
    "pa": "パ", "pi": "ピ", "pu": "プ", "pe": "ペ", "po": "ポ",
    "ha": "ハ", "hi": "ヒ", "hu": "フ", "fu": "フ", "he": "ヘ", "ho": "ホ",
    "ma": "マ", "mi": "ミ", "mu": "ム", "me": "メ", "mo": "モ",
    "na": "ナ", "ni": "ニ", "nu": "ヌ", "ne": "ネ", "no": "ノ",
    "ra": "ラ", "ri": "リ", "ru": "ル", "re": "レ", "ro": "ロ",
    "ya": "ヤ", "yu": "ユ", "ye": "イェ", "yo": "ヨ",
    "wa": "ワ", "wi": "ウィ", "we": "ウェ", "wo": "ウォ",
    "a": "ア", "i": "イ", "u": "ウ", "e": "エ", "o": "オ",
}

# Кінцеві приголосні айнської мови (малі символи катакани для закритих складів)
CODAS = {
    "p": "ㇷ゚", "t": "ッ", "k": "ㇰ", "r": "ㇻ", "s": "ㇱ", "m": "ㇺ",
    "n": "ン", "w": "ウ", "y": "イ",
}

# Катакана -> ключ (для фраз, що вже мають готову кану)
KANA_RE = re.compile(r"[\u30a0-\u30ff]")
# Допустимі рядки: айнська латиниця або катакана (без домішок англійських слів)
LATIN_OK_RE = re.compile(r"^[a-z0-9=\-\s'.,/()]+")
KANA_OK_RE = re.compile(r"^[\u30a0-\u30ff\u3040-\u309fー・\s\-=]+")


def is_valid_phrase(text: str) -> bool:
    t = text.strip()
    if not t:
        return False
    # Відкидаємо рядки з сумішшю латиниці й кани (наприклад "form シリ") та символи-заглушки
    if KANA_RE.search(t):
        return bool(KANA_OK_RE.match(t)) and any(ch.isalpha() for ch in t)
    return bool(LATIN_OK_RE.match(t.lower())) and any(ch.isalpha() for ch in t)


# Повнорозмірна катакана з голосним (не мала кана-кода на кшталт 'ㇷ゚')
SPEAKABLE_KANA_RE = re.compile(r"[\u30a1-\u30fa\u30fc]")


def has_speakable_kana(text: str) -> bool:
    return bool(SPEAKABLE_KANA_RE.search(text))


def ainu_to_katakana(text: str) -> str:
    # Прибираємо розділові знаки та переводимо в нижній регістр.
    # NFKD розкладає акцентовані голосні (má -> ma + U+0301), потім відкидаємо
    # комбінуючі знаки — інакше «á», «ú», «í» губляться в катакані.
    normalized = unicodedata.normalize("NFKD", text.lower())
    normalized = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    cleaned = re.sub(r"[^\w\s'-]", " ", normalized)
    words = cleaned.split()
    result_words = []

    for word in words:
        word = word.replace("'", "")
        out = ""
        i = 0
        while i < len(word):
            matched = False
            # Спочатку перевіряємо склади з 3 і 2 літер
            for length in (3, 2, 1):
                chunk = word[i : i + length]
                if chunk in SYLLABLES:
                    out += SYLLABLES[chunk]
                    i += length
                    matched = True
                    break
            if not matched:
                ch = word[i]
                out += CODAS.get(ch, "")
                i += 1
        result_words.append(out)

    return " ".join(result_words)


def normalize_key(phrase: str) -> str:
    return re.sub(r"\s+", " ", phrase.strip().lower())


def _add_phrase(phrases: dict, text: str, kana: str | None = None) -> None:
    """Додає фразу в словник {normalize_key: kana|None}."""
    if not text or not isinstance(text, str):
        return
    if not is_valid_phrase(text):
        return
    key = normalize_key(text)
    if not key:
        return
    # Ітераційний знак катакани та службові символи — не фрази
    if all(ch in "ヽヾー・" for ch in key):
        return
    # Якщо це чиста кана (словникова стаття), не додаємо латиницею.
    kana_clean = (kana or "").strip()
    # Відкидаємо рядки без жодного складу з голосним (edge-tts такі не озвучує)
    speakable = kana_clean if (kana_clean and KANA_RE.search(kana_clean)) else (
        kana_clean if kana_clean else ainu_to_katakana(key)
    )
    if not has_speakable_kana(speakable) and not KANA_RE.search(key):
        return
    if key.startswith("-") or key.startswith("="):
        return
    if key not in phrases or (kana_clean and not phrases[key]):
        phrases[key] = kana_clean or None


def collect_phrases_from_db(db_path: str) -> dict:
    """Збирає унікальні айнські фрази з мовної БД (lessons + datasets).

    Повертає dict: normalize_key -> готова катакана (якщо є) або None.
    """
    phrases: dict[str, str | None] = {}
    if not os.path.exists(db_path):
        return phrases

    conn = sqlite3.connect(db_path)
    try:
        # 1) Уроки: vocabulary[].ainu + sections[].examples[].ainu (часто з готовою каною)
        try:
            rows = conn.execute("SELECT content FROM lessons").fetchall()
        except sqlite3.Error:
            rows = []
        for (content,) in rows:
            try:
                lc = json.loads(content)
            except (TypeError, ValueError):
                continue
            for v in lc.get("vocabulary") or []:
                if isinstance(v, dict):
                    _add_phrase(phrases, v.get("ainu"), v.get("kana"))
            for sec in lc.get("sections") or []:
                for ex in (sec or {}).get("examples") or []:
                    if isinstance(ex, dict):
                        _add_phrase(phrases, ex.get("ainu"), ex.get("kana"))

        # 2) Датасети: лексикон (lemma) та словник (transliteration)
        try:
            ds_rows = conn.execute("SELECT id, content FROM datasets").fetchall()
        except sqlite3.Error:
            ds_rows = []
        for ds_id, content in ds_rows:
            try:
                items = json.loads(content) if isinstance(content, str) else content
            except (TypeError, ValueError):
                continue
            if isinstance(items, dict):
                items = list(items.values())
            if not isinstance(items, list):
                continue
            for item in items:
                if not isinstance(item, dict):
                    continue
                # Лексикон
                if ds_id == "ainu-lexicon":
                    _add_phrase(phrases, item.get("lemma"))
                # Словник: transliteration може бути вже каною або латиницею
                if ds_id == "ainu-dictionary":
                    tr = item.get("transliteration")
                    if isinstance(tr, str) and tr.strip():
                        if KANA_RE.search(tr):
                            _add_phrase(phrases, tr, tr)
                        else:
                            _add_phrase(phrases, tr)
                # Універсальні поля (на майбутнє — інші пакети мов)
                for key in ("ainu", "term", "phrase", "word", "text"):
                    val = item.get(key)
                    if isinstance(val, str) and val.strip():
                        _add_phrase(phrases, val)
    finally:
        conn.close()

    return phrases


async def synthesize_phrase(katakana_or_phrase: str, out_path: str):
    # Якщо вже кана — озвучуємо як є, інакше транслітеруємо латиницю
    katakana = (
        katakana_or_phrase
        if KANA_RE.search(katakana_or_phrase)
        else ainu_to_katakana(katakana_or_phrase)
    )
    # edge-tts відмовляється синтезувати рядки без голосного (самі коди на кшталт 'ㇷ゚')
    if not has_speakable_kana(katakana):
        raise ValueError("Немає складу з голосним для озвучення")
    communicate = edge_tts.Communicate(katakana, VOICE, rate=RATE)
    await communicate.save(out_path)


def encode_mp3_to_opus(mp3_bytes: bytes) -> bytes | None:
    """edge-tts віддає mp3 — стискаємо його в opus (24 kbps, voip) через ffmpeg.

    Opus дає ~60% менше розміру за порівнятної якості для коротких фраз; якщо
    ffmpeg не знайдено, повертає None (тоді пишемо mp3-блоб як раніше).
    """
    if not shutil.which("ffmpeg"):
        return None
    with tempfile.TemporaryDirectory() as td:
        src = os.path.join(td, "in.mp3")
        dst = os.path.join(td, "out.opus")
        with open(src, "wb") as f:
            f.write(mp3_bytes)
        try:
            subprocess.run(
                [
                    "ffmpeg", "-v", "error", "-y", "-i", src,
                    "-c:a", "libopus", "-b:a", "24k", "-application", "voip",
                    "-vbr", "on", dst,
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            if os.path.exists(dst) and os.path.getsize(dst) > 0:
                with open(dst, "rb") as f:
                    return f.read()
        except Exception:
            return None
    return None


async def _process_one(
    phrase: str,
    kana_ready: str | None,
    tmpdir: str,
    sem: asyncio.Semaphore,
) -> tuple[str, bytes | None, str]:
    """Синтезує одну фразу під обмеженим паралелізмом.

    Повертає (phrase, аудіо-байт, mime_type). Якщо доступний ffmpeg, mp3 одразу
    перекодовується у opus (24 kbps, ~60% менше).
    """
    async with sem:
        tmp_mp3 = os.path.join(tmpdir, f"{hashlib.md5(phrase.encode()).hexdigest()}.mp3")
        try:
            await synthesize_phrase(kana_ready or phrase, tmp_mp3)
            if not os.path.exists(tmp_mp3) or os.path.getsize(tmp_mp3) == 0:
                raise RuntimeError("Отримано порожній аудіофайл")
            with open(tmp_mp3, "rb") as af:
                mp3_bytes = af.read()
            opus_bytes = encode_mp3_to_opus(mp3_bytes)
            if opus_bytes is not None:
                return phrase, opus_bytes, "audio/opus"
            return phrase, mp3_bytes, "audio/mpeg"
        except Exception as e:
            print(f"Помилка для '{phrase}': {e}")
            return phrase, None, "audio/mpeg"


async def main():
    db_targets = ["src-tauri/resources/ainu.sqlite", "public/ainu.sqlite"]
    source_db = next((p for p in db_targets if os.path.exists(p)), None)
    if not source_db:
        print("❌ Не знайдено БД (src-tauri/resources/ainu.sqlite або public/ainu.sqlite)")
        return

    # Фрази збираємо напряму з мовної БД: саме там лежать lesson.vocabulary та datasets.
    phrase_map = collect_phrases_from_db(source_db)
    phrases = sorted(phrase_map.keys())
    print(f"Знайдено унікальних фраз для озвучення: {len(phrases)}")
    if not phrases:
        print("⚠️ Фраз не знайдено — перевірте, чи заповнені lessons.vocabulary / datasets.")
        return

    conns = []
    for db_path in db_targets:
        if os.path.exists(db_path):
            conn = sqlite3.connect(db_path)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS audio_clips (
                    phrase_key TEXT PRIMARY KEY,
                    original_text TEXT NOT NULL,
                    mime_type TEXT NOT NULL,
                    audio_blob BLOB NOT NULL
                )
            """)
            conns.append(conn)

    if not conns:
        print("❌ Немає БД для запису audio_clips")
        return

    # Які фрази вже є в audio_clips (пропускаємо їх, щоб можна було доганяти прогрес)
    existing = {
        r[0] for r in conns[0].execute("SELECT phrase_key FROM audio_clips").fetchall()
    }
    pending = [p for p in phrases if p not in existing]
    skipped = len(phrases) - len(pending)
    done = 0
    errors = 0
    print(f"Уже озвучено: {skipped}; до генерації: {len(pending)}")

    # Обмежений паралелізм (edge-tts — мережевий сервіс, 4 воркери безпечно)
    PARALLELISM = 4
    sem = asyncio.Semaphore(PARALLELISM)
    with tempfile.TemporaryDirectory() as tmpdir:
        tasks = []
        for phrase in pending:
            tasks.append(
                asyncio.create_task(
                    _process_one(phrase, phrase_map.get(phrase), tmpdir, sem)
                )
            )
        for i, fut in enumerate(asyncio.as_completed(tasks), 1):
            phrase, blob, mime = await fut
            if blob is None:
                errors += 1
            else:
                for conn in conns:
                    conn.execute(
                        "INSERT OR REPLACE INTO audio_clips (phrase_key, original_text, mime_type, audio_blob) VALUES (?, ?, ?, ?)",
                        (phrase, phrase, mime, blob),
                    )
                done += 1
                if done % 10 == 0 or i == len(pending):
                    for conn in conns:
                        conn.commit()
                    shown = phrase_map.get(phrase) or ainu_to_katakana(phrase)
                    print(f"[{i}/{len(pending)}] Озвучено: {phrase} -> {shown}")

    for conn in conns:
        conn.commit()
        conn.close()
    print(
        f"✅ Генерацію аудіо завершено! Додано: {done}, пропущено (вже були): {skipped}, помилок: {errors}"
    )


if __name__ == "__main__":
    asyncio.run(main())

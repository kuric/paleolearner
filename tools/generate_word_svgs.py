#!/usr/bin/env python3
"""
Generates compact, cohesive themed SVG dictionary/exercise icons in src/assets/img/words/
and writes src/assets/img/word-manifest.json mapping up to 500 Ainu words.

AI-illustrated hero words (in src/assets/img/*.webp) automatically take priority
with tier="ai", while remaining words get lightweight semantic SVGs (tier="svg").
"""

from __future__ import annotations

import json
import re
import sqlite3
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "src-tauri" / "resources" / "ainu.sqlite"
IMG_DIR = ROOT / "src" / "assets" / "img"
WORDS_DIR = IMG_DIR / "words"
MANIFEST_PATH = IMG_DIR / "word-manifest.json"
MAX_WORDS = 500

# Hero AI-generated WebP files (stem -> canonical word aliases)
AI_HERO_MAP: dict[str, str] = {
    "cise": "cise",
    "seta": "seta",
    "wakka": "wakka",
    "cep": "cep",
    "ape": "ape",
    "kim": "kim",
    "tree": "tree",
    "ni": "tree",
    "nitek": "tree",
    "sik": "sik",
    "siki": "sik",
    "tek": "tek",
    "teke": "tek",
    "cape": "cape",
    "nonno": "nonno",
    "kamuy": "kamuy",
    "paskur": "paskur",
    "kotan": "kotan",
    "mukkuri": "mukkuri",
    "nima": "nima",
    "makiri": "makiri",
    "ruyanpe": "ruyanpe",
    "apto": "ruyanpe",
    "kampisos": "kampisos",
    "niskur": "niskur",
    "pis": "pis",
}

# Category color palettes (bg1, bg2, ring, fg, accent)
PALETTES: dict[str, tuple[str, str, str, str, str]] = {
    "water": ("#e0f2fe", "#bae6fd", "#0284c7", "#0369a1", "#38bdf8"),
    "nature": ("#dcfce7", "#bbf7d0", "#1f6b60", "#145149", "#4fa79b"),
    "fire": ("#ffedd5", "#fed7aa", "#c2410c", "#9a3412", "#f59e0b"),
    "animal": ("#fef3c7", "#fde68a", "#92400e", "#78350f", "#d97706"),
    "sky": ("#e0e7ff", "#c7d2fe", "#4338ca", "#3730a3", "#818cf8"),
    "home": ("#f5ebe0", "#e6ccb2", "#7f5539", "#582f0e", "#b08968"),
    "body": ("#ffe4e6", "#fecdd3", "#be123c", "#9f1239", "#fb7185"),
    "person": ("#f3e8ff", "#e9d5ff", "#6b21a8", "#581c87", "#a855f7"),
    "food": ("#fef9c3", "#fef08a", "#a16207", "#713f12", "#eab308"),
    "verb": ("#ccfbf1", "#99f6e4", "#0f766e", "#115e59", "#2dd4bf"),
    "adj": ("#fce7f3", "#fbcfe8", "#9d174d", "#831843", "#ec4899"),
    "time": ("#ede9fe", "#ddd6fe", "#5b21b6", "#4c1d95", "#8b5cf6"),
    "num": ("#f1f5f9", "#e2e8f0", "#334155", "#1e293b", "#64748b"),
    "speech": ("#e0f2fe", "#dbeafe", "#1d4ed8", "#1e40af", "#60a5fa"),
    "place": ("#ecfccb", "#d9f99d", "#4d7c0f", "#3f6212", "#84cc16"),
    "grammar": ("#f4f1e8", "#e8e2d0", "#7d5f1c", "#4d3a11", "#b5924c"),
}

# Crisp 128x128 SVG glyph templates using {fg} and {acc}
GLYPHS: dict[str, str] = {
    "water": '<path d="M64 26c-2 0-28 31-28 49a28 28 0 0 0 56 0c0-18-26-49-28-49Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M51 74a14 14 0 0 0 11 13" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    "wave": '<path d="M22 58q14-18 28 0t28 0t28 0" fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round"/><path d="M22 76q14-18 28 0t28 0t28 0" fill="none" stroke="{acc}" stroke-width="6" stroke-linecap="round"/><path d="M28 92q12-12 24 0t24 0t24 0" fill="none" stroke="{fg}" stroke-width="4" stroke-linecap="round" opacity=".7"/>',
    "rain": '<path d="M40 62h48a14 14 0 0 0 2-28 19 19 0 0 0-36-6 15 15 0 0 0-14 34Z" fill="#fff" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M44 74l-6 16M64 74l-6 16M84 74l-6 16" stroke="{acc}" stroke-width="6" stroke-linecap="round"/>',
    "cloud": '<path d="M36 80h56a16 16 0 0 0 2-32 22 22 0 0 0-42-7 17 17 0 0 0-16 39Z" fill="#fff" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "snow": '<g stroke="{fg}" stroke-width="5" stroke-linecap="round"><path d="M64 28v72M28 64h72M39 39l50 50M89 39L39 89"/></g><circle cx="64" cy="64" r="10" fill="{acc}"/>',
    "sun": '<circle cx="64" cy="64" r="20" fill="{acc}" stroke="{fg}" stroke-width="5"/><g stroke="{fg}" stroke-width="5" stroke-linecap="round"><path d="M64 22v10M64 96v10M22 64h10M96 64h10M34 34l7 7M87 87l7 7M94 34l-7 7M41 87l-7 7"/></g>',
    "moon": '<path d="M77 28a36 36 0 1 0 19 60 28 28 0 0 1-19-60Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="88" cy="40" r="4" fill="{fg}"/>',
    "star": '<path d="M64 24l11.5 24.5L102 52l-19.5 18.5L87 98 64 85 41 98l4.5-27.5L26 52l26.5-3.5Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "fire": '<path d="M64 22c6 14 26 24 26 48a26 26 0 1 1-52 0c0-11 6-22 14-29-1 10 4 15 9 14-1-13 3-23 3-33Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M64 56c3 7 12 12 12 22a12 12 0 0 1-24 0c0-7 6-14 12-22Z" fill="#fef08a"/>',
    "mountain": '<path d="M18 92L52 34l18 30 12-16 28 44Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M41 53l11-19 10 17-6-2-6 5-5-4Z" fill="#fff"/>',
    "tree": '<rect x="57" y="74" width="14" height="24" rx="4" fill="#7c5030" stroke="{fg}" stroke-width="4"/><circle cx="64" cy="54" r="24" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="50" cy="60" r="14" fill="{acc}" opacity=".9"/><circle cx="78" cy="60" r="14" fill="{acc}" opacity=".9"/>',
    "leaf": '<path d="M30 92C26 50 58 26 98 28c2 40-22 72-64 68l-4-4Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M34 88L78 46" stroke="{fg}" stroke-width="4" stroke-linecap="round"/>',
    "flower": '<g fill="{acc}" stroke="{fg}" stroke-width="4"><circle cx="64" cy="40" r="12"/><circle cx="88" cy="58" r="12"/><circle cx="79" cy="86" r="12"/><circle cx="49" cy="86" r="12"/><circle cx="40" cy="58" r="12"/></g><circle cx="64" cy="64" r="13" fill="#fde047" stroke="{fg}" stroke-width="4"/>',
    "fish": '<path d="M24 64c12-20 44-24 60-6l16-14v40L84 70c-16 18-48 14-60-6Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="40" cy="59" r="4" fill="{fg}"/>',
    "bird": '<path d="M26 70c8-24 30-34 50-24 10 5 18 14 26 10-2 16-14 28-32 30H42l-12 10 4-16Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="66" cy="54" r="3.5" fill="{fg}"/><path d="M88 50l14-2-10 10" fill="#f59e0b" stroke="{fg}" stroke-width="3" stroke-linejoin="round"/>',
    "bear": '<circle cx="38" cy="40" r="12" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="90" cy="40" r="12" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="64" cy="68" r="30" fill="{acc}" stroke="{fg}" stroke-width="5"/><ellipse cx="64" cy="76" rx="14" ry="10" fill="#fef3c7"/><circle cx="52" cy="62" r="3.5" fill="{fg}"/><circle cx="76" cy="62" r="3.5" fill="{fg}"/><ellipse cx="64" cy="71" rx="5" ry="3.5" fill="{fg}"/>',
    "dog": '<path d="M32 52c-8-14 2-28 16-20l6 8h20l6-8c14-8 24 6 16 20l4 18a28 28 0 0 1-28 26H56A28 28 0 0 1 28 70Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="62" r="4" fill="{fg}"/><circle cx="78" cy="62" r="4" fill="{fg}"/><ellipse cx="64" cy="74" rx="6" ry="4" fill="{fg}"/>',
    "cat": '<path d="M34 52L30 26l22 14h24l22-14-4 26c4 6 6 14 6 20 0 18-16 28-36 28S28 90 28 72c0-6 2-14 6-20Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="66" r="4" fill="{fg}"/><circle cx="78" cy="66" r="4" fill="{fg}"/><path d="M58 76h12l-6 6Z" fill="{fg}"/>',
    "deer": '<path d="M44 42l-10-18M34 32l-8-4M84 42l10-18M94 32l8-4" stroke="{fg}" stroke-width="5" stroke-linecap="round"/><ellipse cx="64" cy="68" rx="22" ry="26" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="55" cy="62" r="3.5" fill="{fg}"/><circle cx="73" cy="62" r="3.5" fill="{fg}"/><ellipse cx="64" cy="80" rx="6" ry="4" fill="{fg}"/>',
    "paw": '<g fill="{acc}" stroke="{fg}" stroke-width="4"><ellipse cx="64" cy="76" rx="18" ry="15"/><circle cx="42" cy="54" r="8"/><circle cx="56" cy="42" r="8"/><circle cx="72" cy="42" r="8"/><circle cx="86" cy="54" r="8"/></g>',
    "house": '<path d="M24 62L64 28l40 34" fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 56h60v40H34Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><rect x="55" y="70" width="18" height="26" rx="3" fill="#fff" stroke="{fg}" stroke-width="4"/>',
    "village": '<path d="M20 74l22-22 22 22v20H20Z" fill="{acc}" stroke="{fg}" stroke-width="4" stroke-linejoin="round"/><path d="M56 64l26-26 26 26v30H56Z" fill="#fff" stroke="{fg}" stroke-width="4" stroke-linejoin="round"/><rect x="74" y="74" width="16" height="20" fill="{acc}" stroke="{fg}" stroke-width="3"/>',
    "door": '<rect x="38" y="24" width="52" height="78" rx="6" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="76" cy="64" r="4.5" fill="{fg}"/>',
    "bowl": '<path d="M24 58h80c0 24-16 38-40 38S24 82 24 58Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><ellipse cx="64" cy="58" rx="40" ry="10" fill="#fff" stroke="{fg}" stroke-width="4"/>',
    "knife": '<path d="M34 90l22-22M46 58l40-32c6 12-4 32-24 44Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M28 96l20-20" stroke="{fg}" stroke-width="10" stroke-linecap="round"/>',
    "book": '<path d="M26 36c12-6 26-6 38 4 12-10 26-10 38-4v54c-12-6-26-6-38 4-12-10-26-10-38-4Z" fill="#fff" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M64 40v54" stroke="{fg}" stroke-width="4"/><path d="M36 52h18M36 66h18M74 52h18M74 66h18" stroke="{acc}" stroke-width="4" stroke-linecap="round"/>',
    "boat": '<path d="M22 68h84l-14 22H36Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M64 68V30l24 28H64" fill="#fff" stroke="{fg}" stroke-width="4" stroke-linejoin="round"/>',
    "harp": '<path d="M38 36c18-10 38-10 54 0 6 4 6 12 0 16-16 10-36 10-54 0-6-4-6-12 0-16Z" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M48 44h32" stroke="{fg}" stroke-width="5" stroke-linecap="round"/>',
    "coin": '<circle cx="64" cy="64" r="32" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="64" cy="64" r="21" fill="none" stroke="{fg}" stroke-width="3" stroke-dasharray="6 5"/><rect x="56" y="56" width="16" height="16" rx="3" fill="#fff" stroke="{fg}" stroke-width="3"/>',
    "cloth": '<path d="M42 28h44l18 16-14 14-8-8v48H46V50l-8 8-14-14Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "food": '<circle cx="64" cy="66" r="30" fill="#fff" stroke="{fg}" stroke-width="5"/><circle cx="64" cy="66" r="19" fill="{acc}"/><path d="M48 34c4-6 0-12 0-12M64 32c4-6 0-12 0-12M80 34c4-6 0-12 0-12" stroke="{fg}" stroke-width="4" stroke-linecap="round"/>',
    "eye": '<path d="M18 64s18-26 46-26 46 26 46 26-18 26-46 26-46-26-46-26Z" fill="#fff" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="64" cy="64" r="14" fill="{acc}" stroke="{fg}" stroke-width="4"/><circle cx="69" cy="59" r="4" fill="#fff"/>',
    "ear": '<path d="M50 92c18 12 36-8 36-30 0-20-12-34-28-34-14 0-24 10-24 24" fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round"/><path d="M54 78c10 4 18-6 18-18s-8-18-16-18" fill="none" stroke="{acc}" stroke-width="5" stroke-linecap="round"/>',
    "hand": '<path d="M42 66V40a6 6 0 0 1 12 0v18V32a6 6 0 0 1 12 0v26V36a6 6 0 0 1 12 0v24V46a6 6 0 0 1 12 0v28c0 16-10 26-26 26H52c-10 0-16-8-18-18l-4-12a6 6 0 0 1 10-4Z" fill="{acc}" stroke="{fg}" stroke-width="4.5" stroke-linejoin="round"/>',
    "foot": '<ellipse cx="64" cy="72" rx="18" ry="24" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="50" cy="40" r="6" fill="{acc}" stroke="{fg}" stroke-width="4"/><circle cx="64" cy="36" r="7" fill="{acc}" stroke="{fg}" stroke-width="4"/><circle cx="78" cy="40" r="6" fill="{acc}" stroke="{fg}" stroke-width="4"/>',
    "heart": '<path d="M64 96S26 74 26 48a19 19 0 0 1 38-6 19 19 0 0 1 38 6c0 26-38 48-38 48Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "person": '<circle cx="64" cy="42" r="16" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M32 96c2-20 16-30 32-30s30 10 32 30Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "people": '<circle cx="48" cy="46" r="13" fill="{acc}" stroke="{fg}" stroke-width="4.5"/><circle cx="80" cy="46" r="13" fill="#fff" stroke="{fg}" stroke-width="4.5"/><path d="M24 94c2-16 12-24 24-24s22 8 24 24Z" fill="{acc}" stroke="{fg}" stroke-width="4.5"/><path d="M58 94c2-16 11-24 22-24s20 8 22 24Z" fill="#fff" stroke="{fg}" stroke-width="4.5"/>',
    "crown": '<path d="M24 84l8-40 20 18 12-26 12 26 20-18 8 40Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><rect x="24" y="84" width="80" height="12" rx="4" fill="{fg}"/>',
    "speech": '<path d="M28 34h72a8 8 0 0 1 8 8v34a8 8 0 0 1-8 8H58L38 100V84H28a8 8 0 0 1-8-8V42a8 8 0 0 1 8-8Z" fill="#fff" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M40 54h48M40 68h30" stroke="{acc}" stroke-width="5" stroke-linecap="round"/>',
    "sound": '<path d="M30 52h18l20-18v60L48 76H30Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M80 48c8 10 8 22 0 32M92 38c14 16 14 36 0 52" fill="none" stroke="{fg}" stroke-width="5" stroke-linecap="round"/>',
    "walk": '<circle cx="66" cy="30" r="10" fill="{acc}" stroke="{fg}" stroke-width="4.5"/><path d="M62 42l-6 26-16 26M62 48l16 14 12-2M56 68l18 26M52 50L38 62" fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    "arrow_r": '<path d="M24 64h72M72 40l24 24-24 24" fill="none" stroke="{fg}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    "arrow_l": '<path d="M104 64H32M56 40L32 64l24 24" fill="none" stroke="{fg}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    "arrow_up": '<path d="M64 102V30M40 54l24-24 24 24" fill="none" stroke="{fg}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    "arrow_down": '<path d="M64 26v72M40 74l24 24 24-24" fill="none" stroke="{fg}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    "sleep": '<path d="M34 40h22L34 64h22M66 56h26L66 84h26" fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    "clock": '<circle cx="64" cy="64" r="34" fill="#fff" stroke="{fg}" stroke-width="5"/><path d="M64 42v24l18 10" fill="none" stroke="{acc}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    "calendar": '<rect x="26" y="34" width="76" height="64" rx="10" fill="#fff" stroke="{fg}" stroke-width="5"/><path d="M26 52h76" stroke="{fg}" stroke-width="5"/><path d="M46 24v18M82 24v18" stroke="{fg}" stroke-width="6" stroke-linecap="round"/><rect x="40" y="64" width="16" height="16" rx="4" fill="{acc}"/>',
    "pin": '<path d="M64 22c-18 0-30 13-30 30 0 22 30 50 30 50s30-28 30-50c0-17-12-30-30-30Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><circle cx="64" cy="52" r="10" fill="#fff" stroke="{fg}" stroke-width="4"/>',
    "check": '<circle cx="64" cy="64" r="34" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M46 65l13 13 24-26" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    "cross": '<circle cx="64" cy="64" r="34" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M48 48l32 32M80 48L48 80" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
    "question": '<circle cx="64" cy="64" r="34" fill="#fff" stroke="{fg}" stroke-width="5"/><path d="M51 51a13 13 0 1 1 21 10c-5 4-8 6-8 13" fill="none" stroke="{acc}" stroke-width="6" stroke-linecap="round"/><circle cx="64" cy="84" r="4" fill="{fg}"/>',
    "link": '<rect x="26" y="50" width="38" height="28" rx="14" fill="none" stroke="{fg}" stroke-width="6"/><rect x="64" y="50" width="38" height="28" rx="14" fill="none" stroke="{acc}" stroke-width="6"/>',
    "plus": '<circle cx="64" cy="64" r="32" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M64 46v36M46 64h36" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
    "minus": '<circle cx="64" cy="64" r="32" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M46 64h36" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
    "big": '<rect x="26" y="26" width="76" height="76" rx="16" fill="{acc}" stroke="{fg}" stroke-width="5"/><path d="M42 86L86 42M66 42h20v20M42 66v20h20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
    "small": '<circle cx="64" cy="64" r="14" fill="{acc}" stroke="{fg}" stroke-width="5"/><circle cx="64" cy="64" r="34" fill="none" stroke="{fg}" stroke-width="4" stroke-dasharray="7 6"/>',
    "sparkle": '<path d="M64 22l9 28 29 14-29 10-9 30-9-30-29-10 29-14Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "bolt": '<path d="M72 22L36 68h26l-6 38 36-46H66Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/>',
    "scale": '<path d="M64 26v66M36 92h56M28 46h72" stroke="{fg}" stroke-width="5" stroke-linecap="round"/><path d="M28 46l-10 22h20ZM100 46L90 68h20Z" fill="{acc}" stroke="{fg}" stroke-width="4" stroke-linejoin="round"/>',
    "layers": '<path d="M64 28l38 18-38 18-38-18Z" fill="{acc}" stroke="{fg}" stroke-width="4.5" stroke-linejoin="round"/><path d="M26 64l38 18 38-18M26 80l38 18 38-18" fill="none" stroke="{fg}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
    "diamond": '<path d="M64 24l32 40-32 40-32-40Z" fill="{acc}" stroke="{fg}" stroke-width="5" stroke-linejoin="round"/><path d="M64 40l16 24-16 24-16-24Z" fill="#fff" opacity=".6"/>',
}

# Keyword rules -> (category, glyph)
RULES: list[tuple[str, str, str]] = [
    (r"\b(bear|kamuy|fox|wolf|deer|yuk|rabbit|animal|tanuki|moyuk|beast|game|horse|cow)\b", "animal", "bear"),
    (r"\b(dog|puppy|seta|hound)\b", "animal", "dog"),
    (r"\b(cat|kitten|cápe|cape|feline)\b", "animal", "cat"),
    (r"\b(fish|salmon|cep|trout|whale|herring)\b", "animal", "fish"),
    (r"\b(bird|crow|raven|owl|eagle|hawk|duck|chicken|cikap|paskur|fly|wing)\b", "animal", "bird"),
    (r"\b(hunt|paw|claw|track|fur|tail|deer|antler)\b", "animal", "paw"),
    (r"\b(rain|storm|downpour|drizzle)\b", "water", "rain"),
    (r"\b(snow|ice|frost|winter|freeze)\b", "water", "snow"),
    (r"\b(river|stream|sea|ocean|lake|shore|beach|wave|swim|boat|canoe|row|float|pond)\b", "water", "wave"),
    (r"\b(water|drink|wet|wash|pour|liquid|juice|soup|bath)\b", "water", "water"),
    (r"\b(cloud|fog|mist|sky|weather)\b", "sky", "cloud"),
    (r"\b(sun|shine|bright|summer|warm|light|dawn|daytime)\b", "fire", "sun"),
    (r"\b(moon|lunar|crescent)\b", "sky", "moon"),
    (r"\b(star|constellation)\b", "sky", "star"),
    (r"\b(fire|flame|burn|hearth|ash|smoke|hot|cook|roast|boil|heat)\b", "fire", "fire"),
    (r"\b(mountain|hill|peak|ridge|cliff|rock|stone|cave|valley|slope)\b", "nature", "mountain"),
    (r"\b(tree|wood|forest|woods|branch|trunk|log|timber|stick|bamboo|pine)\b", "nature", "tree"),
    (r"\b(flower|blossom|bloom|rose|petal|herb|garlic|leek|plant|grass|seed)\b", "nature", "flower"),
    (r"\b(leaf|leaves|green|grow|nature|earth|land|ground|soil|field|grass)\b", "nature", "leaf"),
    (r"\b(village|town|settlement|city|kotan|yard|garden|clearing|outside)\b", "place", "village"),
    (r"\b(house|home|hut|cise|roof|room|wall|window|floor|shelter|stay)\b", "home", "house"),
    (r"\b(door|gate|enter|exit|open|close)\b", "home", "door"),
    (r"\b(bowl|dish|cup|plate|tray|pot|pan|kettle|vessel|container|bucket)\b", "home", "bowl"),
    (r"\b(knife|blade|cut|sword|arrow|spear|bow|tool|axe|carve|slice|break)\b", "home", "knife"),
    (r"\b(book|paper|letter|write|read|story|epic|folktale|text|record|tale|scroll)\b", "home", "book"),
    (r"\b(boat|ship|canoe|sail)\b", "water", "boat"),
    (r"\b(harp|music|drum|flute|instrument|mukkuri|tonkori)\b", "home", "harp"),
    (r"\b(money|coin|treasure|gold|silver|rich|wealthy|price|buy|sell|pay|gift|value|ikor)\b", "food", "coin"),
    (r"\b(cloth|clothes|robe|wear|dress|coat|hat|shoe|belt|textile|garment|thread)\b", "home", "cloth"),
    (r"\b(eat|food|meal|rice|meat|bread|berry|fruit|apple|seed|salt|sweet|hungry|feed|taste)\b", "food", "food"),
    (r"\b(eye|see|look|watch|view|sight|visual|blind|tear|gaze)\b", "body", "eye"),
    (r"\b(ear|hear|listen|sound|noise|audio|deaf|ring)\b", "body", "ear"),
    (r"\b(hand|arm|finger|palm|hold|grab|catch|take|carry|give|touch|make|build|work)\b", "body", "hand"),
    (r"\b(foot|feet|leg|kick|stand|step|knee)\b", "body", "foot"),
    (r"\b(heart|mind|soul|love|feel|emotion|spirit|sad|happy|joy|kind|gentle|mood|chest)\b", "body", "heart"),
    (r"\b(elders?|master|chief|lord|god|deity|sacred|holy|pray|respect|honor|polite)\b", "person", "crown"),
    (r"\b(people|group|crowd|plural|friends?|companions?|family|clan|they|we|together|others?)\b", "person", "people"),
    (r"\b(person|human|man|woman|boy|girl|child|baby|mother|mom|father|dad|brother|sister|uncle|aunt|grandmother|grandfather|nephew|wife|husband|guest|you|i\b|me\b|he\b|she\b|self|name)\b", "person", "person"),
    (r"\b(speak|say|talk|tell|word|language|ask|answer|reply|call|quote|shout|whisper|voice|sing|song|greet|hello|thank)\b", "speech", "speech"),
    (r"\b(sound|cry|laugh|smile|roar|echo|thunder|cough|sigh|breath)\b", "speech", "sound"),
    (r"\b(walk|go|run|come|travel|move|journey|path|road|arrive|return|leave|hurry|climb|chase|follow)\b", "verb", "walk"),
    (r"\b(sleep|rest|dream|night|evening|lie|nap|bed|tired|quiet|calm|peace)\b", "time", "sleep"),
    (r"\b(up|above|over|high|rise|lift|top|climb|tall|sky|skyward|rooftop)\b", "place", "arrow_up"),
    (r"\b(down|below|under|low|fall|descend|drop|deep|bottom|sink)\b", "place", "arrow_down"),
    (r"\b(front|forward|ahead|before|next|towards?|to\b|into|direction|future|tomorrow)\b", "place", "arrow_r"),
    (r"\b(back|behind|after|return|from|away|past|yesterday|ago|previous|old)\b", "place", "arrow_l"),
    (r"\b(day|today|morning|noon|hour|time|moment|now|soon|early|late|while|during|when|minute|second)\b", "time", "clock"),
    (r"\b(year|month|week|season|spring|autumn|age|long ago|period|date|calendar|once|twice)\b", "time", "calendar"),
    (r"\b(place|where|here|there|locative|inside|outside|near|beside|side|between|around|middle|corner|area|spot)\b", "place", "pin"),
    (r"\b(good|yes|true|correct|right|well|fine|beautiful|pretty|nice|pure|safe|healthy|agree|sure|certain)\b", "nature", "check"),
    (r"\b(bad|no\b|not|never|none|nothing|nobody|wrong|evil|poor|sick|pain|hurt|die|dead|kill|danger|forbid|don't|without|lack|absent)\b", "body", "cross"),
    (r"\b(what|who|which|why|how|whether|question|wonder|maybe|perhaps|if|suppose|doubt)\b", "speech", "question"),
    (r"\b(big|large|huge|wide|broad|great|long|heavy|many|much|lots?|full|all|every|very|extremely|strong)\b", "adj", "big"),
    (r"\b(small|little|tiny|short|narrow|thin|light|few|some|part|piece|half|bit|slightly)\b", "adj", "small"),
    (r"\b(red|white|black|blue|yellow|dark|color|colour|paint|pale|clear|clean|dirty)\b", "adj", "diamond"),
    (r"\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundred|number|count|first|second|third|more|add|plus|both)\b", "num", "plus"),
    (r"\b(less|subtract|short of|only|alone|single|minus)\b", "num", "minus"),
    (r"\b(and|with|also|even|too|connect|join|attach|together|link|particle|marker|possess|have|own)\b", "grammar", "link"),
    (r"\b(fast|quick|sudden|power|energy|force|sharp|hard|loud|jump|strike|hit|throw|pull|push)\b", "fire", "bolt"),
    (r"\b(compare|than|like|as\b|same|equal|different|other|level|measure|weight|balance)\b", "grammar", "scale"),
    (r"\b(thing|object|item|tool|load|bundle|pack|layer|part|kind|type|sort|way|manner)\b", "grammar", "layers"),
]

FALLBACK_GLYPHS = ["diamond", "sparkle", "layers", "pin", "link", "scale"]


def strip_diacritics(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def safe_slug(text: str) -> str:
    s = strip_diacritics(text).lower()
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s or "word"


def classify(ainu: str, en: str, uk: str, pos: str) -> tuple[str, str]:
    blob = f"{ainu} {en} {uk}".lower()
    for pattern, cat, glyph in RULES:
        if re.search(pattern, blob):
            return cat, glyph
    pos_l = pos.lower()
    if "noun" in pos_l:
        return "home", "diamond"
    if "verb" in pos_l:
        return "verb", "bolt"
    if "adj" in pos_l or "adv" in pos_l:
        return "adj", "sparkle"
    if "num" in pos_l:
        return "num", "plus"
    if "pron" in pos_l:
        return "person", "person"
    if "interj" in pos_l:
        return "speech", "speech"
    idx = sum(ord(c) for c in ainu) % len(FALLBACK_GLYPHS)
    return "grammar", FALLBACK_GLYPHS[idx]


def render_svg(category: str, glyph_name: str, seed: int) -> str:
    bg1, bg2, ring, fg, acc = PALETTES[category]
    glyph = GLYPHS[glyph_name].format(fg=fg, acc=acc)
    gid = f"g{seed}"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
        f"<defs>"
        f'<radialGradient id="{gid}" cx="50%" cy="35%" r="70%">'
        f'<stop offset="0%" stop-color="{bg1}"/>'
        f'<stop offset="100%" stop-color="{bg2}"/>'
        f"</radialGradient>"
        f"</defs>"
        f'<rect x="6" y="6" width="116" height="116" rx="28" fill="url(#{gid})" stroke="{ring}" stroke-width="4" stroke-opacity=".55"/>'
        f'<path d="M24 18h80M24 110h80" stroke="{ring}" stroke-width="2" stroke-opacity=".22" stroke-linecap="round"/>'
        f"{glyph}"
        f"</svg>\n"
    )


def main() -> None:
    WORDS_DIR.mkdir(parents=True, exist_ok=True)
    # Clean old generated SVGs so re-runs stay exact
    for old in WORDS_DIR.glob("*.svg"):
        old.unlink()

    con = sqlite3.connect(DB_PATH)
    cur = con.cursor()

    candidates: list[dict] = []
    seen_keys: set[str] = set()

    # 1. All 220 unique lesson vocabulary words first
    for num, content in cur.execute("SELECT lesson_number, content FROM lessons ORDER BY lesson_number"):
        c = json.loads(content)
        for v in c.get("vocabulary", []):
            ainu = (v.get("ainu") or "").strip()
            key = ainu.lower()
            if not ainu or key in seen_keys:
                continue
            seen_keys.add(key)
            candidates.append(
                {
                    "key": key,
                    "ainu": ainu,
                    "pos": v.get("pos") or "",
                    "en": v.get("meaning") or "",
                    "uk": v.get("meaningUk") or "",
                    "priority": 1,
                }
            )

    # 2. Top clean lexicon words up to MAX_WORDS (prefer items with translations & concrete POS)
    lex_raw = cur.execute("SELECT content FROM datasets WHERE id='ainu-lexicon'").fetchone()
    if lex_raw:
        lex = json.loads(lex_raw[0])
        lex_scored = []
        for x in lex:
            lemma = (x.get("lemma") or "").strip()
            key = lemma.lower()
            if not lemma or key in seen_keys:
                continue
            if "=" in lemma or "-" in lemma or len(lemma) < 2 or re.match(r"^[A-Z0-9]+$", lemma):
                continue
            en = (x.get("dictTranslation") or x.get("gloss") or "").strip()
            uk = (x.get("uk") or "").strip()
            if not en and not uk:
                continue
            if not x.get("dictTranslation") and re.match(r"^[-\dA-Z.=+/]+$", en):
                continue
            pos = (x.get("pos") or "").lower()
            bonus = 10000 if pos == "noun" else 5000 if pos in ("verb", "adj", "num") else 2000 if x.get("dictTranslation") else 0
            lex_scored.append((bonus + (x.get("count") or 0), lemma, key, pos, en, uk))
        lex_scored.sort(key=lambda r: -r[0])
        for _, lemma, key, pos, en, uk in lex_scored:
            if len(candidates) >= MAX_WORDS:
                break
            seen_keys.add(key)
            candidates.append(
                {
                    "key": key,
                    "ainu": lemma,
                    "pos": pos,
                    "en": en,
                    "uk": uk,
                    "priority": 2,
                }
            )

    con.close()
    candidates = candidates[:MAX_WORDS]

    manifest_items: dict[str, dict] = {}
    used_filenames: set[str] = set()
    ai_count = 0
    svg_count = 0

    for idx, item in enumerate(candidates):
        key = item["key"]
        base_key = strip_diacritics(key)
        parts = [strip_diacritics(p.strip()) for p in re.split(r"[/,]", key) if p.strip()]

        # Check if an AI hero WebP exists for this key or any slash-variant
        ai_stem = None
        for cand_k in [base_key, *parts]:
            mapped = AI_HERO_MAP.get(cand_k)
            if mapped and (IMG_DIR / f"{mapped}.webp").exists():
                ai_stem = mapped
                break

        if ai_stem:
            manifest_items[key] = {
                "file": f"{ai_stem}.webp",
                "tier": "ai",
                "ainu": item["ainu"],
                "category": "hero",
            }
            ai_count += 1
            continue

        cat, glyph = classify(item["ainu"], item["en"], item["uk"], item["pos"])
        slug = safe_slug(item["ainu"])
        filename = f"{slug}.svg"
        if filename in used_filenames:
            filename = f"{slug}_{idx}.svg"
        used_filenames.add(filename)

        svg_content = render_svg(cat, glyph, idx)
        (WORDS_DIR / filename).write_text(svg_content, encoding="utf-8")

        manifest_items[key] = {
            "file": f"words/{filename}",
            "tier": "svg",
            "ainu": item["ainu"],
            "category": cat,
        }
        svg_count += 1

    # Ensure every AI hero stem itself is directly resolvable too
    for alias, stem in AI_HERO_MAP.items():
        if alias not in manifest_items and (IMG_DIR / f"{stem}.webp").exists():
            manifest_items[alias] = {
                "file": f"{stem}.webp",
                "tier": "ai",
                "ainu": alias.capitalize(),
                "category": "hero",
            }

    manifest = {
        "total": len(manifest_items),
        "primaryCount": len(candidates),
        "aiCount": ai_count,
        "svgCount": svg_count,
        "items": manifest_items,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {svg_count} SVGs + linked {ai_count} AI hero entries (total {len(manifest_items)} manifest keys, primary {len(candidates)} words).")


if __name__ == "__main__":
    main()

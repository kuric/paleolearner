// Експорт контенту ainu.sqlite у публічний JS-файл для веб-режиму (перегляд у браузері без Tauri).
// Використання: node tools/export_web_content.mjs [dbPath] [outFile]
// За замовчуванням: src-tauri/resources/ainu.sqlite -> public/ainu-content.js
//
// Після optimizer-а (tools/optimize_ainu_db.py) і експорту файлів
// (tools/export_content_files.py):
//   • у БД лишилися лише датасети (словник/лексикон/stats) і audio_clips з file_path;
//   • уроки/тексти лежать у content/lessons/<id>.json та content/texts/<id>.json;
//   • у веб-контенті зберігаються згенеровані метадані + gzip датасетів, а
//     lessonContent/textContent лишено (старі БД з content у колонці), якщо вони є.
import { DatabaseSync } from 'node:sqlite';
import { gzipSync, inflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const dbPath = resolve(process.argv[2] || 'src-tauri/resources/ainu.sqlite');
const outFile = resolve(process.argv[3] || 'public/ainu-content.js');

const db = new DatabaseSync(dbPath, { readOnly: true });

/** zlib-BLOB із БД -> `gzip:<base64>` (TEXT у JS-контенті веб-режиму). */
function encode(raw) {
  if (raw == null) return '';
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  const gz = buf[0] === 0x78 ? gzipSync(inflateSync(buf)) : buf;
  return `gzip:${gz.toString('base64')}`;
}

/** Декодує content (zlib BLOB або TEXT) у JS-об'єкт для легких метаданих. */
function parseContent(raw) {
  if (raw == null) return null;
  try {
    if (Buffer.isBuffer(raw)) return JSON.parse(inflateSync(raw).toString('utf8'));
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
}

const lessons = db
  .prepare(
    'SELECT id, lesson_number, level, title, ainu_title, summary, content FROM lessons ORDER BY lesson_number',
  )
  .all();
const lessonRows = [];
const lessonContent = {};
for (const l of lessons) {
  lessonRows.push({
    id: l.id,
    lesson_number: l.lesson_number,
    level: l.level,
    title: l.title,
    ainu_title: l.ainu_title,
    summary: l.summary,
  });
  // Після export_content_files.py content у БД = NULL; файли лежать у public/content/lessons.
  // Якщо колонка ще заповнена (стара БД) — лишаємо, щоб веб-режим працював без файлів.
  if (l.content != null) lessonContent[l.id] = encode(l.content);
}

const datasets = {};
for (const d of db.prepare('SELECT id, content FROM datasets').all()) {
  datasets[d.id] = encode(d.content);
}

const texts = [];
const textContent = {};
for (const t of db.prepare('SELECT id, title, content FROM texts ORDER BY id').all()) {
  if (t.content != null) textContent[t.id] = encode(t.content);
  const parsed = parseContent(t.content);
  // Компактний формат: { m: метадані, l: рядки }
  const meta = parsed?.m || parsed || {};
  texts.push({
    id: t.id,
    title: t.title || meta.nameEn || t.id,
    nameEn: meta.nameEn || t.title || t.id,
    nameUa: meta.nameUa || null,
    wordCount: meta.wordCount,
    lineCount: meta.lineCount,
  });
}

// Відносні шляхи аудіо (після оптимізації в audio_clips лише file_path).
const audioPaths = {};
try {
  for (const a of db.prepare('SELECT phrase_key, file_path FROM audio_clips').all()) {
    if (a.file_path) audioPaths[a.phrase_key] = a.file_path;
  }
} catch {
  /* таблиці audio_clips може не бути */
}

const payload = {
  lessons: lessonRows,
  lessonContent,
  datasets,
  texts,
  textContent,
  audioPaths,
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `globalThis.__PALEOQUEST_DB__ = ${JSON.stringify(payload)};\n`, 'utf8');

console.log(
  `Exported ${lessonRows.length} lessons, ${Object.keys(datasets).length} datasets, ${texts.length} texts, ${Object.keys(audioPaths).length} audio -> ${outFile} (${(JSON.stringify(payload).length / 1024 / 1024).toFixed(2)} MB)`,
);

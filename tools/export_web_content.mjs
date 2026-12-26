// Експорт контенту ainu.sqlite у публічний JS-файл для веб-режиму (перегляд у браузері без Tauri).
// Використання: node tools/export_web_content.mjs [dbPath] [outFile]
// За замовчуванням: src-tauri/resources/ainu.sqlite -> public/ainu-content.js
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const dbPath = resolve(process.argv[2] || "src-tauri/resources/ainu.sqlite");
const outFile = resolve(process.argv[3] || "public/ainu-content.js");

const db = new DatabaseSync(dbPath, { readOnly: true });

const lessons = db
  .prepare(
    "SELECT id, lesson_number, level, title, ainu_title, summary, content FROM lessons ORDER BY lesson_number",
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
  lessonContent[l.id] = l.content;
}

const datasets = {};
for (const d of db.prepare("SELECT id, content FROM datasets").all()) {
  datasets[d.id] = d.content;
}

const texts = [];
const textContent = {};
for (const t of db
  .prepare("SELECT id, title, content FROM texts ORDER BY id")
  .all()) {
  textContent[t.id] = t.content;
  let meta = {};
  try {
    meta = JSON.parse(t.content);
  } catch {
    /* ignore */
  }
  texts.push({
    id: t.id,
    title: t.title || meta.nameEn || t.id,
    nameEn: meta.nameEn || t.title || t.id,
    nameUa: meta.nameUa || null,
    wordCount: meta.wordCount,
    lineCount: meta.lineCount ?? meta.lines?.length,
  });
}

const payload = {
  lessons: lessonRows,
  lessonContent,
  datasets,
  texts,
  textContent,
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(
  outFile,
  `globalThis.__PALEOQUEST_DB__ = ${JSON.stringify(payload)};\n`,
  "utf8",
);

console.log(
  `Exported ${lessonRows.length} lessons, ${Object.keys(datasets).length} datasets, ${texts.length} texts -> ${outFile} (${(JSON.stringify(payload).length / 1024 / 1024).toFixed(2)} MB)`,
);

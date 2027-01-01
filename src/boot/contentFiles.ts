// Читання важкого контенту з окремих файлів (див. OptimizeDB.md).
//
// Контент уроків (`content/lessons/<id>.json`) і текстів корпусу
// (`content/texts/<id>.json`) складається з БД у файли (tools/export_content_files.py)
// і читається на вимогу — лише потрібний урок/текст, а не вся база.
//
// Джерела:
//   • Tauri — appData/packs/<lang>/content/... або ресурси застосунку
//     ($RESOURCE/content/... для bundled-пакета, у dev — src-tauri/resources/content);
//   • веб-режим — `content/...` із public/ (dist/spa/content).

import { isTauriRuntime } from 'src/boot/database';

function safeName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function normalizeBase(base: string): string {
  return base.replace(/\/+$/, '');
}

let baseUrlPromise: Promise<string> | null = null;

/** Базовий URL для `content/...` у веб-режимі (один на запуск). */
async function contentBase(): Promise<string> {
  if (baseUrlPromise) return baseUrlPromise;
  baseUrlPromise = (async () => {
    if (typeof window === 'undefined') return './content';
    // dist/spa/index.html -> відносно нього лежить content/
    const base = document.baseURI ? new URL(document.baseURI).href : window.location.href;
    return normalizeBase(new URL('./content', base).href);
  })();
  return baseUrlPromise;
}

async function readTextFile(path: string): Promise<string | null> {
  try {
    const fs = await import('@tauri-apps/plugin-fs');
    const data = await fs.readFile(path);
    return new TextDecoder().decode(data);
  } catch {
    return null;
  }
}

/**
 * Читає JSON-файл контенту `content/<kind>/<id>.json`.
 * Повертає `null`, якщо файлу немає (тоді викликач може відкотитися до БД).
 */
export async function readContentJson<T = any>(
  kind: 'lessons' | 'texts',
  id: string,
): Promise<T | null> {
  const name = `${safeName(id)}.json`;
  if (typeof window === 'undefined') return null;

  if (!isTauriRuntime()) {
    try {
      const res = await fetch(`${await contentBase()}/${kind}/${name}`);
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  // Tauri: спершу appData (після копіювання), далі — ресурси застосунку.
  const candidates: string[] = [];
  try {
    const { appDataDir, join } = await import('@tauri-apps/api/path');
    const base = await appDataDir();
    candidates.push(await join(base, 'packs', 'ainu', 'content', kind, name));
  } catch {
    /* ignore */
  }
  try {
    const { resolveResource, join } = await import('@tauri-apps/api/path');
    const resDir = await resolveResource('content');
    candidates.push(await join(resDir, kind, name));
  } catch {
    /* ignore */
  }
  // dev-режим: відносно cwd застосунку
  candidates.push(`resources/content/${kind}/${name}`);

  for (const path of candidates) {
    const text = await readTextFile(path);
    if (!text) continue;
    try {
      return JSON.parse(text) as T;
    } catch {
      /* пошкоджений файл — пробуємо наступний шлях */
    }
  }
  return null;
}

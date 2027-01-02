// Читання важкого контенту з окремих файлів (див. OptimizeDB.md).
//
// Контент уроків (`content/lessons/<id>.json`) і текстів корпусу
// (`content/texts/<id>.json`) складається з БД у файли (tools/export_content_files.py)
// і читається на вимогу — лише потрібний урок/текст, а не вся база.
//
// Джерела (однакові для всіх платформ): `content/...` із `public/` → у збірці
// цe `dist/spa/content/...` (Tauri embedded-асети у `libaynu_itak.so`).
// У Tauri читаємо через `fetch()` (frontend asset protocol — той самий, що й у браузері),
// з фолбеком на Rust-команду `read_content_file` (app.asset_resolver().get) —
// без fs-плагіна і без дублювання файлів у `bundle.resources`.

import { isTauriRuntime } from 'src/boot/database';

function safeName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function normalizeBase(base: string): string {
  return base.replace(/\/+$/, '');
}

let baseUrlPromise: Promise<string> | null = null;

/** Базовий URL для `content/...` — однаково для веб-режиму й Tauri. */
async function contentBase(): Promise<string> {
  if (baseUrlPromise) return baseUrlPromise;
  baseUrlPromise = (async () => {
    if (typeof window === 'undefined') return './content';
    // dist/spa/index.html -> відносно нього лежить content/
    // (у Tauri це http://tauri.localhost/content — вбудовані асети)
    const base = document.baseURI ? new URL(document.baseURI).href : window.location.href;
    return normalizeBase(new URL('./content', base).href);
  })();
  return baseUrlPromise;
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

  const url = `${await contentBase()}/${kind}/${name}`;

  // Одинаково для всіх платформ: `fetch()` до embedded-асетів
  // (у браузері — ./content/..., у Tauri — http://tauri.localhost/content/...).
  try {
    const res = await fetch(url);
    if (res.ok) return (await res.json()) as T;
  } catch {
    /* fall through */
  }

  // Фолбек (Tauri): Rust-команда `read_content_file` → asset_resolver().get(...)
  // (те саме embedded-асети; працює і на Android, і в dev).
  if (isTauriRuntime()) return readContentViaRust(kind, name);
  return null;
}

/**
 * Фолбек: читає файл контенту з embedded-асетів власною Rust-командою
 * (`app.asset_resolver().get("/content/<kind>/<name>")`).
 */
async function readContentViaRust<T>(kind: 'lessons' | 'texts', name: string): Promise<T | null> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const text = await invoke<string | null>('read_content_file', { kind, name });
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

// Розпакування контенту з мовної БД.
//
// Після оптимізації (див. OptimizeDB.md) колонки `content` у таблицях
// lessons / datasets / texts зберігаються як zlib-стиснені BLOB-и
// (або як gzip-рядок `gzip:<base64>` у веб-режимі).
// Тут — єдина точка розпакування: у Tauri використовуємо нативний
// DecompressionStream (WebView2 / WKWebView / Android WebView), у Node
// (тести/скрипти) — zlib із `node:zlib`.

/** Підписи стиснених потоків: gzip — 0x1f 0x8b; zlib — 0x78 + FLG (0x01/0x5e/0x9c/0xda). */
const GZIP_SIG = [0x1f, 0x8b];
const ZLIB_FLG = new Set([0x01, 0x5e, 0x9c, 0xda]);

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * Витягує сирі байти зі значення `content`.
 * @tauri-apps/plugin-sql може повернути BLOB як:
 *   • масив чисел (JSON-серіалізація бінарника з Rust),
 *   • Uint8Array,
 *   • «сирий» бінарний JS-рядок (деякі мобільні WebView).
 */
function typedCopy(raw: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] & 0xff;
  return out;
}

function toRawBytes(raw: unknown): Uint8Array | null {
  // Не покладаємось на instanceof: Uint8Array може прийти з іншого realm (WebView/Node).
  if (raw && typeof raw === 'object' && typeof (raw as ArrayLike<number>).length === 'number') {
    return typedCopy(raw as ArrayLike<number>);
  }
  if (Array.isArray(raw)) return typedCopy(raw as number[]);
  if (typeof raw === 'string') {
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i) & 0xff;
    return out;
  }
  return null;
}

/** Розпаковує zlib/gzip байти у UTF-8 рядок. */
export async function inflateToString(bytes: Uint8Array, format: 'zlib' | 'gzip'): Promise<string> {
  // Основне середовище — WebView (Tauri) і браузер: нативний DecompressionStream
  if (typeof DecompressionStream !== 'undefined') {
    // У типах TS zlib-формат DecompressionStream називається 'deflate'
    const dsFormat: CompressionFormat = format === 'gzip' ? 'gzip' : 'deflate';
    const stream = new Blob([bytes as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream(dsFormat));
    return new Response(stream).text();
  }
  // Node (юніт-тести / скрипти)
  const zlib = await import('node:zlib');
  const buf = format === 'gzip' ? zlib.gunzipSync(bytes) : zlib.inflateSync(bytes);
  return buf.toString('utf8');
}

export async function decodeContent(raw: unknown): Promise<string | null> {
  if (raw == null) return null;
  // Веб-контент: `gzip:<base64>`
  if (typeof raw === 'string' && raw.startsWith('gzip:')) {
    return inflateToString(base64ToBytes(raw.slice(5)), 'gzip');
  }
  const bytes = toRawBytes(raw);
  if (bytes && bytes.length >= 2) {
    // 0x1f 0x8b — gzip; 0x78 0x9c (або інший рівень) — zlib (deflate з обгорткою).
    const h0 = bytes[0];
    const h1 = bytes[1];
    if (h0 === GZIP_SIG[0] && h1 === GZIP_SIG[1]) return inflateToString(bytes, 'gzip');
    if (h0 === 0x78 && ZLIB_FLG.has(h1)) return inflateToString(bytes, 'zlib');
  }
  if (typeof raw === 'string') return raw;
  if (bytes) return new TextDecoder().decode(bytes);
  return String(raw);
}

/** Декодує `content` і одразу парсить JSON. */
export async function decodeJson<T>(raw: unknown, fallback: T): Promise<T> {
  try {
    const text = await decodeContent(raw);
    if (text == null || text === '') return fallback;
    return JSON.parse(text) as T;
  } catch (e) {
    console.warn('Не вдалося розпакувати/розібрати JSON із БД:', e);
    return fallback;
  }
}

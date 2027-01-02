// Перевірка, що контент-файли (уроки, тексти, аудіо) реально потрапили
// у frontend-асети APK (embedded assets Tauri), а не лише в resources/.
//
// Чому це потрібно: Tauri v2 на Android зашиває `frontendDist` (dist/spa)
// ПРЯМО в нативну бібліотеку `lib/<abi>/libaynu_itak.so` (у вигляді
// embedded-ассетів байт-в-байт), а не в `assets/` APK. Тому перевірити
// наявність уроків достатньо по `strings` нативної бібліотеки — без
// розпакування віртуального `assets/resources/...` (він лежить у
// `assets/resources/...` і не є frontend-асетом, а з ресурсів Android
// читається лише через AssetManager/fs-плагін).
//
// Використання: node tools/check-apk-assets.mjs <path/to/app.apk> [--quiet]
// Коди виходу: 0 — усе на місці, 1 — бракує файлів (друкує перелік).

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APK = process.argv[2] ? resolve(process.argv[2]) : null;
const QUIET = process.argv.includes('--quiet');

if (!APK || !existsSync(APK)) {
  console.error('❌ Вкажіть шлях до APK: node tools/check-apk-assets.mjs <app.apk>');
  console.error(`   (наприклад, ${resolve(ROOT, 'release/aynu-itak-0.0.7-release.apk')})`);
  process.exit(1);
}

/** Список індексів файлів у zip (APK) через системний `unzip -l`. */
function apkNames(apk) {
  const out = execFileSync('unzip', ['-l', apk], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out
    .split('\n')
    .map((l) => {
      const m = /^\s*\d+\s+\S+\s+\S+\s+(.+)$/.exec(l);
      return m ? m[1].trim() : null;
    })
    .filter(Boolean);
}

/** Розпаковує один файл з APK у буфер. */
function apkRead(apk, name) {
  return execFileSync('unzip', ['-p', apk, name], { maxBuffer: 64 * 1024 * 1024 });
}

const names = apkNames(APK);

/** Найбільша `.so` з `lib/<abi>/` — це libaynu_itak.so (embedded frontend assets). */
const soNames = names
  .filter((n) => /^lib\/[^/]+\/libaynu_itak\.so$/.test(n))
  .sort((a, b) => a.length - b.length);
const libSo = soNames.find((n) => n.includes('arm64-v8a')) ?? soNames[0] ?? null;

if (!libSo) {
  console.error(`❌ В APK ${APK} не знайдено lib/*/libaynu_itak.so — перевірте збірку.`);
  process.exit(1);
}

/** Витягує «рядки» (ASCII/UTF-8 послідовності) з бінаря як буфер -> масив байтів. */
function stringsOf(buf, minLen = 8) {
  const out = [];
  let cur = '';
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    if (c >= 0x20 && c < 0x7f) {
      cur += String.fromCharCode(c);
    } else {
      if (cur.length >= minLen) out.push(cur);
      cur = '';
    }
  }
  if (cur.length >= minLen) out.push(cur);
  return out.join('\n');
}

const soBuf = apkRead(APK, libSo);
const soText = stringsOf(soBuf);

/**
 * Очікуємо, що КОЖЕН файл контенту є в embedded-асетах:
 * `lessons/<id>.json`, `texts/<id>.json`, `audio/<hash>.opus`
 * (ключі ассетів — відносно кореня frontendDist, тому шукаємо підрядок
 * `/<kind>/<name>` — Tauri ставить слеш перед ключем).
 * `frontendDist` = `dist/spa` (Quasar копіює туди `public/`), тому беремо
 * еталон з `public/content` і `public/audio` — саме те, що йде у бандл.
 */
/** Рекурсивний вивід файлів каталогу (через системний `find`, без залежностей). */
function walkFiles(dir) {
  try {
    return execFileSync('find', [dir, '-type', 'f'], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
  } catch {
    return [];
  }
}

const rels = (root, files) => files.map((f) => f.slice(root.length + 1).replaceAll('\\', '/'));
const lessonsDir = resolve(ROOT, 'public/content/lessons');
const textsDir = resolve(ROOT, 'public/content/texts');
const audioDir = resolve(ROOT, 'public/audio');

// `public/content` у Vite копіюється в `dist/spa/content/...`, а `public/audio` →
// `dist/spa/audio/...`. Очікуємо ключі `content/lessons/...`, `content/texts/...`, `audio/...`.
const expected = [
  ...rels(lessonsDir, walkFiles(lessonsDir)).map((p) => `content/lessons/${p}`),
  ...rels(textsDir, walkFiles(textsDir)).map((p) => `content/texts/${p}`),
  ...rels(audioDir, walkFiles(audioDir)).map((p) => `audio/${p}`),
];

const missing = expected.filter((k) => !soText.includes(`/${k}`));
// також перевіримо, що APK справді містить хоч один файл `index.html`-асет
// (Tauri embedded сайти містять "/index.html" у рядках .so).

if (expected.length === 0) {
  console.error(
    '❌ Не знайдено вихідних файлів контенту в public/content або public/audio — нічого перевіряти.',
  );
  process.exit(1);
}

const ok = missing.length === 0;
const report = [
  `APK: ${APK}`,
  `Library: ${libSo} (${(soBuf.length / 1024 / 1024).toFixed(1)} MB)`,
  `Очікується embedded-асетів: ${expected.length}`,
  `Знайдено: ${expected.length - missing.length} / ${expected.length}`,
];
if (!ok) {
  report.push(`❌ Бракує ${missing.length} файлів (перші 10):`);
  for (const m of missing.slice(0, 10)) report.push(`   • ${m}`);
  report.push(
    '   Причина: `frontendDist` (dist/spa) не містить цих файлів, або збірка APK виконалася без `quasar build`.',
  );
  report.push('   Перевірте, що `pnpm run build` копіює public/content і public/audio у dist/spa.');
} else {
  report.push('✅ Усі уроки, тексти й аудіо в embedded-асетах APK (libaynu_itak.so).');
}
if (QUIET) {
  console.log(report[report.length - 1]);
} else {
  console.log(report.join('\n'));
}
process.exit(ok ? 0 : 1);

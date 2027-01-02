#!/usr/bin/env node
// Синхронізація версії у всіх місцях проєкту.
//
// Використання:
//   node tools/set-version.mjs 0.1.0          # виставити версію
//   node tools/set-version.mjs --bump patch   # 0.0.7 -> 0.0.8
//   node tools/set-version.mjs --show          # показати поточні версії
//
// Оновлює: package.json, src-tauri/tauri.conf.json, src-tauri/Cargo.toml,
// src-tauri/Cargo.lock (пакет aynu-itak), public/version.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const FILES = {
  pkg: join(ROOT, 'package.json'),
  tauri: join(ROOT, 'src-tauri', 'tauri.conf.json'),
  cargo: join(ROOT, 'src-tauri', 'Cargo.toml'),
  lock: join(ROOT, 'src-tauri', 'Cargo.lock'),
  web: join(ROOT, 'public', 'version.json'),
};

function readJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}
function writeJson(p, obj) {
  writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function parseVer(v) {
  const m = String(v)
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((x) => Number(x));
  if (m.length !== 3 || m.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error(`Некоректна версія: ${v}`);
  }
  return m;
}
function bump(v, kind) {
  const [maj, min, pat] = parseVer(v);
  if (kind === 'major') return `${maj + 1}.0.0`;
  if (kind === 'minor') return `${maj}.${min + 1}.0`;
  if (kind === 'patch') return `${maj}.${min}.${pat + 1}`;
  throw new Error(`Невідомий тип бампа: ${kind}`);
}

function show() {
  const pkg = readJson(FILES.pkg).version;
  const tauri = readJson(FILES.tauri).version;
  const cargo = (readFileSync(FILES.cargo, 'utf8').match(/^version\s*=\s*"([^"]+)"/m) || [])[1];
  const web = existsSync(FILES.web) ? readJson(FILES.web).version : '-';
  console.log(`package.json:       ${pkg}`);
  console.log(`tauri.conf.json:    ${tauri}`);
  console.log(`Cargo.toml:         ${cargo}`);
  console.log(`public/version.json: ${web}`);
  const all = new Set([pkg, tauri, cargo, web]);
  if (all.size !== 1) console.log('⚠ версії не синхронізовані');
  return { pkg, tauri, cargo, web };
}

function apply(version) {
  parseVer(version);

  const pkg = readJson(FILES.pkg);
  pkg.version = version;
  writeJson(FILES.pkg, pkg);

  const tauri = readJson(FILES.tauri);
  tauri.version = version;
  writeJson(FILES.tauri, tauri);

  // Cargo.toml — перше поле version у секції [package]
  const cargo = readFileSync(FILES.cargo, 'utf8');
  const nextCargo = cargo.replace(/^(version\s*=\s*")[^"]+(")/m, `$1${version}$2`);
  writeFileSync(FILES.cargo, nextCargo, 'utf8');

  // Cargo.lock — блок пакета aynu-itak
  if (existsSync(FILES.lock)) {
    const lock = readFileSync(FILES.lock, 'utf8');
    const nextLock = lock.replace(
      /(\[\[package\]\]\s*\nname = "aynu-itak"\s*\nversion = ")[^"]+(")/,
      `$1${version}$2`,
    );
    writeFileSync(FILES.lock, nextLock, 'utf8');
  }

  writeJson(FILES.web, {
    name: pkg.productName || pkg.name,
    version,
    builtAt: new Date().toISOString(),
  });

  console.log(
    `✅ Версія ${version} виставлена: package.json, tauri.conf.json, Cargo.toml, public/version.json`,
  );
}

const args = process.argv.slice(2);
if (args.includes('--show') || args.length === 0) {
  show();
} else if (args[0] === '--bump') {
  const cur = readJson(FILES.pkg).version;
  apply(bump(cur, args[1] || 'patch'));
} else {
  apply(args[0].replace(/^v/i, ''));
}

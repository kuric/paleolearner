# Етап 1: Ініціалізація проєкту, Tauri v2, SQLite та базовий UI

## 1. Створення проєкту та інтеграція Tauri v2

### 1.1. Команди ініціалізації (Ubuntu 24.04)
```bash
# 1. Створення Quasar проєкту (Vue 3 + TypeScript + Pinia + Vite)
npm init quasar@latest
# Виберіть: App with Quasar CLI -> Quasar v2 -> TypeScript -> Vite -> Pinia, Vue-i18n

cd paleo-quest

# 2. Встановлення Tauri v2 CLI та API
npm install -D @tauri-apps/cli@latest
npm install @tauri-apps/api@latest

# 3. Ініціалізація Tauri (вкажіть devUrl: http://localhost:9000, frontendDist: ../dist/spa)
npx tauri init

# 4. Встановлення офіційних плагінів Tauri v2 (SQLite, FS, Dialog)
npm run tauri add sql
npm run tauri add fs
npm run tauri add dialog

# 5. Ініціалізація Android (переконайтеся, що ANDROID_HOME та NDK прописані у ~/.bashrc)
npx tauri android init
```

### 1.2. Налаштування Rust (`src-tauri/Cargo.toml` та `src-tauri/src/lib.rs`)
У `src-tauri/Cargo.toml` переконайтеся, що увімкнено фічу `sqlite`:
```toml
[dependencies]
tauri = { version = "2", features = ["protocol-asset"] }
tauri-plugin-sql = { version = "2", features = ["sqlite"] }
tauri-plugin-fs = "2"
tauri-plugin-dialog = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

У `src-tauri/tauri.conf.json` увімкніть `assetProtocol`, щоб локальні аудіо та картинки з `AppData` відкривалися у WebView без помилок CORS:
```json
{
  "app": {
    "security": {
      "csp": "default-src 'self' asset: http://asset.localhost; media-src 'self' asset: http://asset.localhost blob: data:; img-src 'self' asset: http://asset.localhost blob: data:",
      "assetProtocol": {
        "enable": true,
        "scope": ["\$APPDATA/**", "\$RESOURCE/**"]
      }
    }
  }
}
```

### 1.3. Дозволи Tauri v2 (`src-tauri/capabilities/default.json`)
```json
{
  "\$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Default capabilities for PaleoQuest",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "sql:default",
    "sql:allow-load",
    "sql:allow-execute",
    "sql:allow-select",
    "sql:allow-close",
    "fs:default",
    "fs:allow-app-read-recursive",
    "fs:allow-app-write-recursive",
    "fs:allow-copy-file",
    "fs:allow-mkdir",
    "fs:allow-exists",
    "dialog:default",
    "dialog:allow-open"
  ]
}
```

---

## 2. Шар роботи з SQLite (`src/boot/database.ts`)

```typescript
import Database from '@tauri-apps/plugin-sql';
import { appDataDir, join } from '@tauri-apps/api/path';
import { exists, mkdir } from '@tauri-apps/plugin-fs';

let userDb: Database | null = null;
const activeLangDbs: Map<string, Database> = new Map();

export async function initUserDatabase(): Promise<Database> {
  if (userDb) return userDb;

  const dataDir = await appDataDir();
  const packsDir = await join(dataDir, 'packs');
  if (!(await exists(packsDir))) {
    await mkdir(packsDir, { recursive: true });
  }

  const dbPath = await join(dataDir, 'user_progress.sqlite');
  userDb = await Database.load(`sqlite:${dbPath}`);

  await userDb.execute(`
    CREATE TABLE IF NOT EXISTS user_lessons (
      lang_code TEXT NOT NULL,
      lesson_id INTEGER NOT NULL,
      stars INTEGER DEFAULT 0,
      completed_at TEXT,
      PRIMARY KEY (lang_code, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS user_terms (
      lang_code TEXT NOT NULL,
      term_id INTEGER NOT NULL,
      is_bookmarked INTEGER DEFAULT 0,
      mastery_level INTEGER DEFAULT 0,
      next_review_at TEXT,
      PRIMARY KEY (lang_code, term_id)
    );

    CREATE TABLE IF NOT EXISTS daily_activity (
      activity_date TEXT PRIMARY KEY,
      lang_code TEXT NOT NULL,
      xp_earned INTEGER DEFAULT 0,
      time_spent_sec INTEGER DEFAULT 0,
      daily_lesson_done INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS installed_packs (
      lang_code TEXT PRIMARY KEY,
      name_uk TEXT NOT NULL,
      name_en TEXT NOT NULL,
      db_filename TEXT NOT NULL,
      installed_at TEXT NOT NULL
    );
  `);

  return userDb;
}

export async function getLanguageDb(langCode: string): Promise<Database> {
  if (activeLangDbs.has(langCode)) {
    return activeLangDbs.get(langCode)!;
  }
  const dataDir = await appDataDir();
  const dbPath = await join(dataDir, 'packs', langCode, `${langCode}.sqlite`);
  const db = await Database.load(`sqlite:${dbPath}`);
  activeLangDbs.set(langCode, db);
  return db;
}
```

---

## 3. Дизайн-система та Головний Лейаут (`src/css/app.scss` та `MainLayout.vue`)

### 3.1. Фіолетова палітра як у референсі (`src/css/app.scss`)
```scss
:root {
  --bg-gradient: linear-gradient(180deg, #4a148c 0%, #311b92 50%, #1a0e42 100%);
  --card-surface: rgba(255, 255, 255, 0.12);
  --card-surface-hover: rgba(255, 255, 255, 0.18);
  --accent-pink: #e91e63;
  --accent-green: #00e676;
  --accent-gold: #ffd54f;
  --text-main: #ffffff;
  --text-muted: rgba(255, 255, 255, 0.72);
}

body {
  background: var(--bg-gradient);
  color: var(--text-main);
  font-family: 'Inter', 'Roboto', sans-serif;
  user-select: none;
  overflow-x: hidden;
}

.glass-card {
  background: var(--card-surface);
  backdrop-filter: blur(12px);
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.15);
}
```

### 3.2. Головний лейаут із 5 вкладками (`src/layouts/MainLayout.vue`)
```vue
<template>
  <q-layout view="hHh lpR fFf" class="main-bg">
    <!-- Верхній статус-бар -->
    <q-header class="bg-transparent q-px-md q-pt-sm">
      <div class="row items-center justify-between">
        <!-- Перемикач мови -->
        <q-btn round flat class="glass-card" @click="openLangSwitcher">
          <q-avatar size="32px">
            <img :src="currentLangFlag" />
          </q-avatar>
        </q-btn>

        <!-- Стрік днів -->
        <div class="glass-card q-px-md q-py-xs row items-center q-gutter-x-xs">
          <q-icon name="bolt" color="amber" size="20px" />
          <span class="text-weight-bold">{{ userStore.streakDays }} ДНІВ</span>
        </div>

        <!-- Імпорт пакетів / Подарунок -->
        <q-btn round flat icon="add_circle_outline" class="glass-card" @click="importLanguagePack" />
      </div>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <!-- Нижня панель навігації (5 вкладок як у референсі) -->
    <q-footer class="bg-deep-purple-10">
      <q-tabs
        v-model="activeTab"
        dense
        active-color="amber"
        indicator-color="transparent"
        class="text-grey-4 q-py-xs"
      >
        <q-route-tab name="home" to="/" icon="explore" label="Вивчення" />
        <q-route-tab name="map" to="/map" icon="school" label="Навчання" />
        <q-route-tab name="review" to="/review" icon="menu_book" label="Повторення" />
        <q-route-tab name="profile" to="/profile" icon="person" label="Профіль" />
        <q-route-tab name="packs" to="/packs" icon="inventory_2" label="Пакети" />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>
```

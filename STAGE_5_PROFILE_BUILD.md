# Етап 5: Імпорт мовних пакетів, Профіль користувача та Збірка

## 1. Композабл імпорту `.zip` / `.sqlite` мовних пакетів (`src/composables/usePackImporter.ts`)

Користувач може завантажити створений у `pack_builder.py` архів `ainu.zip` або `cholti.zip` прямо у застосунок на телефоні чи ПК.

```typescript
import { open } from '@tauri-apps/plugin-dialog';
import { readFile, writeFile, mkdir, exists } from '@tauri-apps/plugin-fs';
import { appDataDir, join } from '@tauri-apps/api/path';
import JSZip from 'jszip'; // npm install jszip
import { initUserDatabase, getLanguageDb } from 'src/boot/database';

export function usePackImporter() {
  async function importPackFromFile() {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'PaleoQuest Language Pack', extensions: ['zip'] }],
    });

    if (!selected || typeof selected !== 'string') return null;

    const zipBytes = await readFile(selected);
    const zip = await JSZip.loadAsync(zipBytes);

    // Знаходимо .sqlite файл всередині архіву
    const sqliteFile = Object.keys(zip.files).find((name) => name.endsWith('.sqlite'));
    if (!sqliteFile) throw new Error('Архів не містить файлу бази даних .sqlite');

    const langCode = sqliteFile.replace('.sqlite', '');
    const targetDir = await join(await appDataDir(), 'packs', langCode);

    if (!(await exists(targetDir))) {
      await mkdir(targetDir, { recursive: true });
    }

    // Розпаковуємо всі файли (БД, аудіо, картинки)
    for (const [relativePath, entry] of Object.entries(zip.files)) {
      if (entry.dir) {
        await mkdir(await join(targetDir, relativePath), { recursive: true });
      } else {
        const content = await entry.async('uint8array');
        await writeFile(await join(targetDir, relativePath), content);
      }
    }

    // Читаємо метадані з розпакованої БД і реєструємо мову
    const langDb = await getLanguageDb(langCode);
    const meta = await langDb.select<any[]>('SELECT * FROM language_meta LIMIT 1');

    if (meta.length > 0) {
      const userDb = await initUserDatabase();
      await userDb.execute(
        `INSERT INTO installed_packs (lang_code, name_uk, name_en, db_filename, installed_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(lang_code) DO UPDATE SET installed_at = excluded.installed_at`,
        [langCode, meta[0].name_uk, meta[0].name_en, sqliteFile]
      );
    }

    return langCode;
  }

  return { importPackFromFile };
}
```

## 2. Сторінка Профілю та Статистики (`src/pages/ProfilePage.vue`)

Відображає прогрес %, витрачений час, кількість слів, загальні XP та картку поточної мови (Айну / Чольті).

```vue
<template>
  <q-page class="q-pa-md">
    <div class="column items-center q-my-md">
      <q-avatar size="80px" color="deep-purple-5" text-color="white" class="text-h4">
        {{ userStore.userName.charAt(0) }}
      </q-avatar>
      <div class="text-h5 text-weight-bold q-mt-sm">{{ userStore.userName }}</div>
    </div>

    <!-- 3 метрики: Прогрес, Витрачений час, Слова -->
    <div class="row q-col-gutter-sm q-mb-md">
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-grey-3">Прогрес</div>
          <div class="text-subtitle1 text-weight-bold">{{ courseStore.completionPercentage }}%</div>
        </div>
      </div>
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-grey-3">Час</div>
          <div class="text-subtitle1 text-weight-bold">{{ userStore.formattedTotalTime }}</div>
        </div>
      </div>
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-grey-3">Слова</div>
          <div class="text-subtitle1 text-weight-bold">{{ userStore.totalLearnedWords }}</div>
        </div>
      </div>
    </div>

    <!-- Загальні очки XP -->
    <div class="glass-card q-pa-md q-mb-md row items-center q-gutter-x-md">
      <q-icon name="military_tech" color="amber" size="42px" />
      <div>
        <div class="text-h6 text-weight-bold">{{ userStore.totalXp }} очок</div>
        <div class="text-caption text-grey-3">
          {{ userStore.weeklyXp }} очок зароблено за останні 7 днів
        </div>
      </div>
    </div>

    <!-- Досягнення -->
    <div class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">Досягнення</div>
      <div class="row q-col-gutter-sm text-center">
        <div class="col-4">
          <q-icon name="bolt" size="36px" :color="userStore.streakDays >= 7 ? 'amber' : 'grey-6'" />
          <div class="text-caption q-mt-xs">Страйк 7 днів</div>
        </div>
        <div class="col-4">
          <q-icon name="auto_stories" size="36px" :color="userStore.totalLearnedWords >= 50 ? 'amber' : 'grey-6'" />
          <div class="text-caption q-mt-xs">50 слів</div>
        </div>
        <div class="col-4">
          <q-icon name="emoji_events" size="36px" :color="courseStore.completedLessonIds.size >= 10 ? 'amber' : 'grey-6'" />
          <div class="text-caption q-mt-xs">Майстер уроків</div>
        </div>
      </div>
    </div>
  </q-page>
</template>
```

## 3. Команди збірки та підпису (Android APK/AAB та Linux/Windows)

### 3.1. Збірка під Desktop (Linux `.deb`/`.AppImage` або Windows `.exe` через GitHub Actions)
```bash
# Збірка Quasar SPA + Tauri Desktop бандл
npx tauri build
```

### 3.2. Збірка та підпис Android `.apk` власним ключем (Ubuntu 24.04)
```bash
# 1. Збірка релізного APK
npx tauri android build --apk

# 2. Підпис через apksigner (якщо не налаштовано signingConfigs у build.gradle)
\$ANDROID_HOME/build-tools/34.0.0/apksigner sign \
  --ks ~/my-release-key.jks \
  --out app-release-signed.apk \
  src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk
```

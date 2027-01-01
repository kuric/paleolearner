// Шар роботи з SQLite.
//
// У Tauri використовується @tauri-apps/plugin-sql (той самий API: select/execute).
// Поза Tauri (веб-режим / браузерна перевірка) дані беруться з контенту,
// який підставляє globalThis.__PALEOQUEST_DB__ (див. src/boot/webContent.ts).

import type { LessonRow, TextSummaryRow } from 'src/types/models';

export interface DbLike {
  select<T = any>(query: string, bindings?: unknown[]): Promise<T>;
  execute(query: string, bindings?: unknown[]): Promise<unknown>;
}

interface WebContent {
  lessons: LessonRow[];
  /** content уроку: JSON-рядок або `gzip:<base64>` (див. tools/export_web_content.mjs). */
  lessonContent: Record<string, string>;
  datasets: Record<string, string>;
  texts: TextSummaryRow[];
  textContent: Record<string, string>;
  audioPaths?: Record<string, string>;
}

function isTauri(): boolean {
  return typeof window !== 'undefined' && !!(window as any).__TAURI_INTERNALS__;
}

const LS_USER_DB = 'paleoquest_user_progress_v1';

/** Мінімальна реалізація SQLite-подібного сховища поверх localStorage (тільки для веб-режиму). */
function createWebUserDb(): DbLike {
  type Tables = Record<string, any[]>;
  const load = (): Tables => {
    try {
      return JSON.parse(localStorage.getItem(LS_USER_DB) || '{}');
    } catch {
      return {};
    }
  };
  const save = (t: Tables) => localStorage.setItem(LS_USER_DB, JSON.stringify(t));

  return {
    async select<T = any>(query: string, bindings: unknown[] = []): Promise<T> {
      const t = load();
      if (/FROM\s+user_lessons/i.test(query)) {
        const rows = (t.user_lessons || []).filter((r) => r.lang_code === bindings[0]);
        return rows as T;
      }
      if (/FROM\s+user_terms/i.test(query)) {
        const rows = (t.user_terms || []).filter((r) => r.lang_code === bindings[0]);
        return rows as T;
      }
      if (/FROM\s+daily_activity/i.test(query)) {
        const rows = (t.daily_activity || []).filter((r) => r.lang_code === bindings[0]);
        return rows as T;
      }
      if (/FROM\s+installed_packs/i.test(query)) {
        return (t.installed_packs || []) as T;
      }
      if (/FROM\s+app_state/i.test(query)) {
        if (/WHERE\s+key\s*=\s*\?/i.test(query)) {
          return (t.app_state || []).filter((r) => r.key === bindings[0]) as T;
        }
        return (t.app_state || []) as T;
      }
      if (/FROM\s+user_profile/i.test(query)) {
        const rows = (t.user_profile || []).filter((r) => r.lang_code === bindings[0]);
        if (/WHERE\s+lang_code\s*=\s*\?/i.test(query)) return rows as T;
        return (t.user_profile || []) as T;
      }
      if (/FROM\s+user_exercises/i.test(query)) {
        let rows = (t.user_exercises || []).filter((r) => r.lang_code === bindings[0]);
        if (/AND\s+lesson_id\s*=\s*\?/i.test(query)) {
          rows = rows.filter((r) => r.lesson_id === bindings[1]);
        }
        return rows as T;
      }
      if (/FROM\s+user_achievements/i.test(query)) {
        const rows = (t.user_achievements || []).filter((r) => r.lang_code === bindings[0]);
        return rows as T;
      }
      if (/PRAGMA\s+user_version/i.test(query)) {
        return [{ user_version: 2 }] as unknown as T;
      }
      if (/PRAGMA\s+table_info/i.test(query)) {
        return [] as unknown as T;
      }
      return [] as unknown as T;
    },
    async execute(query: string, bindings: unknown[] = []): Promise<unknown> {
      // послідовна обробка, щоб уникнути гонок при паралельних викликах
      const t = load();
      const upsert = (table: string, row: any, key: (r: any) => string) => {
        t[table] = t[table] || [];
        const idx = t[table].findIndex((r) => key(r) === key(row));
        if (idx >= 0) t[table][idx] = { ...t[table][idx], ...row };
        else t[table].push(row);
      };
      const q = query.replace(/\s+/g, ' ').trim();

      if (/^INSERT INTO user_lessons/i.test(q)) {
        const [lang_code, lesson_id, stars] = bindings as [string, string, number];
        const prev = (t.user_lessons || []).find(
          (r) => r.lang_code === lang_code && r.lesson_id === lesson_id,
        );
        upsert(
          'user_lessons',
          {
            lang_code,
            lesson_id,
            stars: prev ? Math.max(prev.stars || 0, stars) : stars,
            completed_at: new Date().toISOString(),
          },
          (r) => `${r.lang_code}|${r.lesson_id}`,
        );
      } else if (/^INSERT INTO user_terms/i.test(q)) {
        const [lang_code, term_id, mastery_level, next_review_at] = bindings as [
          string,
          string,
          number,
          string,
        ];
        const prev = (t.user_terms || []).find(
          (r) => r.lang_code === lang_code && r.term_id === term_id,
        );
        if (/is_bookmarked\s*=\s*\?/i.test(q) && prev) {
          upsert(
            'user_terms',
            { lang_code, term_id, is_bookmarked: mastery_level ? 1 : 0 },
            (r) => `${r.lang_code}|${r.term_id}`,
          );
        } else {
          upsert(
            'user_terms',
            {
              lang_code,
              term_id,
              mastery_level: prev ? Math.min(5, (prev.mastery_level || 0) + 1) : mastery_level || 1,
              next_review_at: next_review_at || prev?.next_review_at || null,
            },
            (r) => `${r.lang_code}|${r.term_id}`,
          );
        }
      } else if (/^INSERT INTO daily_activity/i.test(q)) {
        const [activity_date, lang_code, xp_earned, time_spent_sec] = bindings as [
          string,
          string,
          number,
          number,
        ];
        upsert(
          'daily_activity',
          {
            activity_date,
            lang_code,
            xp_earned: Number(xp_earned) || 0,
            time_spent_sec: Number(time_spent_sec) || 0,
            daily_lesson_done: 1,
          },
          (r) => `${r.activity_date}|${r.lang_code}`,
        );
      } else if (/^INSERT INTO user_profile/i.test(q)) {
        const [lang_code, name, avatar, daily_goal_lessons, created_at, updated_at] = bindings as [
          string,
          string,
          string,
          number,
          string,
          string,
        ];
        upsert(
          'user_profile',
          { lang_code, name, avatar, daily_goal_lessons, created_at, updated_at },
          (r) => r.lang_code,
        );
      } else if (/^UPDATE\s+user_profile/i.test(q)) {
        const [name, avatar, daily_goal_lessons, updated_at, lang_code] = bindings as [
          string,
          string,
          number,
          string,
          string,
        ];
        upsert(
          'user_profile',
          { lang_code, name, avatar, daily_goal_lessons, updated_at },
          (r) => r.lang_code,
        );
      } else if (/^INSERT INTO user_exercises/i.test(q)) {
        const [
          lang_code,
          lesson_id,
          exercise_id,
          exercise_type,
          term_key,
          correct,
          attempts,
          elapsed_sec,
        ] = bindings as [string, string, string, string, string | null, number, number, number];
        const prev = (t.user_exercises || []).find(
          (r) =>
            r.lang_code === lang_code && r.lesson_id === lesson_id && r.exercise_id === exercise_id,
        );
        upsert(
          'user_exercises',
          {
            lang_code,
            lesson_id,
            exercise_id,
            exercise_type,
            term_key,
            correct: prev ? Math.max(prev.correct || 0, correct) : correct,
            attempts: (prev?.attempts || 0) + (attempts || 1),
            elapsed_sec: (prev?.elapsed_sec || 0) + (elapsed_sec || 0),
            answered_at: new Date().toISOString(),
          },
          (r) => `${r.lang_code}|${r.lesson_id}|${r.exercise_id}`,
        );
      } else if (/^INSERT INTO user_achievements/i.test(q)) {
        const [lang_code, achievement_id, unlocked_at, progress_value] = bindings as [
          string,
          string,
          string,
          number,
        ];
        upsert(
          'user_achievements',
          {
            lang_code,
            achievement_id,
            unlocked_at: unlocked_at || new Date().toISOString(),
            progress_value: Number(progress_value) || 0,
          },
          (r) => `${r.lang_code}|${r.achievement_id}`,
        );
      } else if (/^UPDATE\s+user_achievements/i.test(q)) {
        const [progress_value, lang_code, achievement_id] = bindings as [number, string, string];
        upsert(
          'user_achievements',
          { lang_code, achievement_id, progress_value },
          (r) => `${r.lang_code}|${r.achievement_id}`,
        );
      } else if (/^INSERT INTO installed_packs/i.test(q)) {
        const [lang_code, name_uk, name_en, db_filename] = bindings as [
          string,
          string,
          string,
          string,
        ];
        upsert(
          'installed_packs',
          {
            lang_code,
            name_uk,
            name_en,
            db_filename,
            installed_at: new Date().toISOString(),
          },
          (r) => r.lang_code,
        );
      } else if (/^INSERT INTO app_state/i.test(q)) {
        const [key, value] = bindings as [string, string];
        upsert('app_state', { key, value }, (r) => r.key);
      }
      save(t);
      return { rowsAffected: 1 };
    },
  };
}

function createWebLanguageDb(langCode: string): DbLike {
  const content: WebContent | undefined = (globalThis as any).__PALEOQUEST_DB__;
  return {
    async select<T = any>(query: string, bindings: unknown[] = []): Promise<T> {
      if (!content) return [] as unknown as T;
      const q = query.replace(/\s+/g, ' ').trim();
      if (/FROM\s+lessons/i.test(q)) {
        // Емулюємо колонки рядка таблиці lessons (id, lesson_number, ..., content)
        let rows = content.lessons.map((r) => ({
          ...r,
          content: content.lessonContent[r.id] || '',
        }));
        if (/WHERE\s+id\s*=\s*\?/i.test(q)) rows = rows.filter((r) => r.id === bindings[0]);
        rows.sort((a, b) => a.lesson_number - b.lesson_number);
        return rows as unknown as T;
      }
      if (/FROM\s+datasets/i.test(q)) {
        let ids = Object.keys(content.datasets).map((id) => ({
          id,
          content: content.datasets[id],
        }));
        if (/WHERE\s+id\s*=\s*\?/i.test(q)) ids = ids.filter((r) => r.id === bindings[0]);
        return ids as unknown as T;
      }
      if (/FROM\s+texts/i.test(q)) {
        let rows = content.texts.map((r) => ({
          ...r,
          content: content.textContent[r.id] || '',
        }));
        if (/WHERE\s+id\s*=\s*\?/i.test(q)) rows = rows.filter((r) => r.id === bindings[0]);
        return rows as unknown as T;
      }
      if (/FROM\s+language_meta/i.test(q)) {
        return [{ code: langCode, name_uk: langCode, name_en: langCode }] as unknown as T;
      }
      if (/FROM\s+audio_clips/i.test(q)) {
        // Після оптимізації БД в audio_clips лише file_path; у веб-режимі
        // повертається запис із `file_path` (застосунок сам резолвить URL).
        const paths = content.audioPaths || {};
        if (/WHERE\s+phrase_key\s*=\s*\?/i.test(q)) {
          const key = String(bindings[0] ?? '')
            .trim()
            .replace(/\s+/g, ' ')
            .toLowerCase();
          const filePath = paths[key];
          return (filePath ? [{ file_path: filePath }] : []) as unknown as T;
        }
        return Object.entries(paths).map(([phrase_key, file_path]) => ({
          phrase_key,
          file_path,
        })) as unknown as T;
      }
      return [] as unknown as T;
    },
    async execute(): Promise<unknown> {
      return { rowsAffected: 0 };
    },
  };
}

let userDb: DbLike | null = null;
let tauriDbPromise: Promise<any> | null = null;
const activeLangDbs: Map<string, DbLike> = new Map();

async function tauriDatabase(): Promise<any> {
  if (!tauriDbPromise) {
    tauriDbPromise = import('@tauri-apps/plugin-sql').then((m) => m.default);
  }
  return tauriDbPromise;
}

async function tauriAppDataDir(): Promise<string> {
  const m = await import('@tauri-apps/api/path');
  return m.appDataDir();
}

async function resolveResource(rel: string): Promise<string> {
  const m = await import('@tauri-apps/api/path');
  return m.resolveResource(rel);
}

/** Рекурсивно копіює каталог у Tauri (fs API без рекурсивного copy). */
async function copyDirRecursive(srcDir: string, destDir: string): Promise<void> {
  const { join } = await import('@tauri-apps/api/path');
  const fs = await tauriFs();
  await fs.mkdir(destDir, { recursive: true });
  const entries = await fs.readDir(srcDir);
  for (const e of entries) {
    const src = await join(srcDir, e.name);
    const dest = await join(destDir, e.name);
    if (e.isDirectory) {
      await copyDirRecursive(src, dest);
    } else if (e.isFile) {
      const data = await fs.readFile(src);
      await fs.writeFile(dest, data);
    }
  }
}

async function tauriFs() {
  return import('@tauri-apps/plugin-fs');
}

export async function initUserDatabase(): Promise<DbLike> {
  if (userDb) return userDb;
  if (!isTauri()) {
    userDb = createWebUserDb();
    return userDb;
  }
  const Database = await tauriDatabase();
  const { join } = await import('@tauri-apps/api/path');
  const fs = await tauriFs();
  const dataDir = await tauriAppDataDir();
  const packsDir = await join(dataDir, 'packs');
  if (!(await fs.exists(packsDir))) await fs.mkdir(packsDir, { recursive: true });

  const dbPath = await join(dataDir, 'user_progress.sqlite');
  const db = await Database.load(`sqlite:${dbPath}`);

  const statements = [
    `CREATE TABLE IF NOT EXISTS user_lessons (
      lang_code TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      stars INTEGER DEFAULT 0,
      completed_at TEXT,
      PRIMARY KEY (lang_code, lesson_id)
    )`,
    `CREATE TABLE IF NOT EXISTS user_terms (
      lang_code TEXT NOT NULL,
      term_key TEXT NOT NULL,
      is_bookmarked INTEGER DEFAULT 0,
      mastery_level INTEGER DEFAULT 0,
      next_review_at TEXT,
      PRIMARY KEY (lang_code, term_key)
    )`,
    // PK (activity_date, lang_code): в одній даті може бути кілька мов.
    `CREATE TABLE IF NOT EXISTS daily_activity (
      activity_date TEXT NOT NULL,
      lang_code TEXT NOT NULL,
      xp_earned INTEGER DEFAULT 0,
      time_spent_sec INTEGER DEFAULT 0,
      daily_lesson_done INTEGER DEFAULT 0,
      PRIMARY KEY (activity_date, lang_code)
    )`,
    `CREATE TABLE IF NOT EXISTS installed_packs (
      lang_code TEXT PRIMARY KEY,
      name_uk TEXT NOT NULL,
      name_en TEXT NOT NULL,
      db_filename TEXT NOT NULL,
      installed_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT
    )`,
    // Профіль користувача (на одну мову курсу).
    `CREATE TABLE IF NOT EXISTS user_profile (
      lang_code TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT 'Learner',
      avatar TEXT DEFAULT '',
      daily_goal_lessons INTEGER DEFAULT 1,
      created_at TEXT,
      updated_at TEXT
    )`,
    // Історія практичних завдань: яка вправа, коли, скільки спроб, чи правильно.
    `CREATE TABLE IF NOT EXISTS user_exercises (
      lang_code TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      exercise_type TEXT NOT NULL,
      term_key TEXT,
      correct INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 1,
      elapsed_sec INTEGER DEFAULT 0,
      answered_at TEXT,
      PRIMARY KEY (lang_code, lesson_id, exercise_id)
    )`,
    // Досягнення (видані користувачу).
    `CREATE TABLE IF NOT EXISTS user_achievements (
      lang_code TEXT NOT NULL,
      achievement_id TEXT NOT NULL,
      unlocked_at TEXT,
      progress_value INTEGER DEFAULT 0,
      PRIMARY KEY (lang_code, achievement_id)
    )`,
  ];
  for (const sql of statements) {
    await db.execute(sql);
  }
  await migrateUserDatabase(db as DbLike);
  const wrapped = db as DbLike;
  userDb = wrapped;
  return wrapped;
}

/**
 * Міграції за PRAGMA user_version.
 * v1 — базова схема; v2 — user_profile/user_exercises/user_achievements + PK daily_activity.
 */
async function migrateUserDatabase(db: DbLike): Promise<void> {
  let version = 0;
  try {
    const rows = await db.select<any[]>('PRAGMA user_version');
    version = Number(rows[0]?.user_version) || 0;
  } catch {
    // PRAGMA недоступний — вважаємо свіжу базу
  }
  if (version < 1) {
    // Схема створюється CREATE TABLE IF NOT EXISTS; тут лише фіксуємо версію.
    await db.execute('PRAGMA user_version = 1');
  }
  if (version < 2) {
    // daily_activity: якщо стара таблиця з PK лише activity_date — перебудуємо.
    try {
      const cols = await db.select<any[]>('PRAGMA table_info(daily_activity)');
      const pkCols = cols.filter((c) => Number(c.pk) > 0).map((c) => c.name);
      if (pkCols.length === 1 && pkCols[0] === 'activity_date') {
        await db.execute(`
          CREATE TABLE IF NOT EXISTS daily_activity_new (
            activity_date TEXT NOT NULL,
            lang_code TEXT NOT NULL,
            xp_earned INTEGER DEFAULT 0,
            time_spent_sec INTEGER DEFAULT 0,
            daily_lesson_done INTEGER DEFAULT 0,
            PRIMARY KEY (activity_date, lang_code)
          )`);
        await db.execute(`
          INSERT OR IGNORE INTO daily_activity_new (activity_date, lang_code, xp_earned, time_spent_sec, daily_lesson_done)
          SELECT activity_date, lang_code, xp_earned, time_spent_sec, daily_lesson_done FROM daily_activity`);
        await db.execute('DROP TABLE daily_activity');
        await db.execute('ALTER TABLE daily_activity_new RENAME TO daily_activity');
      }
    } catch (e) {
      console.warn('migrate daily_activity:', e);
    }
    await db.execute('PRAGMA user_version = 2');
  }
}

export async function getActiveLangCode(): Promise<string> {
  try {
    const db = await initUserDatabase();
    const rows = await db.select<any[]>('SELECT value FROM app_state WHERE key = ?', [
      'active_lang',
    ]);
    if (rows.length && rows[0].value) return rows[0].value;
  } catch (e) {
    console.warn('getActiveLangCode:', e);
  }
  return 'ainu';
}

export async function setActiveLangCode(langCode: string): Promise<void> {
  const db = await initUserDatabase();
  await db.execute(
    `INSERT INTO app_state (key, value) VALUES ('active_lang', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [langCode],
  );
}

/** Перевіряє, чи увімкнено у Tauri режим (або браузерне превью). */
export function isTauriRuntime(): boolean {
  return isTauri();
}

export async function getLanguageDb(langCode: string): Promise<DbLike> {
  if (activeLangDbs.has(langCode)) return activeLangDbs.get(langCode)!;
  if (!isTauri()) {
    const db = createWebLanguageDb(langCode);
    activeLangDbs.set(langCode, db);
    return db;
  }
  const Database = await tauriDatabase();
  const { join } = await import('@tauri-apps/api/path');
  const fs = await tauriFs();
  const dataDir = await tauriAppDataDir();
  const packDir = await join(dataDir, 'packs', langCode);
  const dbPath = await join(packDir, `${langCode}.sqlite`);

  if (!(await fs.exists(packDir))) {
    await fs.mkdir(packDir, { recursive: true });
  }

  let needsCopy = !(await fs.exists(dbPath));
  if (!needsCopy && langCode === 'ainu') {
    try {
      const info = await fs.stat(dbPath);
      if (info.size === 0) needsCopy = true;
    } catch {
      needsCopy = true;
    }
  }

  if (needsCopy && langCode === 'ainu') {
    try {
      const res = await fetch('./ainu.sqlite');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      await fs.writeFile(dbPath, new Uint8Array(buf));
    } catch (e) {
      console.warn('Не вдалося скопіювати вбудовану базу ainu.sqlite:', e);
    }
  }

  // Важкий контент поруч із БД (OptimizeDB.md): audio/*.mp3 і content/lessons|<id>.json,
  // content/texts/<id>.json — окремі файли, читаються на вимогу.
  // При першому запуску копіюємо їх із ресурсів застосунку ($RESOURCE/audio,
  // $RESOURCE/content; у dev — src-tauri/resources/... відносно cwd).
  for (const sub of ['audio', 'content'] as const) {
    try {
      const destDir = await join(packDir, sub);
      if (await fs.exists(destDir)) continue;
      const resDir = await resolveResource(sub).catch(() => null);
      const candidates = [resDir, `resources/${sub}`].filter(Boolean) as string[];
      for (const srcDir of candidates) {
        if (!(await fs.exists(srcDir))) continue;
        await copyDirRecursive(srcDir, destDir);
        break;
      }
    } catch (e) {
      console.warn(`Не вдалося скопіювати ${sub}-файли:`, e);
    }
  }

  const db = await Database.load(`sqlite:${dbPath}`);
  activeLangDbs.set(langCode, db);
  return db;
}

/** Скидає кеш підключення мови (після переімпорту пакета). */
export async function closeLanguageDb(langCode: string): Promise<void> {
  const db = activeLangDbs.get(langCode);
  if (db && isTauri()) {
    try {
      await (db as any).close();
    } catch {
      /* ignore */
    }
  }
  activeLangDbs.delete(langCode);
}

// Сервіс прогресу користувача: профіль, історія вправ, досягнення, XP.

import { initUserDatabase, type DbLike } from 'src/boot/database';

export interface UserProfile {
  lang_code: string;
  name: string;
  avatar: string;
  daily_goal_lessons: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface ExerciseAttempt {
  lang_code: string;
  lesson_id: string;
  exercise_id: string;
  exercise_type: string;
  term_key: string | null;
  correct: number;
  attempts: number;
  elapsed_sec: number;
  answered_at: string;
}

export interface Achievement {
  id: string;
  title_uk: string;
  title_en: string;
  icon: string;
  target: number;
  metric: string;
}

/** Каталог досягнень (ключі збігаються з id у user_achievements). */
export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_lesson',
    title_uk: 'Перший крок',
    title_en: 'First step',
    icon: 'rocket_launch',
    target: 1,
    metric: 'lessons',
  },
  {
    id: 'streak_7',
    title_uk: 'Стрік 7 днів',
    title_en: '7-day streak',
    icon: 'local_fire_department',
    target: 7,
    metric: 'streak',
  },
  {
    id: 'words_50',
    title_uk: '50 слів',
    title_en: '50 words',
    icon: 'auto_stories',
    target: 50,
    metric: 'words',
  },
  {
    id: 'lessons_10',
    title_uk: 'Майстер уроків',
    title_en: 'Lesson master',
    icon: 'emoji_events',
    target: 10,
    metric: 'lessons',
  },
  {
    id: 'xp_100',
    title_uk: '100 XP',
    title_en: '100 XP',
    icon: 'military_tech',
    target: 100,
    metric: 'xp',
  },
  {
    id: 'perfect_lesson',
    title_uk: 'Ідеальний урок',
    title_en: 'Perfect lesson',
    icon: 'grade',
    target: 1,
    metric: 'perfect',
  },
  {
    id: 'course_summit',
    title_uk: 'Вершина',
    title_en: 'Summit',
    icon: 'terrain',
    target: 1,
    metric: 'course',
  },
];

const PROFILE_DEFAULTS = { name: 'Learner', avatar: '', daily_goal_lessons: 1 };

/** Читання профілю (створює дефолтний, якщо немає). */
export async function getUserProfile(langCode: string): Promise<UserProfile> {
  const db: DbLike = await initUserDatabase();
  const rows = await db.select<any[]>(
    'SELECT lang_code, name, avatar, daily_goal_lessons, created_at, updated_at FROM user_profile WHERE lang_code = ?',
    [langCode],
  );
  if (rows.length) {
    const r = rows[0];
    return {
      lang_code: r.lang_code,
      name: r.name || PROFILE_DEFAULTS.name,
      avatar: r.avatar || '',
      daily_goal_lessons: Number(r.daily_goal_lessons) || PROFILE_DEFAULTS.daily_goal_lessons,
      created_at: r.created_at || null,
      updated_at: r.updated_at || null,
    };
  }
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO user_profile (lang_code, name, avatar, daily_goal_lessons, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(lang_code) DO NOTHING`,
    [
      langCode,
      PROFILE_DEFAULTS.name,
      PROFILE_DEFAULTS.avatar,
      PROFILE_DEFAULTS.daily_goal_lessons,
      now,
      now,
    ],
  );
  return {
    lang_code: langCode,
    ...PROFILE_DEFAULTS,
    created_at: now,
    updated_at: now,
  };
}

export async function saveUserProfile(
  langCode: string,
  patch: Partial<Pick<UserProfile, 'name' | 'avatar' | 'daily_goal_lessons'>>,
): Promise<UserProfile> {
  const db = await initUserDatabase();
  const cur = await getUserProfile(langCode);
  const next = {
    name: patch.name !== undefined ? patch.name : cur.name,
    avatar: patch.avatar !== undefined ? patch.avatar : cur.avatar,
    daily_goal_lessons:
      patch.daily_goal_lessons !== undefined ? patch.daily_goal_lessons : cur.daily_goal_lessons,
  };
  await db.execute(
    `UPDATE user_profile SET name = ?, avatar = ?, daily_goal_lessons = ?, updated_at = ? WHERE lang_code = ?`,
    [next.name, next.avatar, next.daily_goal_lessons, new Date().toISOString(), langCode],
  );
  return { ...cur, ...next };
}

/** Записуємо результат вправи (upsert: правильність, кількість спроб, час). */
export async function recordExerciseAttempt(
  langCode: string,
  lessonId: string,
  attempt: Omit<ExerciseAttempt, 'lang_code' | 'lesson_id' | 'answered_at'>,
): Promise<void> {
  const db = await initUserDatabase();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO user_exercises (lang_code, lesson_id, exercise_id, exercise_type, term_key, correct, attempts, elapsed_sec, answered_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(lang_code, lesson_id, exercise_id) DO UPDATE SET
       correct = MAX(correct, excluded.correct),
       attempts = attempts + excluded.attempts,
       elapsed_sec = elapsed_sec + excluded.elapsed_sec,
       answered_at = excluded.answered_at`,
    [
      langCode,
      lessonId,
      attempt.exercise_id,
      attempt.exercise_type,
      attempt.term_key,
      attempt.correct,
      attempt.attempts,
      attempt.elapsed_sec,
      now,
    ],
  );
}

export async function getLessonExerciseProgress(
  langCode: string,
  lessonId: string,
): Promise<{ total: number; correct: number; attempts: number }> {
  const db = await initUserDatabase();
  const rows = await db.select<any[]>(
    'SELECT correct, attempts FROM user_exercises WHERE lang_code = ? AND lesson_id = ?',
    [langCode, lessonId],
  );
  return {
    total: rows.length,
    correct: rows.filter((r) => Number(r.correct) > 0).length,
    attempts: rows.reduce((s, r) => s + (Number(r.attempts) || 0), 0),
  };
}

/** Досягнення, яких досягнуто (для рядків у user_achievements). */
export async function getUnlockedAchievements(
  langCode: string,
): Promise<Record<string, { unlocked_at: string; progress_value: number }>> {
  const db = await initUserDatabase();
  const rows = await db.select<any[]>(
    'SELECT achievement_id, unlocked_at, progress_value FROM user_achievements WHERE lang_code = ?',
    [langCode],
  );
  const out: Record<string, { unlocked_at: string; progress_value: number }> = {};
  for (const r of rows) {
    out[r.achievement_id] = {
      unlocked_at: r.unlocked_at,
      progress_value: Number(r.progress_value) || 0,
    };
  }
  return out;
}

/** Оцінює досягнення за поточними метриками; повертає id нових. */
export async function evaluateAchievements(
  langCode: string,
  metrics: {
    lessons: number;
    streak: number;
    words: number;
    xp: number;
    perfect: number;
    course?: number;
  },
): Promise<string[]> {
  const db = await initUserDatabase();
  const already = await getUnlockedAchievements(langCode);
  const newly: string[] = [];
  const now = new Date().toISOString();
  for (const a of ACHIEVEMENTS) {
    const value = (metrics as any)[a.metric] ?? 0;
    const prevValue = already[a.id]?.progress_value ?? 0;
    const unlocked = !!already[a.id];
    if (!unlocked && value >= a.target) {
      newly.push(a.id);
      await db.execute(
        `INSERT INTO user_achievements (lang_code, achievement_id, unlocked_at, progress_value)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(lang_code, achievement_id) DO UPDATE SET
           unlocked_at = excluded.unlocked_at,
           progress_value = MAX(progress_value, excluded.progress_value)`,
        [langCode, a.id, now, value],
      );
    } else if (unlocked && value > prevValue) {
      await db.execute(
        `UPDATE user_achievements SET progress_value = ? WHERE lang_code = ? AND achievement_id = ?`,
        [value, langCode, a.id],
      );
    }
  }
  return newly;
}

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { initUserDatabase } from 'src/boot/database';
import { getStats, listLessonRows } from 'src/services/CourseDatabaseService';
import { evaluateAchievements } from 'src/services/progressService';
import type { CorpusStats, LessonRow } from 'src/types/models';
import { useUserStore } from 'src/stores/useUserStore';

export interface CourseLevelGroup {
  level: string;
  lessons: LessonRow[];
}

export const LEVEL_ORDER = ['Foundations', 'Beginner', 'Elementary', 'Intermediate'];

export const useCourseStore = defineStore('course', () => {
  const lessons = ref<LessonRow[]>([]);
  const stats = ref<CorpusStats | null>(null);
  const completedStars = ref<Record<string, number>>({});
  const loading = ref(false);
  const loadedLang = ref<string | null>(null);

  // Рівні в порядку проходження: Foundations (уроки 1..9) → … → Intermediate (36 вгорі).
  // Всередині рівня уроки сортуються за номером.
  const levels = computed<CourseLevelGroup[]>(() => {
    const map = new Map<string, LessonRow[]>();
    for (const l of lessons.value) {
      const key = l.level || 'Other';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(l);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.lesson_number - b.lesson_number);
    }
    const keys = [...map.keys()].sort((a, b) => {
      const ia = LEVEL_ORDER.indexOf(a);
      const ib = LEVEL_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return keys.map((level) => ({ level, lessons: map.get(level)! }));
  });

  const totalLessonsCount = computed(() => lessons.value.length);
  const completedLessonIds = computed(() => new Set(Object.keys(completedStars.value)));
  const completionPercentage = computed(() => {
    if (!totalLessonsCount.value) return 0;
    return Math.round((completedLessonIds.value.size / totalLessonsCount.value) * 100);
  });
  const totalStars = computed(() =>
    Object.values(completedStars.value).reduce((s, n) => s + (Number(n) || 0), 0),
  );
  const totalVocab = computed(() =>
    lessons.value.reduce((s, l) => s + ((l as any)._vocabCount || 0), 0),
  );

  async function loadCourseMap(langCode: string) {
    loading.value = true;
    try {
      const [rows, st] = await Promise.all([listLessonRows(langCode), getStats(langCode)]);
      lessons.value = rows;
      stats.value = st;

      const userDb = await initUserDatabase();
      const done = await userDb.select<any[]>(
        'SELECT lesson_id, stars FROM user_lessons WHERE lang_code = ?',
        [langCode],
      );
      const stars: Record<string, number> = {};
      for (const d of done) stars[String(d.lesson_id)] = Number(d.stars) || 0;
      completedStars.value = stars;
      loadedLang.value = langCode;
    } finally {
      loading.value = false;
    }
  }

  function isCompleted(lessonId: string): boolean {
    return lessonId in completedStars.value;
  }

  /**
   * ТЕСТОВИЙ ШОРТКАТ: позначити всі уроки поточного курсу як пройдені (3 зірки).
   * Записує їх у user_lessons одразу (без проходження уроків) та оновлює стан карти.
   */
  async function completeAllLessons(langCode: string, stars = 3): Promise<number> {
    const userStore = useUserStore();
    const userDb = await initUserDatabase();
    const list = lessons.value.length ? lessons.value : await listLessonRows(langCode);
    if (!lessons.value.length) lessons.value = list;
    for (const l of list) {
      await userDb.execute(
        `INSERT INTO user_lessons (lang_code, lesson_id, stars, completed_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(lang_code, lesson_id) DO UPDATE SET
         stars = MAX(stars, excluded.stars), completed_at = excluded.completed_at`,
        [langCode, l.id, stars],
      );
    }
    await loadCourseMap(langCode);
    // Перерахувати досягнення, як це робить finishLesson() після кожного уроку
    try {
      await userStore.loadUserStats(langCode);
      await evaluateAchievements(langCode, {
        lessons: list.length,
        streak: userStore.streakDays,
        words: userStore.totalLearnedWords,
        xp: userStore.totalXp,
        perfect: stars === 3 ? 1 : 0,
        course: list.length > 0 ? 1 : 0,
      });
    } catch (e) {
      console.warn('completeAllLessons: не вдалося перерахувати досягнення:', e);
    }
    return list.length;
  }

  /** Доступ до уроку: перший урок і наступний після завершеного. */
  function isUnlocked(index: number): boolean {
    if (index <= 0) return true;
    const prev = lessons.value[index - 1];
    return !!prev && isCompleted(prev.id);
  }

  function nextLesson(): LessonRow | null {
    return lessons.value.find((l) => !isCompleted(l.id)) || null;
  }

  function levelProgress(level: CourseLevelGroup): {
    done: number;
    total: number;
    percent: number;
  } {
    const done = level.lessons.filter((l) => isCompleted(l.id)).length;
    return {
      done,
      total: level.lessons.length,
      percent: level.lessons.length ? Math.round((done / level.lessons.length) * 100) : 0,
    };
  }

  return {
    lessons,
    stats,
    completedStars,
    loading,
    loadedLang,
    levels,
    totalLessonsCount,
    completedLessonIds,
    completionPercentage,
    totalStars,
    totalVocab,
    loadCourseMap,
    completeAllLessons,
    isCompleted,
    isUnlocked,
    nextLesson,
    levelProgress,
  };
});

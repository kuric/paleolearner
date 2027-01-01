import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { initUserDatabase } from 'src/boot/database';
import { getLessonContent, getLexicon, listLessonRows } from 'src/services/CourseDatabaseService';
import {
  generateExercises,
  relocalizeExercises,
  vocabMeaning,
  type GeneratedExercise,
} from 'src/services/ExerciseGenerator';
import { seedLessonExercises, saveExerciseResult } from 'src/services/practiceService';
import { evaluateAchievements } from 'src/services/progressService';
import type { LessonContent, LexiconLemma } from 'src/types/models';
import { useAppStore } from 'src/stores/useAppStore';
import { useUserStore } from 'src/stores/useUserStore';

export type LessonPhase = 'theory' | 'practice' | 'summary';

export const useLessonStore = defineStore('lesson', () => {
  const app = useAppStore();
  const userStore = useUserStore();
  /** Час початку показу поточної вправи (для elapsed_sec). */
  const exerciseShownAt = ref(0);

  const activeLang = ref<string>('ainu');
  const lessonId = ref<string | null>(null);
  const lesson = ref<LessonContent | null>(null);
  const queue = ref<GeneratedExercise[]>([]);
  const currentIndex = ref(0);
  const mistakesCount = ref(0);
  const learnedTermKeys = ref<Set<string>>(new Set());
  const startTime = ref(0);
  const phase = ref<LessonPhase>('theory');
  const loading = ref(false);
  const error = ref<string | null>(null);
  const lexIndex = ref<Map<string, LexiconLemma>>(new Map());

  const settings = ref({
    sfxEnabled: true,
    autoPlayVoice: true,
    autoCheckAnswers: false,
    autoAdvance: false,
  });

  const currentExercise = computed<GeneratedExercise | null>(
    () => queue.value[currentIndex.value] || null,
  );
  const totalSteps = computed(() => queue.value.length);
  const progressPercent = computed(() =>
    queue.value.length ? Math.min(1, currentIndex.value / queue.value.length) : 0,
  );
  const starsEarned = computed(() => {
    if (mistakesCount.value === 0) return 3;
    if (mistakesCount.value <= 2) return 2;
    return 1;
  });
  const xpEarned = computed(() => 10 + starsEarned.value * 5);
  const isFinished = computed(() => phase.value === 'summary');

  /** Вивчені слова з перекладом мовою інтерфейсу (для підсумку уроку). */
  const learnedWords = computed(() => {
    const vocab = lesson.value?.vocabulary || [];
    return vocab
      .filter((v) => learnedTermKeys.value.has(v.ainu.trim().toLowerCase()))
      .map((v) => ({
        ainu: v.ainu,
        kana: v.kana,
        translation: vocabMeaning(v, app.locale),
      }));
  });

  async function startLesson(langCode: string, id: string) {
    loading.value = true;
    error.value = null;
    activeLang.value = langCode;
    lessonId.value = id;
    currentIndex.value = 0;
    mistakesCount.value = 0;
    learnedTermKeys.value.clear();
    phase.value = 'theory';
    startTime.value = Date.now();

    try {
      const content = await getLessonContent(langCode, id);
      if (!content) {
        error.value = 'not-found';
        lesson.value = null;
        queue.value = [];
        return;
      }
      lesson.value = content;

      // Лексикон для прикладу взяття речень і термінів
      const lexicon = await getLexicon(langCode).catch(() => []);
      lexIndex.value = new Map(lexicon.map((l) => [l.lemma.trim().toLowerCase(), l]));

      // Переклади лем зі словника БД (AINU_LEXICON) для картинок-дистракторів,
      // яких немає у vocabulary уроку.
      const dictTranslations = new Map<string, string>();
      for (const l of lexicon) {
        const key = l.lemma.trim().toLowerCase();
        if (dictTranslations.has(key)) continue;
        const uk = (l.uk || '').trim();
        const en = (l.dictTranslation || l.gloss || '').trim();
        const trans = app.locale === 'uk-UA' ? uk || en || '' : en || uk || '';
        if (trans) dictTranslations.set(key, trans);
      }

      queue.value = generateExercises(langCode, content, app.locale, { dictTranslations });
      // Фіксуємо вправи уроку в БД (стабільні exercise_id для прогресу)
      void seedLessonExercises(langCode, id).catch(() => {});
    } catch (e: any) {
      console.error(e);
      error.value = e?.message || String(e);
    } finally {
      loading.value = false;
    }
  }

  function startPractice() {
    if (!queue.value.length) return;
    phase.value = 'practice';
    exerciseShownAt.value = Date.now();
  }

  function backToTheory() {
    phase.value = 'theory';
  }

  function submitAnswer(isCorrect: boolean, termKeys: string[] = []) {
    const ex = currentExercise.value;
    const elapsedSec = exerciseShownAt.value
      ? Math.max(0, Math.round((Date.now() - exerciseShownAt.value) / 1000))
      : 0;
    exerciseShownAt.value = Date.now();
    if (isCorrect) {
      termKeys.forEach((k) => learnedTermKeys.value.add(k.trim().toLowerCase()));
      // Слово/фраза з вибіркової вправи також зараховується до вивчених
      if (ex?.termKey && ex.type !== 'open') {
        learnedTermKeys.value.add(ex.termKey.trim().toLowerCase());
      }
    } else {
      mistakesCount.value++;
      // Помилкові вправи не повторюємо у тій самій сесії (глибока черга)),
      // щоб не зациклитись на відкритих питаннях; просто фіксуємо помилку.
    }
    // Записуємо результат вправи в БД (user_exercises)
    if (ex && lessonId.value) {
      void saveExerciseResult({
        langCode: activeLang.value,
        lessonId: lessonId.value,
        exerciseId: ex.id,
        exerciseType: ex.type,
        termKey: ex.termKey || null,
        correct: isCorrect,
        elapsedSec,
      }).catch((e) => console.warn('saveExerciseResult:', e));
    }
  }

  async function nextStep() {
    if (currentIndex.value + 1 < queue.value.length) {
      currentIndex.value++;
    } else {
      await finishLesson();
    }
  }

  /**
   * Тестовий шорткат: завершити урок без проходження вправ.
   * Усі вправи в черзі позначаються як «правильні» (learnedTermKeys),
   * лічильник помилок скидається → 3 зірки, як за ідеальне проходження.
   */
  async function finishLessonFast() {
    mistakesCount.value = 0;
    for (const ex of queue.value) {
      if (ex.termKey) learnedTermKeys.value.add(ex.termKey.trim().toLowerCase());
    }
    // усі вправи існують — прогрес пишемо як «пройдено»
    await finishLesson();
  }

  async function finishLesson() {
    phase.value = 'summary';
    const durationSec = Math.round((Date.now() - startTime.value) / 1000);
    const today = new Date().toISOString().slice(0, 10);
    try {
      const userDb = await initUserDatabase();
      await userDb.execute(
        `INSERT INTO user_lessons (lang_code, lesson_id, stars, completed_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(lang_code, lesson_id) DO UPDATE SET
         stars = MAX(stars, excluded.stars), completed_at = excluded.completed_at`,
        [activeLang.value, lessonId.value, starsEarned.value],
      );
      for (const termKey of learnedTermKeys.value) {
        await userDb.execute(
          `INSERT INTO user_terms (lang_code, term_key, mastery_level, next_review_at)
           VALUES (?, ?, 1, datetime('now', '+1 day'))
           ON CONFLICT(lang_code, term_key) DO UPDATE SET
           mastery_level = MIN(5, mastery_level + 1)`,
          [activeLang.value, termKey],
        );
      }
      await userDb.execute(
        `INSERT INTO daily_activity (activity_date, lang_code, xp_earned, time_spent_sec, daily_lesson_done)
         VALUES (?, ?, ?, ?, 1)
         ON CONFLICT(activity_date, lang_code) DO UPDATE SET
         xp_earned = xp_earned + excluded.xp_earned,
         time_spent_sec = time_spent_sec + excluded.time_spent_sec,
         daily_lesson_done = 1`,
        [today, activeLang.value, xpEarned.value, durationSec],
      );
      // Досягнення (перераховуємо після оновлення статистики)
      await userStore.loadUserStats(activeLang.value);
      const completedIds = await getAllCompletedLessons();
      const lessonsDone = Object.keys(courseCompleted(completedIds)).length;
      const perfect = starsEarned.value === 3 ? 1 : 0;
      // «Вершина»: усі уроки курсу пройдено
      const allLessonIds = (await listLessonRows(activeLang.value)).map((l) => l.id);
      const course =
        allLessonIds.length > 0 && allLessonIds.every((id) => completedIds.includes(id)) ? 1 : 0;
      const unlocked = await evaluateAchievements(activeLang.value, {
        lessons: lessonsDone,
        streak: userStore.streakDays,
        words: userStore.totalLearnedWords,
        xp: userStore.totalXp,
        perfect,
        course,
      });
      if (unlocked.length) console.info('Нові досягнення:', unlocked);
    } catch (e) {
      console.warn('Не вдалося зберегти прогрес уроку:', e);
    }
  }

  async function getAllCompletedLessons(): Promise<string[]> {
    const db = await initUserDatabase();
    const rows = await db.select<any[]>('SELECT lesson_id FROM user_lessons WHERE lang_code = ?', [
      activeLang.value,
    ]);
    return rows.map((r) => String(r.lesson_id));
  }

  function courseCompleted(ids: string[]): Record<string, true> {
    const out: Record<string, true> = {};
    for (const id of ids) out[id] = true;
    return out;
  }

  function reset() {
    lesson.value = null;
    queue.value = [];
    lessonId.value = null;
    phase.value = 'theory';
    currentIndex.value = 0;
    mistakesCount.value = 0;
    learnedTermKeys.value.clear();
  }

  watch(
    () => app.locale,
    (nextLocale, prevLocale) => {
      if (!lesson.value || !queue.value.length || !prevLocale || nextLocale === prevLocale) return;
      queue.value = relocalizeExercises(queue.value, lesson.value, nextLocale, prevLocale);
    },
  );

  return {
    activeLang,
    lessonId,
    lesson,
    queue,
    currentIndex,
    mistakesCount,
    learnedTermKeys,
    startTime,
    phase,
    loading,
    error,
    settings,
    currentExercise,
    totalSteps,
    progressPercent,
    starsEarned,
    xpEarned,
    isFinished,
    learnedWords,
    startLesson,
    startPractice,
    backToTheory,
    submitAnswer,
    nextStep,
    finishLesson,
    finishLessonFast,
    reset,
  };
});

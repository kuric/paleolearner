import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { initUserDatabase } from "src/boot/database";
import {
  getLessonContent,
  getLexicon,
} from "src/services/CourseDatabaseService";
import {
  generateExercises,
  vocabMeaning,
  type GeneratedExercise,
} from "src/services/ExerciseGenerator";
import type { LessonContent, LexiconLemma } from "src/types/models";
import { useAppStore } from "src/stores/useAppStore";

export type LessonPhase = "theory" | "practice" | "summary";

export const useLessonStore = defineStore("lesson", () => {
  const app = useAppStore();

  const activeLang = ref<string>("ainu");
  const lessonId = ref<string | null>(null);
  const lesson = ref<LessonContent | null>(null);
  const queue = ref<GeneratedExercise[]>([]);
  const currentIndex = ref(0);
  const mistakesCount = ref(0);
  const learnedTermKeys = ref<Set<string>>(new Set());
  const startTime = ref(0);
  const phase = ref<LessonPhase>("theory");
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
    queue.value.length
      ? Math.min(1, currentIndex.value / queue.value.length)
      : 0,
  );
  const starsEarned = computed(() => {
    if (mistakesCount.value === 0) return 3;
    if (mistakesCount.value <= 2) return 2;
    return 1;
  });
  const xpEarned = computed(() => 10 + starsEarned.value * 5);
  const isFinished = computed(() => phase.value === "summary");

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
    phase.value = "theory";
    startTime.value = Date.now();

    try {
      const content = await getLessonContent(langCode, id);
      if (!content) {
        error.value = "not-found";
        lesson.value = null;
        queue.value = [];
        return;
      }
      lesson.value = content;

      // Лексикон для прикладу взяття речень і термінів
      const lexicon = await getLexicon(langCode).catch(() => []);
      lexIndex.value = new Map(
        lexicon.map((l) => [l.lemma.trim().toLowerCase(), l]),
      );

      queue.value = generateExercises(langCode, content, app.locale);
    } catch (e: any) {
      console.error(e);
      error.value = e?.message || String(e);
    } finally {
      loading.value = false;
    }
  }

  function startPractice() {
    if (!queue.value.length) return;
    phase.value = "practice";
  }

  function backToTheory() {
    phase.value = "theory";
  }

  function submitAnswer(isCorrect: boolean, termKeys: string[] = []) {
    if (isCorrect) {
      termKeys.forEach((k) =>
        learnedTermKeys.value.add(k.trim().toLowerCase()),
      );
      // Слово/фраза з вибіркової вправи також зараховується до вивчених
      const ex = currentExercise.value;
      if (ex?.termKey && ex.type !== "open") {
        learnedTermKeys.value.add(ex.termKey.trim().toLowerCase());
      }
    } else {
      mistakesCount.value++;
      // Помилкові вправи не повторюємо у тій самій сесії (глибока черга)),
      // щоб не зациклитись на відкритих питаннях; просто фіксуємо помилку.
    }
  }

  async function nextStep() {
    if (currentIndex.value + 1 < queue.value.length) {
      currentIndex.value++;
    } else {
      await finishLesson();
    }
  }

  async function finishLesson() {
    phase.value = "summary";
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
         ON CONFLICT(activity_date) DO UPDATE SET
         xp_earned = xp_earned + excluded.xp_earned,
         time_spent_sec = time_spent_sec + excluded.time_spent_sec,
         daily_lesson_done = 1`,
        [today, activeLang.value, xpEarned.value, durationSec],
      );
    } catch (e) {
      console.warn("Не вдалося зберегти прогрес уроку:", e);
    }
  }

  function reset() {
    lesson.value = null;
    queue.value = [];
    lessonId.value = null;
    phase.value = "theory";
    currentIndex.value = 0;
    mistakesCount.value = 0;
    learnedTermKeys.value.clear();
  }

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
    reset,
  };
});

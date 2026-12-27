// Вправи уроку в БД (таблиця exercises у мовній базі).
// Вправи генеруються з контенту уроку (vocabulary + lesson.exercises) і зберігаються
// у мовній БД один раз (seed), щоб мати стабільний exercise_id для прогресу.

import { initUserDatabase, getLanguageDb } from 'src/boot/database';
import { getLessonContent } from 'src/services/CourseDatabaseService';
import { generateExercises, type GeneratedExercise } from 'src/services/ExerciseGenerator';

export interface StoredExercise {
  id: string;
  lesson_id: string;
  order_index: number;
  type: string;
  prompt: string;
  prompt_uk: string;
  payload_json: string;
}

/** Стабільний id вправи: тип + ключ терміна/номер. */
export function exerciseKey(ex: GeneratedExercise): string {
  return ex.id;
}

/** Чи є вже вправи для уроку. */
export async function getStoredExercises(
  langCode: string,
  lessonId: string,
): Promise<StoredExercise[]> {
  const db = await getLanguageDb(langCode);
  try {
    return await db.select<StoredExercise[]>(
      'SELECT id, lesson_id, order_index, type, prompt, prompt_uk, payload_json FROM exercises WHERE lesson_id = ? ORDER BY order_index ASC',
      [lessonId],
    );
  } catch {
    // У старих пакетах таблиці exercises може не бути.
    return [];
  }
}

/**
 * Генерує вправи уроку й записує їх у таблицю `exercises` мовної БД.
 * Викликається при старті уроку (lazy-seed). Повертає кількість записаних.
 */
export async function seedLessonExercises(langCode: string, lessonId: string): Promise<number> {
  const lesson = await getLessonContent(langCode, lessonId);
  if (!lesson) return 0;
  const generatedEn = generateExercises(langCode, lesson, 'en-US');
  const generatedUk = generateExercises(langCode, lesson, 'uk-UA');
  if (!generatedUk.length) return 0;
  const enById = new Map(generatedEn.map((ex) => [ex.id, ex]));

  const db = await getLanguageDb(langCode);
  try {
    await db.execute(`CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      prompt_uk TEXT,
      payload_json TEXT NOT NULL
    )`);
    for (let i = 0; i < generatedUk.length; i++) {
      const ex = generatedUk[i];
      const exEn = enById.get(ex.id) || ex;
      const payload = JSON.stringify({
        prompt: exEn.prompt,
        promptUk: ex.prompt,
        options: exEn.options || [],
        optionsUk: ex.options || [],
        correct: exEn.correct ?? null,
        correctUk: ex.correct ?? null,
        hint: exEn.hint || null,
        hintUk: ex.hint || null,
        explanation: exEn.explanation || null,
        explanationUk: ex.explanation || null,
        answer: exEn.answer || null,
        answerUk: ex.answer || null,
        termKey: ex.termKey || null,
        cards: ex.cards || null,
        correctKey: ex.correctKey || null,
        transcription: ex.transcription || null,
      });
      await db.execute(
        `INSERT INTO exercises (id, lesson_id, order_index, type, prompt, prompt_uk, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           order_index = excluded.order_index,
           type = excluded.type,
           prompt = excluded.prompt,
           prompt_uk = excluded.prompt_uk,
           payload_json = excluded.payload_json`,
        [ex.id, lessonId, i + 1, ex.type, exEn.prompt, ex.prompt, payload],
      );
    }
    return generatedUk.length;
  } catch (e) {
    console.warn('seedLessonExercises:', e);
    return 0;
  }
}

/** Записує результат вправи в user_exercises (і логінить нові досягнення). */
export async function saveExerciseResult(opts: {
  langCode: string;
  lessonId: string;
  exerciseId: string;
  exerciseType: string;
  termKey?: string | null;
  correct: boolean;
  elapsedSec?: number;
}): Promise<void> {
  const db = await initUserDatabase();
  const now = new Date().toISOString();
  const prevRows = await db.select<any[]>(
    'SELECT correct, attempts, elapsed_sec FROM user_exercises WHERE lang_code = ? AND lesson_id = ? AND exercise_id = ?',
    [opts.langCode, opts.lessonId, opts.exerciseId],
  );
  const prev = prevRows[0];
  const attempts = (Number(prev?.attempts) || 0) + 1;
  const correct = prev
    ? Math.max(Number(prev.correct) || 0, opts.correct ? 1 : 0)
    : opts.correct
      ? 1
      : 0;
  const elapsed = (Number(prev?.elapsed_sec) || 0) + (opts.elapsedSec || 0);
  if (prev) {
    await db.execute(
      `UPDATE user_exercises SET correct = ?, attempts = ?, elapsed_sec = ?, answered_at = ? WHERE lang_code = ? AND lesson_id = ? AND exercise_id = ?`,
      [correct, attempts, elapsed, now, opts.langCode, opts.lessonId, opts.exerciseId],
    );
  } else {
    await db.execute(
      `INSERT INTO user_exercises (lang_code, lesson_id, exercise_id, exercise_type, term_key, correct, attempts, elapsed_sec, answered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        opts.langCode,
        opts.lessonId,
        opts.exerciseId,
        opts.exerciseType,
        opts.termKey || null,
        correct,
        attempts,
        elapsed,
        now,
      ],
    );
  }
}

/** Прогрес вправ уроку: скільки з них правильно пройдено. */
export async function getLessonExerciseStats(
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

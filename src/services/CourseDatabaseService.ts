// Читання контенту мовного пакета: lessons (36), datasets (lexicon/dictionary/stats), texts (38).

import { getLanguageDb } from "src/boot/database";
import type {
  CorpusStats,
  DictionaryEntry,
  LessonContent,
  LessonRow,
  LexiconLemma,
  TextContent,
  TextSummaryRow,
} from "src/types/models";

export const DatasetIds = {
  LEXICON: "ainu-lexicon",
  DICTIONARY: "ainu-dictionary",
  STATS: "ainu-stats",
} as const;

function safeParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch (e) {
    console.warn("Не вдалося розібрати JSON із БД:", e);
    return fallback;
  }
}

const DATASET_FALLBACK_IDS: Record<string, string[]> = {
  "ainu-lexicon": ["lexicon"],
  "ainu-dictionary": ["dictionary"],
  "ainu-stats": ["stats"],
};

export async function getDataset<T = any>(
  langCode: string,
  datasetId: string,
): Promise<T | null> {
  const db = await getLanguageDb(langCode);
  // Шукаємо датасет за точним id, потім за відомим синонімом (для пакетів нових мов).
  let rows = await db.select<any[]>(
    "SELECT id, content FROM datasets WHERE id = ?",
    [datasetId],
  );
  if (!rows.length) {
    for (const alt of DATASET_FALLBACK_IDS[datasetId] || []) {
      rows = await db.select<any[]>(
        "SELECT id, content FROM datasets WHERE id = ?",
        [alt],
      );
      if (rows.length) break;
    }
  }
  if (!rows.length) return null;
  return safeParse<T>(rows[0].content, null as unknown as T);
}

export async function listLessonRows(langCode: string): Promise<LessonRow[]> {
  const db = await getLanguageDb(langCode);
  const rows = await db.select<any[]>(
    "SELECT id, lesson_number, level, title, ainu_title, summary, content FROM lessons ORDER BY lesson_number ASC",
  );
  return rows.map((r) => {
    const c = safeParse<Partial<LessonContent>>(r.content || "", {});
    return {
      id: r.id,
      lesson_number: r.lesson_number,
      level: r.level,
      title: r.title,
      titleUk: c.titleUk || null,
      ainu_title: r.ainu_title,
      summary: r.summary,
      summaryUk: c.summaryUk || null,
      vocabCount: c.vocabulary?.length || 0,
      estimatedMinutes: c.estimatedMinutes,
    } as LessonRow;
  });
}

export async function getLessonContent(
  langCode: string,
  lessonId: string,
): Promise<LessonContent | null> {
  const db = await getLanguageDb(langCode);
  let rows = await db.select<any[]>(
    "SELECT content FROM lessons WHERE id = ?",
    [lessonId],
  );
  if (!rows.length) {
    // id може бути числовим номером уроку — пробуємо знайти за номером
    const all = await db.select<any[]>(
      "SELECT content FROM lessons ORDER BY lesson_number ASC",
    );
    const found = all.find((r) => {
      const parsed = safeParse<LessonContent | null>(r.content, null);
      return parsed && String(parsed.number) === String(lessonId);
    });
    rows = found ? [found] : [];
  }
  if (!rows.length) return null;
  return safeParse<LessonContent | null>(rows[0].content, null);
}

export async function getLexicon(langCode: string): Promise<LexiconLemma[]> {
  return (await getDataset<LexiconLemma[]>(langCode, DatasetIds.LEXICON)) || [];
}

export async function getDictionary(
  langCode: string,
): Promise<DictionaryEntry[]> {
  return (
    (await getDataset<DictionaryEntry[]>(langCode, DatasetIds.DICTIONARY)) || []
  );
}

export async function getStats(langCode: string): Promise<CorpusStats | null> {
  return getDataset<CorpusStats>(langCode, DatasetIds.STATS);
}

export async function listTextSummaries(
  langCode: string,
): Promise<TextSummaryRow[]> {
  const db = await getLanguageDb(langCode);
  const rows = await db.select<any[]>(
    "SELECT id, title FROM texts ORDER BY id ASC",
  );
  return rows.map((r) => {
    // В таблиці texts є лише id/title; повні метадані (nameUa/nameEn) лежать у content.
    return { id: r.id, title: r.title } as TextSummaryRow;
  });
}

/** Легкий список текстів: тягне лише метадані (без lines), щоб не тримати весь корпус у пам'яті. */
export async function listTextMetas(
  langCode: string,
): Promise<TextSummaryRow[]> {
  const db = await getLanguageDb(langCode);
  const rows = await db.select<any[]>(
    "SELECT id, content FROM texts ORDER BY id ASC",
  );
  return rows.map((r) => {
    const c = safeParse<Partial<TextContent>>(r.content, {});
    return {
      id: r.id,
      title: c.nameEn || r.id,
      nameUa: c.nameUa || null,
      nameEn: c.nameEn || null,
      wordCount: c.wordCount,
      lineCount: c.lineCount ?? c.lines?.length,
    } as TextSummaryRow;
  });
}

export async function getTextContent(
  langCode: string,
  textId: string,
): Promise<TextContent | null> {
  const db = await getLanguageDb(langCode);
  const rows = await db.select<any[]>(
    "SELECT content FROM texts WHERE id = ?",
    [textId],
  );
  if (!rows.length) return null;
  return safeParse<TextContent | null>(rows[0].content, null);
}

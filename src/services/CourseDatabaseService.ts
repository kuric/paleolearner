// Читання контенту мовного пакета: lessons (36), datasets (lexicon/dictionary/stats), texts (38).
//
// Формат БД після оптимізації (див. OptimizeDB.md і tools/optimize_ainu_db.py):
//   • content у lessons/datasets/texts — zlib-стиснений BLOB (у веб-контенті — `gzip:<base64>`);
//   • метадані уроку лежать у колонках таблиці lessons, а не в content;
//   • у словниках скорочені ключі (t/en/uk/g/h, l/c/p/dt/uk);
//   • тексти корпусу зберігаються компактними масивами (m/l) — розгортаються тут.

import { getLanguageDb as getDb, getWebContent } from 'src/boot/database';
import { decodeJson } from 'src/boot/decompress';
import { readContentJson } from 'src/boot/contentFiles';
import type { DbLike } from 'src/boot/database';
import type {
  CorpusStats,
  DictionaryEntry,
  LessonContent,
  LessonRow,
  LexiconLemma,
  TextContent,
  TextLine,
  TextSummaryRow,
  TextToken,
} from 'src/types/models';

export const DatasetIds = {
  LEXICON: 'ainu-lexicon',
  DICTIONARY: 'ainu-dictionary',
  STATS: 'ainu-stats',
} as const;

const DATASET_FALLBACK_IDS: Record<string, string[]> = {
  'ainu-lexicon': ['lexicon'],
  'ainu-dictionary': ['dictionary'],
  'ainu-stats': ['stats'],
};

/**
 * Веб-режим: підміняємо мовну БД вбудованим контентом, щоб карта й уроки працювали
 * навіть якщо скрипт контенту не встиг завантажитися на старті.
 */
async function getLanguageDb(langCode: string): Promise<DbLike> {
  const web = getWebContent();
  if (!web) return getDb(langCode);
  return {
    async select<T = any>(query: string, bindings: unknown[] = []): Promise<T> {
      const q = query.replace(/\s+/g, ' ').trim();
      if (/FROM\s+lessons/i.test(q)) {
        let rows = web.lessons.map((r) => ({
          ...r,
          content: web.lessonContent?.[r.id] || '',
        }));
        if (/WHERE\s+id\s*=\s*\?/i.test(q)) rows = rows.filter((r) => r.id === bindings[0]);
        if (/WHERE\s+lesson_number\s*=\s*\?/i.test(q)) {
          rows = rows.filter((r) => r.lesson_number === Number(bindings[0]));
        }
        rows.sort((a, b) => a.lesson_number - b.lesson_number);
        return rows as unknown as T;
      }
      if (/FROM\s+datasets/i.test(q)) {
        let ids = Object.keys(web.datasets || {}).map((id) => ({ id, content: web.datasets[id] }));
        if (/WHERE\s+id\s*=\s*\?/i.test(q)) ids = ids.filter((r) => r.id === bindings[0]);
        return ids as unknown as T;
      }
      if (/FROM\s+texts/i.test(q)) {
        let rows = web.texts.map((r) => ({ ...r, content: web.textContent?.[r.id] || '' }));
        if (/WHERE\s+id\s*=\s*\?/i.test(q)) rows = rows.filter((r) => r.id === bindings[0]);
        return rows as unknown as T;
      }
      const db = await getDb(langCode);
      return db.select<T>(query, bindings);
    },
    async execute(query: string, bindings: unknown[] = []) {
      const db = await getDb(langCode);
      return db.execute(query, bindings);
    },
  };
}

export async function getDataset<T = any>(langCode: string, datasetId: string): Promise<T | null> {
  let rows: any[] = [];
  // Веб-режим: датасети лежать у вбудованому контенті (gzip:<base64> у public/ainu-content.js)
  const web = getWebContent();
  if (web) {
    const candidates = [datasetId, ...(DATASET_FALLBACK_IDS[datasetId] || [])];
    for (const id of candidates) {
      const raw = web.datasets?.[id];
      if (raw) {
        rows = [{ id, content: raw }];
        break;
      }
    }
  } else {
    const db = await getLanguageDb(langCode);
    // Шукаємо датасет за точним id, потім за відомим синонімом (для пакетів нових мов).
    rows = await db.select<any[]>('SELECT id, content FROM datasets WHERE id = ?', [datasetId]);
    if (!rows.length) {
      for (const alt of DATASET_FALLBACK_IDS[datasetId] || []) {
        rows = await db.select<any[]>('SELECT id, content FROM datasets WHERE id = ?', [alt]);
        if (rows.length) break;
      }
    }
  }
  if (!rows.length) return null;
  return decodeJson<T | null>(rows[0].content, null);
}

/** Розгортає скорочений запис словника (a). */
function expandDictionaryEntry(raw: any): DictionaryEntry {
  if (!raw || typeof raw !== 'object') return raw;
  const en = raw.en ?? raw.translation ?? raw.meaningEn ?? raw.g ?? null;
  const uk = raw.uk ?? raw.ukrainian ?? raw.meaningUa ?? null;
  return {
    transliteration: raw.t ?? raw.transliteration ?? '',
    translation: en,
    meaningEn: en,
    ukrainian: uk,
    meaningUa: uk,
    grammar: raw.g ?? raw.grammar ?? null,
    ipa: raw.ipa ?? null,
  };
}

/** Розгортає скорочений запис лексикону (b). */
function expandLexiconEntry(raw: any): LexiconLemma {
  if (!raw || typeof raw !== 'object') return raw;
  return {
    lemma: raw.l ?? raw.lemma ?? '',
    count: raw.c ?? raw.count ?? 0,
    pos: raw.p ?? raw.pos ?? null,
    dictTranslation: raw.dt ?? raw.dictTranslation ?? null,
    gloss: raw.g ?? raw.gloss ?? null,
    uk: raw.uk ?? null,
  };
}

function expandDataset(datasetId: string, raw: any): any {
  if (!Array.isArray(raw)) return raw;
  if (datasetId === DatasetIds.DICTIONARY) return raw.map(expandDictionaryEntry);
  if (datasetId === DatasetIds.LEXICON) return raw.map(expandLexiconEntry);
  return raw;
}

export async function getLexicon(langCode: string): Promise<LexiconLemma[]> {
  const raw = await getDataset<any[]>(langCode, DatasetIds.LEXICON);
  return (expandDataset(DatasetIds.LEXICON, raw) as LexiconLemma[]) || [];
}

export async function getDictionary(langCode: string): Promise<DictionaryEntry[]> {
  const raw = await getDataset<any[]>(langCode, DatasetIds.DICTIONARY);
  return (expandDataset(DatasetIds.DICTIONARY, raw) as DictionaryEntry[]) || [];
}

export async function getStats(langCode: string): Promise<CorpusStats | null> {
  return getDataset<CorpusStats>(langCode, DatasetIds.STATS);
}

export async function listLessonRows(langCode: string): Promise<LessonRow[]> {
  // Веб-режим: метадані уроків лежать у вбудованому контенті (public/ainu-content.js).
  // Якщо його немає (ніколи не завантажився) — фолбек на веб-БД без метаданих
  // українською, щоб карта все одно показала 36 уроків.
  const web = getWebContent();
  const db = web ? null : await getLanguageDb(langCode);
  const rows: LessonRow[] = web
    ? web.lessons
    : ((await db!.select<LessonRow[]>(
        'SELECT id, lesson_number, level, title, ainu_title, summary FROM lessons ORDER BY lesson_number ASC',
      )) as LessonRow[]);
  if (!rows.length) return [];

  // Карта уроків: метадані з колонок таблиці + легкі поля (titleUk/summaryUk/…),
  // які лежать у файлі уроку (content/lessons/<id>.json або вбудований веб-контент),
  // читаємо на вимогу.
  return Promise.all(
    rows.map(async (r) => {
      const c = web
        ? await decodeJson<Record<string, any>>(web.lessonContent?.[r.id] ?? null, {})
        : ((await readContentJson<Record<string, any>>('lessons', r.id)) ?? {});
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
    }),
  );
}

/** Відновлює повний об'єкт уроку (метадані з колонок + внутрішні блоки з content). */
function expandLessonRow(row: any, content: Record<string, any>): LessonContent {
  return {
    ...(content as LessonContent),
    id: row.id,
    number: row.lesson_number,
    level: row.level,
    title: row.title,
    ainuTitle: content.ainuTitle ?? row.ainu_title ?? undefined,
    summary: row.summary,
  };
}

export async function getLessonContent(
  langCode: string,
  lessonId: string,
): Promise<LessonContent | null> {
  const db = await getLanguageDb(langCode);
  let rows = await db.select<any[]>(
    'SELECT id, lesson_number, level, title, ainu_title, summary FROM lessons WHERE id = ?',
    [lessonId],
  );
  if (!rows.length) {
    // id може бути числовим номером уроку — шукаємо за номером
    const all = await db.select<any[]>(
      'SELECT id, lesson_number, level, title, ainu_title, summary FROM lessons WHERE lesson_number = ?',
      [Number(lessonId)],
    );
    rows = all;
  }
  if (!rows.length) return null;
  const row = rows[0];

  // Контент уроку — з окремого файлу (lazy loading, OptimizeDB.md).
  // Якщо файлу немає (стара БД / доки експорт не виконано) — беремо з БД.
  const web = getWebContent();
  let content: Record<string, any> | null = null;
  if (web) {
    content = await decodeJson<Record<string, any> | null>(
      web.lessonContent?.[row.id] ?? null,
      null,
    );
  }
  if (!content) {
    content = await readContentJson<Record<string, any>>('lessons', row.id);
  }
  if (!content) {
    const dbRows = await db.select<any[]>('SELECT content FROM lessons WHERE id = ?', [row.id]);
    const raw = dbRows[0]?.content;
    if (raw != null) content = await decodeJson<Record<string, any>>(raw, {});
  }
  const lesson = expandLessonRow(row, content || {});
  await fillVocabularyTranslations(langCode, lesson);
  return lesson;
}

/**
 * Страхувальна сіті: якщо у слово з vocabulary уроку немає ні українського,
 * ні англійського перекладу (meaningUk / meaning), добираємо його з лексикону
 * або словника морфем. Такі випадки є у сирих даних (напр. слово з тегом
 * замість перекладу) — тут лише не даємо UI показати порожній рядок.
 */
async function fillVocabularyTranslations(langCode: string, lesson: LessonContent): Promise<void> {
  const vocab = lesson.vocabulary || [];
  if (!vocab.length) return;
  const need = vocab.filter((v) => !(v.meaningUk || '').trim() && !(v.meaning || '').trim());
  if (!need.length) return;

  const [lexicon, dictionary] = await Promise.all([
    getLexicon(langCode).catch(() => [] as LexiconLemma[]),
    getDictionary(langCode).catch(() => [] as DictionaryEntry[]),
  ]);
  const lexByLemma = new Map<string, LexiconLemma>();
  for (const l of lexicon) {
    const k = l.lemma.trim().toLowerCase();
    if (!lexByLemma.has(k)) lexByLemma.set(k, l);
  }
  const dictByTerm = new Map<string, DictionaryEntry>();
  for (const d of dictionary) {
    const k = d.transliteration.trim().toLowerCase();
    if (!dictByTerm.has(k)) dictByTerm.set(k, d);
  }
  // Ключ може бути «tek / teke» (лема + альтернатива у сирих даних уроків),
  // а в словнику/лексиконі — лише перша частина («tek»). Тому пробуємо ще
  // й префікс до «/» та перше слово.
  const lookupKeys = (ainu: string): string[] => {
    const base = ainu.trim().toLowerCase();
    const out = [base];
    const slash = base.split('/')[0]?.trim();
    if (slash && slash !== base) out.push(slash);
    const first = base.split(/[\s/]+/)[0];
    if (first && first !== base && !out.includes(first)) out.push(first);
    return out;
  };
  for (const v of need) {
    let lap: LexiconLemma | undefined;
    let dap: DictionaryEntry | undefined;
    for (const k of lookupKeys(v.ainu)) {
      lap = lap || lexByLemma.get(k);
      dap = dap || dictByTerm.get(k);
    }
    const uk =
      (lap?.uk || '').trim() ||
      (dap?.ukrainian || '').trim() ||
      (lap?.dictTranslation || '').trim() ||
      '';
    const en = (lap?.dictTranslation || '').trim() || (dap?.translation || '').trim() || '';
    if (!v.meaningUk && uk) v.meaningUk = uk;
    if (!v.meaning && en) v.meaning = en;
  }
}

export async function listTextSummaries(langCode: string): Promise<TextSummaryRow[]> {
  const db = await getLanguageDb(langCode);
  const rows = await db.select<any[]>('SELECT id, title FROM texts ORDER BY id ASC');
  return rows.map((r) => {
    // В таблиці texts є лише id/title; повні метадані (nameUa/nameEn) лежать у content.
    return { id: r.id, title: r.title } as TextSummaryRow;
  });
}

/** Легкий список текстів: тягне лише метадані (без lines), щоб не тримати весь корпус у пам'яті. */
export async function listTextMetas(langCode: string): Promise<TextSummaryRow[]> {
  const db = await getLanguageDb(langCode);
  const rows = await db.select<any[]>('SELECT id, title FROM texts ORDER BY id ASC');
  return Promise.all(
    rows.map(async (r) => {
      // Метадані тексту — у файлі content/texts/<id>.json (поле m у компактному форматі),
      // щоб не тягнути увесь корпус з БД у пам'ять.
      const file = await readContentJson<any>('texts', r.id);
      const meta = file?.m ?? file ?? {};
      return {
        id: r.id,
        title: meta.nameEn || r.title || r.id,
        nameUa: meta.nameUa || null,
        nameEn: meta.nameEn || null,
        wordCount: meta.wordCount,
        lineCount: meta.lineCount ?? meta.lines?.length,
      } as TextSummaryRow;
    }),
  );
}

/**
 * Розгортає компактний текст `{m, l}` назад у TextContent.
 * Рядок: [id, no, transcription, tokens, translation, japanese, translationUkrainian]
 * Токен: [surface, uk, lemma, named, gloss, bound, ukrainian]
 *
 * Оптимізатор скорочує хвостові порожні елементи масиву (null у JSON).
 * Тому відсутній хвіст означає:
 *   • named / gloss / ukrainian — null;
 *   • translation / japanese / translationUkrainian — null;
 *   • решта — порожні рядки / 0.
 */
function expandText(raw: any): TextContent | null {
  if (!raw || typeof raw !== 'object') return null;
  // Старий (не скорочений) формат — повертаємо як є
  if (!raw.l || !raw.m) return raw as TextContent;
  const meta = raw.m || {};
  const lines: TextLine[] = (raw.l as any[]).map((l: any[]) => {
    const arr = l as any[];
    const [id, no, transcription, tokens = [], translation, japanese, translationUkrainian] = arr;
    // Відсутній хвіст масиву = null (оптимізатор обрізає саме null-и).
    const tailOrNull = (v: any) => (v === undefined ? null : v);
    return {
      id: id || '',
      no: no || '',
      transcription: transcription || '',
      tokens: (tokens as any[][]).map((t: any[]) => mapToken(t)),
      translation: tailOrNull(translation),
      japanese: tailOrNull(japanese),
      translationUkrainian: tailOrNull(translationUkrainian),
    } as TextLine;
  });
  return {
    ...(meta as TextContent),
    lines,
    lineCount: meta.lineCount ?? lines.length,
    wordCount: meta.wordCount ?? 0,
  };
}

function mapToken(t: any[]): TextToken {
  const surface = t[0] || '';
  const uk = t[1] || surface;
  const lemma = t[2] || surface;
  // Індекс 3..6: null — коли елемент обрізаний (undefined) або явно null.
  // Відсутній хвіст масиву = null (обрізаний оптимізатором).
  const namedRaw = t[3];
  const glossRaw = t[4];
  const ukrRaw = t[6];
  return {
    surface,
    uk,
    lemma,
    named: namedRaw === undefined ? null : namedRaw,
    gloss: glossRaw === undefined ? null : glossRaw,
    bound: !!t[5],
    ukrainian: ukrRaw === undefined ? null : ukrRaw,
  } as TextToken;
}

export async function getTextContent(
  langCode: string,
  textId: string,
): Promise<TextContent | null> {
  // Веб-режим: текст лежить у вбудованому контенті (див. listLessonRows).
  const web = getWebContent();
  let raw: any = web
    ? await decodeJson<any>(web.textContent?.[textId] ?? null, null)
    : await readContentJson<any>('texts', textId);
  if (!raw) {
    // Фолбек: якщо файлу немає — стара БД із content у колонці
    const db = await getLanguageDb(langCode);
    const rows = await db.select<any[]>('SELECT content FROM texts WHERE id = ?', [textId]);
    if (!rows.length) return null;
    raw = await decodeJson<any>(rows[0].content, null);
  }
  return expandText(raw);
}

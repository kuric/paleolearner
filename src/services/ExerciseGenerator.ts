// Генератор вправ уроку.
// Двомовний: підказки, переклади та варіанти беруться з полів uk або en залежно від локалі UI.

import type { LessonContent, LessonVocabularyItem } from 'src/types/models';
import {
  illustratedWordsByTier,
  imageFileForLemma,
  imageForLemma,
  imageTierForLemma,
} from 'src/components/lesson/assetRegistry';

export type ExerciseType =
  'translate_choice' | 'ainu_choice' | 'image_choice' | 'fill_blank' | 'sentence_build' | 'open';

export interface ImageChoiceCard {
  key: string;
  ainu: string;
  translation?: string;
}

export interface GeneratedExercise {
  id: string;
  type: ExerciseType;
  prompt: string;
  /** Варіанти відповідей для choice/build / опційний контекст для fill_blank */
  options?: string[];
  /** Правильна відповідь (у т.ч. для build — масив слів у правильному порядку) */
  correct?: string | string[];
  hint?: string;
  explanation?: string;
  /** Для open-вправ: еталонна відповідь */
  answer?: string;
  /** Ключ леми для збереження у SRS / learnedTermIds */
  termKey?: string;
  vocab?: LessonVocabularyItem;
  /** Для image_choice: варіанти-картинки та правильний ключ */
  cards?: ImageChoiceCard[];
  correctKey?: string;
  transcription?: string;
}

function isUk(locale: string): boolean {
  return locale === 'uk-UA';
}

function pickText(
  locale: string,
  uk: string | undefined | null,
  en: string | undefined | null,
): string {
  if (isUk(locale)) return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function vocabMeaning(v: LessonVocabularyItem, locale: string): string {
  return pickText(locale, v.meaningUk, v.meaning);
}

function termKeyOf(v: LessonVocabularyItem): string {
  return v.ainu.trim().toLowerCase();
}

/**
 * Генерує вправи з контенту уроку.
 * Джерела:
 *  - vocabulary: вибір перекладу (ainu->cr) та зворотний вибір (cr->ainu);
 *  - exercises (відкриті питання з БД): показуються як вправи з самоперевіркою;
 *  - sentence_build: з речень тексту (якщо передані приклади) або з фрази vocabulary.
 */
export function generateExercises(
  _langCode: string,
  lesson: LessonContent,
  locale: string,
  opts?: {
    exampleSentences?: {
      tokens: string[];
      uk?: string | null;
      en?: string | null;
    }[];
    /** Мапа перекладу лем зі словника БД (ключ — lemma у нижньому регістрі). */
    dictTranslations?: Map<string, string>;
  },
): GeneratedExercise[] {
  const vocab = lesson.vocabulary || [];
  const out: GeneratedExercise[] = [];

  // 1. Вибір перекладу з лексикону уроку (ainu -> uk/en)
  const pool = shuffle(vocab).slice(0, 8);
  for (const v of pool) {
    const meaning = vocabMeaning(v, locale);
    if (!meaning) continue;
    const distractors = shuffle(
      vocab
        .filter((o) => vocabMeaning(o, locale) && vocabMeaning(o, locale) !== meaning)
        .map((o) => vocabMeaning(o, locale)),
    )
      .filter((s, i, arr) => arr.indexOf(s) === i)
      .slice(0, 3);
    if (distractors.length < 2) continue;
    out.push({
      id: `match-${termKeyOf(v)}`,
      type: 'translate_choice',
      prompt: v.ainu,
      options: shuffle([meaning, ...distractors]),
      correct: meaning,
      termKey: termKeyOf(v),
      vocab: v,
    });
  }

  // 2. Зворотний вибір (uk/en -> ainu) для частини слів
  for (const v of pool.slice(0, 4)) {
    const meaning = vocabMeaning(v, locale);
    if (!meaning) continue;
    const distractors = shuffle(vocab.filter((o) => o.ainu !== v.ainu).map((o) => o.ainu)).slice(
      0,
      3,
    );
    if (distractors.length < 2) continue;
    out.push({
      id: `ainu-${termKeyOf(v)}`,
      type: 'ainu_choice',
      prompt: meaning,
      options: shuffle([v.ainu, ...distractors]),
      correct: v.ainu,
      termKey: termKeyOf(v),
      vocab: v,
    });
  }

  // 3. Відкриті вправи з БД (self-check)
  (lesson.exercises || []).forEach((ex, i) => {
    const prompt = pickText(locale, ex.promptUk, ex.prompt);
    const answer = pickText(locale, ex.answerUk, ex.answer);
    const hint = pickText(locale, ex.hintUk, ex.hint);
    const explanation = pickText(locale, ex.explanationUk, ex.explanation);
    if (!prompt) return;
    out.push({
      id: `open-${i}`,
      type: 'open',
      prompt,
      answer,
      hint,
      explanation,
    });
  });

  // 3.5 Вправа «4 картинки» (пріоритет — AI-ілюстрації, далі SVG-емблеми з 500-слівного реєстру).
  // Відкладаємо її на початок списку, щоб вона йшла першою, як у макеті.
  const imageWord =
    vocab.find((v) => imageTierForLemma(v.ainu) === 'ai') ||
    vocab.find((v) => imageForLemma(v.ainu));
  if (imageWord) {
    const correctKey = imageWord.ainu.trim().toLowerCase();
    const correctFile = imageFileForLemma(imageWord.ainu);
    const tier = imageTierForLemma(imageWord.ainu) || 'svg';
    const usedFiles = new Set<string>(correctFile ? [correctFile] : []);

    // Спершу підбираємо дистрактори з лексикону поточного уроку того ж стилю,
    // а потім доповнюємо із загального реєстру без повторів картинок.
    const others: ImageChoiceCard[] = [];
    const lessonDistractors = shuffle(
      vocab.filter(
        (x) =>
          x.ainu.trim().toLowerCase() !== correctKey &&
          imageTierForLemma(x.ainu) === tier &&
          imageForLemma(x.ainu),
      ),
    );
    for (const v of lessonDistractors) {
      if (others.length >= 3) break;
      const f = imageFileForLemma(v.ainu);
      if (!f || usedFiles.has(f)) continue;
      usedFiles.add(f);
      others.push({
        key: v.ainu.trim().toLowerCase(),
        ainu: v.ainu,
        translation: vocabMeaning(v, locale),
      });
    }
    if (others.length < 3) {
      const globalPool = shuffle(illustratedWordsByTier(tier));
      for (const w of globalPool) {
        if (others.length >= 3) break;
        if (usedFiles.has(w.file) || w.key === correctKey) continue;
        usedFiles.add(w.file);
        const v = vocab.find((x) => x.ainu.trim().toLowerCase() === w.key);
        const fromVocab = v ? vocabMeaning(v, locale) : undefined;
        const dictTrans =
          opts?.dictTranslations?.get(w.key.trim().toLowerCase()) ??
          opts?.dictTranslations?.get(w.ainu.trim().toLowerCase());
        others.push({
          key: w.key,
          ainu: w.ainu,
          translation: dictTrans ?? fromVocab,
        });
      }
    }
    if (others.length >= 2) {
      const cards: ImageChoiceCard[] = [
        { key: correctKey, ainu: imageWord.ainu, translation: vocabMeaning(imageWord, locale) },
        ...others,
      ];
      out.unshift({
        id: `image-${correctKey}`,
        type: 'image_choice',
        prompt: imageWord.ainu,
        transcription: imageWord.kana,
        cards: shuffle(cards),
        correctKey,
        termKey: correctKey,
        vocab: imageWord,
      });
    }
  }

  // 4. Складання речення (якщо є приклади)
  if (opts?.exampleSentences?.length) {
    for (const s of opts.exampleSentences.slice(0, 2)) {
      const translation = isUk(locale) ? s.uk : s.en;
      const tokens = s.tokens.filter(Boolean);
      if (!translation || tokens.length < 3) continue;
      out.push({
        id: `build-${out.length}`,
        type: 'sentence_build',
        prompt: translation,
        options: shuffle(tokens),
        correct: tokens,
      });
    }
  }

  // Перемішуємо порядок вправ, щоб open-вправи були впереміш, але перша — завжди переклад
  return out;
}

/**
 * Оновлює тексти вже згенерованої черги вправ під нову локаль,
 * зберігаючи порядок вправ та порядок варіантів відповідей.
 */
export function relocalizeExercises(
  queue: GeneratedExercise[],
  lesson: LessonContent,
  nextLocale: string,
  prevLocale: string,
): GeneratedExercise[] {
  const vocab = lesson.vocabulary || [];
  const meaningToVocab = new Map<string, LessonVocabularyItem>();
  for (const v of vocab) {
    const prevM = vocabMeaning(v, prevLocale);
    if (prevM) meaningToVocab.set(prevM, v);
  }
  const mapMeaning = (text: string): string => {
    const v = meaningToVocab.get(text);
    return v ? vocabMeaning(v, nextLocale) : text;
  };

  return queue.map((ex) => {
    if (ex.type === 'translate_choice') {
      const nextCorrect =
        typeof ex.correct === 'string'
          ? ex.vocab
            ? vocabMeaning(ex.vocab, nextLocale)
            : mapMeaning(ex.correct)
          : ex.correct;
      return {
        ...ex,
        correct: nextCorrect,
        options: ex.options?.map(mapMeaning),
      };
    }
    if (ex.type === 'ainu_choice') {
      return {
        ...ex,
        prompt: ex.vocab ? vocabMeaning(ex.vocab, nextLocale) : mapMeaning(ex.prompt),
      };
    }
    if (ex.type === 'image_choice' && ex.cards) {
      return {
        ...ex,
        cards: ex.cards.map((c) => {
          const v = vocab.find((x) => x.ainu.trim().toLowerCase() === c.key);
          return { ...c, translation: v ? vocabMeaning(v, nextLocale) : c.translation };
        }),
      };
    }
    if (ex.type === 'open' && ex.id.startsWith('open-')) {
      const idx = Number(ex.id.slice(5));
      const src = lesson.exercises?.[idx];
      if (!src) return ex;
      return {
        ...ex,
        prompt: pickText(nextLocale, src.promptUk, src.prompt),
        answer: pickText(nextLocale, src.answerUk, src.answer),
        hint: pickText(nextLocale, src.hintUk, src.hint),
        explanation: pickText(nextLocale, src.explanationUk, src.explanation),
      };
    }
    return ex;
  });
}

/** Чи є слово з речення перекладом прикладу (helper для юніт-тестів / майбутніх вправ). */
export function normalize(s: string): string {
  return s.trim().toLowerCase().normalize('NFC');
}

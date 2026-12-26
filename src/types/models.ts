// Типи даних застосунку PaleoQuest.
// Контент мови лежить у таблицях `lessons`, `datasets`, `texts` (JSON у полі `content`).

export interface LessonSectionExample {
  ainu: string;
  kana?: string;
  gloss?: string;
  english?: string;
  englishUk?: string;
  note?: string;
  noteUk?: string;
}

export interface LessonSectionTable {
  caption?: string;
  captionUk?: string;
  headers?: string[];
  headersUk?: string[];
  rows?: string[][];
  rowsUk?: string[][];
}

export interface LessonSection {
  id: string;
  heading: string;
  headingUk?: string;
  paragraphs: string[];
  paragraphsUk?: string[];
  table?: LessonSectionTable;
  examples?: LessonSectionExample[];
}

export interface LessonVocabularyItem {
  ainu: string;
  kana?: string;
  pos?: string;
  meaning: string;
  meaningUk?: string;
  audio?: string;
}

export interface LessonExercise {
  prompt: string;
  promptUk?: string;
  hint?: string;
  hintUk?: string;
  answer: string;
  answerUk?: string;
  explanation?: string;
  explanationUk?: string;
}

export interface LessonCulturalNote {
  title: string;
  titleUk?: string;
  text: string;
  textUk?: string;
}

export interface LessonContent {
  id: string;
  number: number;
  level: string;
  title: string;
  titleUk?: string;
  ainuTitle?: string;
  ainuKana?: string;
  subtitle?: string;
  subtitleUk?: string;
  summary: string;
  summaryUk?: string;
  estimatedMinutes?: number;
  objectives?: string[];
  objectivesUk?: string[];
  sections?: LessonSection[];
  vocabulary?: LessonVocabularyItem[];
  exercises?: LessonExercise[];
  culturalNote?: LessonCulturalNote;
}

/** Рядок із таблиці `lessons` (метадані для карти курсу). */
export interface LessonRow {
  id: string;
  lesson_number: number;
  level: string;
  title: string;
  /** Українська назва (з JSON-контенту уроку, якщо є). */
  titleUk?: string | null;
  ainu_title?: string | null;
  summary: string;
  /** Українське резюме (з JSON-контенту уроку, якщо є). */
  summaryUk?: string | null;
  /** Кількість ключових слів уроку. */
  vocabCount?: number;
  estimatedMinutes?: number;
}

/** Лема з датасету `ainu-lexicon`. */
export interface LexiconLemma {
  lemma: string;
  count: number;
  pos?: string | null;
  dictTranslation?: string | null;
  gloss?: string | null;
  uk?: string | null;
}

/** Морфема з датасету `ainu-dictionary`. */
export interface DictionaryEntry {
  transliteration: string;
  translation?: string | null;
  grammar?: string | null;
  ukrainian?: string | null;
  meaningEn?: string | null;
  meaningUa?: string | null;
  ipa?: string | null;
  examples?: string | null;
  examplesUa?: string | null;
}

export interface CorpusStats {
  tokens: number;
  lines: number;
  texts: number;
  stories: number;
  lemmas: number;
}

export interface TextToken {
  surface: string;
  uk?: string;
  lemma: string;
  named?: string;
  gloss?: string;
  bound?: boolean;
  ukrainian?: string | null;
}

export interface TextLine {
  id: string;
  no: string;
  transcription: string;
  tokens: TextToken[];
  translation?: string | null;
  japanese?: string | null;
  translationUkrainian?: string | null;
}

export interface TextContent {
  id: string;
  nameEn: string;
  nameUa?: string | null;
  nameJp?: string | null;
  outlineEn?: string | null;
  outlineUa?: string | null;
  outlineJp?: string | null;
  speaker?: string | null;
  speakerName?: string | null;
  isYukar?: boolean;
  isNew?: boolean;
  lineCount: number;
  wordCount: number;
  lines: TextLine[];
}

export interface TextSummaryRow {
  id: string;
  title: string;
  nameUa?: string | null;
  nameEn?: string | null;
  wordCount?: number;
  lineCount?: number;
}

/** Прогрес уроку з user_lessons. */
export interface LessonProgress {
  lesson_id: string;
  stars: number;
  completed_at: string | null;
}

/** Активність за день (для календаря і стріку). */
export interface DailyActivity {
  activity_date: string;
  lang_code: string;
  xp_earned: number;
  time_spent_sec: number;
  daily_lesson_done: number;
}

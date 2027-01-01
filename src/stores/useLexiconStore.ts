import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { initUserDatabase } from 'src/boot/database';
import { getDictionary, getLexicon } from 'src/services/CourseDatabaseService';
import type { DictionaryEntry, LexiconLemma } from 'src/types/models';
import { useAppStore } from 'src/stores/useAppStore';

export interface LexiconDisplay {
  key: string;
  lemma: string;
  translation: string;
  altTranslation: string;
  gloss: string;
  pos: string;
  count: number;
  isBookmarked: boolean;
}

function isUk(locale: string): boolean {
  return locale === 'uk-UA';
}

export const useLexiconStore = defineStore('lexicon', () => {
  const app = useAppStore();
  const lexicon = ref<LexiconLemma[]>([]);
  const dictionary = ref<DictionaryEntry[]>([]);
  const bookmarked = ref<Set<string>>(new Set());
  const searchQuery = ref('');
  const onlyBookmarked = ref(false);
  const loadedLang = ref<string | null>(null);
  const loading = ref(false);

  const locale = computed(() => app.locale);

  /** Значення поля, якщо воно не є псевдо-перекладом (порожнє, сама лема або тег). */
  function realTranslation(value: string | null | undefined, l: LexiconLemma): string {
    const v = (value || '').trim();
    if (!v) return '';
    if (v.toLowerCase() === l.lemma.trim().toLowerCase()) return '';
    if (v === (l.gloss || '').trim()) return '';
    return v;
  }

  /** Переклад із словника за лемою (запасне джерело, якщо лексикон без uk/en). */
  function dictEntryFor(lemma: string): DictionaryEntry | undefined {
    const key = lemma.trim().toLowerCase();
    return dictionary.value.find((d) => d.transliteration.trim().toLowerCase() === key);
  }

  function translationOf(l: LexiconLemma): string {
    const uk = realTranslation(l.uk, l);
    const dt = realTranslation(l.dictTranslation, l);
    if (isUk(locale.value)) return uk || dt || realTranslation(l.gloss, l) || '';
    return dt || uk || realTranslation(l.gloss, l) || '';
  }

  function altTranslationOf(l: LexiconLemma): string {
    if (isUk(locale.value)) return realTranslation(l.dictTranslation, l);
    return realTranslation(l.uk, l);
  }

  const entries = computed<LexiconDisplay[]>(() =>
    lexicon.value.map((l) => {
      let translation = translationOf(l);
      let altTranslation = altTranslationOf(l);
      // Лексикон для частини слів має лише gloss-тег (напр. `lodge`/`colocado`)
      // або порожній uk — тоді беремо переклад із словника морфем.
      if (!translation) {
        const d = dictEntryFor(l.lemma);
        const en = (d?.translation || d?.meaningEn || '').trim();
        const uk = (d?.ukrainian || d?.meaningUa || '').trim();
        translation = isUk(locale.value) ? uk || en : en || uk;
        altTranslation = isUk(locale.value) ? en : uk;
      }
      return {
        key: l.lemma,
        lemma: l.lemma,
        translation,
        altTranslation,
        gloss: l.gloss || '',
        pos: l.pos || '',
        count: l.count || 0,
        isBookmarked: bookmarked.value.has(l.lemma),
      };
    }),
  );

  const filteredEntries = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    const only = onlyBookmarked.value;
    return entries.value.filter((e) => {
      if (only && !e.isBookmarked) return false;
      if (!q) return true;
      const l = lexicon.value.find((x) => x.lemma === e.key);
      const fields = [
        e.lemma,
        e.translation,
        e.altTranslation,
        e.gloss,
        l?.uk || '',
        l?.dictTranslation || '',
        l?.pos || '',
        l?.gloss || '',
      ];
      return fields.some((f) => f.toLowerCase().includes(q));
    });
  });

  const bookmarkedCount = computed(() => bookmarked.value.size);

  function setBookmarked(keys: Set<string>) {
    bookmarked.value = keys;
  }

  async function loadLexicon(langCode: string) {
    loading.value = true;
    try {
      const [lex, dict] = await Promise.all([
        getLexicon(langCode),
        getDictionary(langCode).catch(() => []),
      ]);
      lexicon.value = lex;
      dictionary.value = dict;
      // Закладки зберігаємо в user_progress (user_terms.is_bookmarked)
      try {
        const userDb = await initUserDatabase();
        const rows = await userDb.select<any[]>(
          'SELECT term_key FROM user_terms WHERE lang_code = ? AND is_bookmarked = 1',
          [langCode],
        );
        bookmarked.value = new Set(rows.map((r) => String(r.term_key)));
      } catch (e) {
        console.warn('Не вдалося прочитати закладки:', e);
      }
      loadedLang.value = langCode;
    } finally {
      loading.value = false;
    }
  }

  async function toggleBookmark(key: string) {
    const lang = loadedLang.value || 'ainu';
    const next = new Set(bookmarked.value);
    const isNow = !next.has(key);
    if (isNow) next.add(key);
    else next.delete(key);
    bookmarked.value = next;
    try {
      const userDb = await initUserDatabase();
      await userDb.execute(
        `INSERT INTO user_terms (lang_code, term_key, is_bookmarked)
         VALUES (?, ?, ?)
         ON CONFLICT(lang_code, term_key) DO UPDATE SET is_bookmarked = excluded.is_bookmarked`,
        [lang, key, isNow ? 1 : 0],
      );
    } catch (e) {
      console.warn('Не вдалося зберегти закладку:', e);
    }
  }

  /** Пошук морфеми в словнику айну-2 (dictionary) за точковим збігом. */
  function lookupMorpheme(lemma: string): DictionaryEntry | null {
    const k = lemma.trim().toLowerCase();
    return dictionary.value.find((d) => d.transliteration.trim().toLowerCase() === k) || null;
  }

  return {
    lexicon,
    dictionary,
    entries,
    filteredEntries,
    bookmarkedCount,
    bookmarked,
    searchQuery,
    onlyBookmarked,
    locale,
    loadedLang,
    loading,
    loadLexicon,
    toggleBookmark,
    setBookmarked,
    lookupMorpheme,
  };
});

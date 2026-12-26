import { useI18n } from 'vue-i18n';

/**
 * Двомовний хелпер: вибирає українське або англійське поле з об'єкта контенту
 * залежно від поточної локалі UI, з фолбеком на іншу мову.
 */
export function useLocalizedContent() {
  const { locale } = useI18n();

  function pick(obj: any, ukKey: string, enKey: string): any {
    if (!obj) return '';
    const isUk = locale.value === 'uk-UA';
    const v = isUk ? obj[ukKey] : obj[enKey];
    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    const fallback = isUk ? obj[enKey] : obj[ukKey];
    return fallback ?? v ?? '';
  }

  function isUkLocale(): boolean {
    return locale.value === 'uk-UA';
  }

  return { pick, locale, isUkLocale };
}

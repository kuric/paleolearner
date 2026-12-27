import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { initUserDatabase } from 'src/boot/database';

export type UiLocale = 'uk-UA' | 'en-US';
export type Theme = 'light' | 'dark';

const LOCALE_KEY = 'locale';
const THEME_KEY = 'theme';

function detectLocale(): UiLocale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved === 'uk-UA' || saved === 'en-US') return saved;
    if (typeof navigator !== 'undefined' && navigator.language) {
      const nav = navigator.language.toLowerCase();
      if (nav.startsWith('en')) return 'en-US';
    }
  } catch {
    /* ignore */
  }
  return 'uk-UA';
}

function detectTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* ignore */
  }
  return 'dark';
}

export const useAppStore = defineStore('app', () => {
  const locale = ref<UiLocale>(detectLocale());
  const sfxEnabled = ref(true);
  const autoPlayVoice = ref(true);
  /** Активний мовний курс (код пакета: 'ainu', 'cholti', ...). */
  const activeLang = ref<string>('ainu');
  /** Тема оформлення: 'light' | 'dark'. */
  const theme = ref<Theme>(detectTheme());
  /** Чи показувалося повноекранне привітання в поточній сесії запуску (не персиститься). */
  const hasShownGreeting = shallowRef(false);

  function setLocale(l: UiLocale) {
    locale.value = l;
    try {
      localStorage.setItem(LOCALE_KEY, l);
    } catch {
      /* ignore */
    }
  }

  function loadLocale() {
    locale.value = detectLocale();
  }

  function setActiveLang(code: string) {
    activeLang.value = code;
  }

  async function setTheme(t: Theme) {
    theme.value = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* ignore */
    }
    applyTheme(t);
    try {
      const db = await initUserDatabase();
      await db.execute(
        `INSERT INTO app_state (key, value) VALUES ('ui_theme', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [t],
      );
    } catch {
      /* ignore */
    }
  }

  async function loadTheme() {
    let t: Theme;
    try {
      const db = await initUserDatabase();
      const rows = await db.select<any[]>('SELECT value FROM app_state WHERE key = ?', [
        'ui_theme',
      ]);
      t = (rows.length && rows[0].value) ? (rows[0].value as Theme) : detectTheme();
    } catch {
      t = detectTheme();
    }
    theme.value = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* ignore */
    }
    applyTheme(t);
  }

  function applyTheme(t: Theme) {
    const root = document.documentElement;
    root.classList.remove('theme-light', 'theme-dark');
    root.classList.add(`theme-${t}`);
  }

  function markGreetingShown() {
    hasShownGreeting.value = true;
  }

  return {
    locale,
    sfxEnabled,
    autoPlayVoice,
    activeLang,
    theme,
    hasShownGreeting,
    setLocale,
    loadLocale,
    setActiveLang,
    setTheme,
    loadTheme,
    applyTheme,
    markGreetingShown,
  };
});

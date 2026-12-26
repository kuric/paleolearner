import { defineStore } from "pinia";
import { ref } from "vue";

export type UiLocale = "uk-UA" | "en-US";

const LOCALE_KEY = "locale";

function detectLocale(): UiLocale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved === "uk-UA" || saved === "en-US") return saved;
    if (typeof navigator !== "undefined" && navigator.language) {
      const nav = navigator.language.toLowerCase();
      if (nav.startsWith("en")) return "en-US";
    }
  } catch {
    /* ignore */
  }
  return "uk-UA";
}

export const useAppStore = defineStore("app", () => {
  const locale = ref<UiLocale>(detectLocale());
  const sfxEnabled = ref(true);
  const autoPlayVoice = ref(true);
  /** Активний мовний курс (код пакета: 'ainu', 'cholti', ...). */
  const activeLang = ref<string>("ainu");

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

  return {
    locale,
    sfxEnabled,
    autoPlayVoice,
    activeLang,
    setLocale,
    loadLocale,
    setActiveLang,
  };
});

import { defineStore } from "pinia";
import { computed, ref } from "vue";
import {
  getTextContent,
  listTextMetas,
} from "src/services/CourseDatabaseService";
import type { TextContent, TextSummaryRow, TextToken } from "src/types/models";

export const useTextsStore = defineStore("texts", () => {
  const summaries = ref<TextSummaryRow[]>([]);
  const activeText = ref<TextContent | null>(null);
  const loading = ref(false);
  const loadingText = ref(false);
  const searchQuery = ref("");
  const loadedLang = ref<string | null>(null);
  const error = ref<string | null>(null);
  const selectedToken = ref<(TextToken & { lineId?: string }) | null>(null);

  const filteredSummaries = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    if (!q) return summaries.value;
    return summaries.value.filter((s) =>
      [s.id, s.title, s.nameUa, s.nameEn].some((f) =>
        (f || "").toLowerCase().includes(q),
      ),
    );
  });

  async function loadTexts(langCode: string) {
    loading.value = true;
    error.value = null;
    try {
      summaries.value = await listTextMetas(langCode);
      loadedLang.value = langCode;
    } catch (e: any) {
      error.value = e?.message || String(e);
    } finally {
      loading.value = false;
    }
  }

  async function loadText(langCode: string, textId: string) {
    loadingText.value = true;
    error.value = null;
    selectedToken.value = null;
    try {
      activeText.value = await getTextContent(langCode, textId);
    } catch (e: any) {
      error.value = e?.message || String(e);
      activeText.value = null;
    } finally {
      loadingText.value = false;
    }
  }

  function selectToken(token: TextToken, lineId?: string) {
    selectedToken.value = { ...token, lineId };
  }

  function closeText() {
    activeText.value = null;
    selectedToken.value = null;
  }

  return {
    summaries,
    activeText,
    loading,
    loadingText,
    searchQuery,
    filteredSummaries,
    loadedLang,
    error,
    selectedToken,
    loadTexts,
    loadText,
    selectToken,
    closeText,
  };
});

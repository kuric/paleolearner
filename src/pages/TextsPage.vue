<template>
  <q-page class="q-pa-md">
    <!-- Список текстів -->
    <template v-if="!store.activeText">
      <q-input
        v-model="store.searchQuery"
        filled
        dark
        rounded
        :placeholder="t('texts.placeholder')"
        class="q-mb-md"
        clearable
      >
        <template #prepend><q-icon name="search" /></template>
      </q-input>

      <div class="row items-center justify-between q-mb-sm">
        <div class="text-caption text-grey-3">
          {{ t("texts.title").toUpperCase() }} ({{
            store.filteredSummaries.length
          }})
        </div>
      </div>

      <div v-if="store.loading" class="column items-center q-pa-lg">
        <q-spinner color="amber" size="40px" />
      </div>
      <div
        v-else-if="!store.filteredSummaries.length"
        class="text-center text-grey-3 q-pa-lg"
      >
        {{ t("texts.noTexts") }}
      </div>
      <div v-else class="column q-gutter-y-sm">
        <div
          v-for="item in store.filteredSummaries"
          :key="item.id"
          class="glass-card q-pa-md cursor-pointer"
          @click="openText(item.id)"
        >
          <div class="text-weight-bold text-body1">
            {{ loc(item.nameUa, item.nameEn || item.title) }}
          </div>
          <div class="text-caption text-grey-3">
            {{ item.id }}
            <template v-if="item.wordCount">
              · {{ item.wordCount }} {{ t("texts.words") }}</template
            >
            <template v-if="item.lineCount">
              · {{ item.lineCount }} {{ t("texts.lines") }}</template
            >
          </div>
        </div>
      </div>
    </template>

    <!-- Читання тексту -->
    <template v-else>
      <div class="row items-center justify-between q-mb-md">
        <q-btn
          flat
          dense
          icon="arrow_back"
          :label="t('texts.backToList')"
          @click="store.closeText()"
        />
        <q-btn
          flat
          dense
          color="amber"
          :icon="showTranslation ? 'visibility_off' : 'visibility'"
          :label="
            showTranslation
              ? t('texts.hideTranslation')
              : t('texts.showTranslation')
          "
          @click="showTranslation = !showTranslation"
        />
      </div>

      <div class="glass-card q-pa-md q-mb-md">
        <div class="text-h6 text-weight-bold">
          {{ loc(store.activeText.nameUa, store.activeText.nameEn) }}
        </div>
        <div
          v-if="store.activeText.speakerName"
          class="text-caption text-grey-3"
        >
          {{ store.activeText.speakerName }}
        </div>
        <div
          v-if="outline"
          class="text-body2 text-grey-3 q-mt-sm"
          style="white-space: pre-line"
        >
          {{ outline }}
        </div>
      </div>

      <div v-if="store.loadingText" class="column items-center q-pa-lg">
        <q-spinner color="amber" size="40px" />
      </div>

      <div v-else class="column q-gutter-y-md">
        <div
          v-for="line in store.activeText.lines"
          :key="line.id"
          class="glass-card q-pa-md"
        >
          <!-- Токени -->
          <div class="text-body1" style="line-height: 2">
            <template v-for="(tok, i) in line.tokens" :key="i">
              <span
                class="token-chip"
                :class="{
                  'token-selected':
                    store.selectedToken &&
                    store.selectedToken.lineId === line.id &&
                    store.selectedToken.surface === tok.surface &&
                    store.selectedToken.lemma === tok.lemma,
                }"
                @click="store.selectToken(tok, line.id)"
                >{{ tok.surface }}</span
              >{{ " " }}
            </template>
          </div>

          <!-- Переклад рядка -->
          <div v-if="showTranslation" class="text-body2 text-amber-2 q-mt-xs">
            {{ loc(line.translationUkrainian, line.translation) }}
          </div>
        </div>
      </div>
    </template>

    <!-- Нижня шторка з розбором морфеми -->
    <q-dialog v-model="tokenDialog" position="bottom">
      <q-card
        class="bg-deep-purple-10 text-white rounded-borders q-pa-md"
        style="width: 100%"
      >
        <template v-if="store.selectedToken">
          <div class="text-caption text-grey-3 q-mb-xs">
            {{ t("texts.tokens") }}
          </div>
          <div class="text-h6 text-weight-bold">
            {{ store.selectedToken.surface }}
          </div>
          <div class="text-caption text-grey-3 q-mb-sm">
            {{ t("texts.lemma") }}:
            <span class="text-amber-3">{{ store.selectedToken.lemma }}</span>
          </div>
          <div class="row q-gutter-y-xs column">
            <div>
              <span class="text-caption text-grey-3"
                >{{ t("texts.gloss") }}:
              </span>
              <span>{{ store.selectedToken.gloss || "—" }}</span>
            </div>
            <div>
              <span class="text-caption text-grey-3"
                >{{ t("texts.translation") }}:
              </span>
              <span>{{
                loc(store.selectedToken.ukrainian, store.selectedToken.named)
              }}</span>
            </div>
            <div v-if="dictEntry" class="q-mt-sm">
              <span class="text-caption text-grey-3"
                >{{ t("review.dictionary") }}:
              </span>
              <span>{{ loc(dictEntry.ukrainian, dictEntry.translation) }}</span>
            </div>
          </div>
          <q-btn
            flat
            color="amber"
            class="full-width q-mt-md"
            :label="t('common.close')"
            v-close-popup
          />
        </template>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useTextsStore } from "src/stores/useTextsStore";
import { useLexiconStore } from "src/stores/useLexiconStore";
import { useAppStore } from "src/stores/useAppStore";

const store = useTextsStore();
const lex = useLexiconStore();
const app = useAppStore();
const { t, locale } = useI18n();

const showTranslation = ref(false);
const tokenDialog = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === "uk-UA") return (uk && uk.trim()) || en || uk || "";
  return (en && en.trim()) || uk || en || "";
}

const outline = computed(() => {
  const a = store.activeText;
  if (!a) return "";
  return loc(a.outlineUa, a.outlineEn);
});

const dictEntry = computed(() => {
  const tok = store.selectedToken;
  if (!tok) return null;
  return lex.lookupMorpheme(tok.lemma);
});

async function openText(id: string) {
  showTranslation.value = false;
  await store.loadText(app.activeLang, id);
}

onMounted(async () => {
  await store.loadTexts(app.activeLang);
  if (!lex.dictionary.length)
    await lex.loadLexicon(app.activeLang).catch(() => {});
});

watch(
  () => app.activeLang,
  async (lang) => {
    if (lang && store.loadedLang !== lang) {
      store.closeText();
      await store.loadTexts(lang);
    }
  },
);

watch(
  () => store.selectedToken,
  (tok) => {
    if (tok) tokenDialog.value = true;
  },
);
</script>

<style scoped>
.token-chip {
  display: inline-block;
  padding: 0 3px;
  border-radius: 5px;
  cursor: pointer;
  transition: background 0.15s ease;
}
.token-chip:hover {
  background: rgba(255, 213, 79, 0.25);
}
.token-selected {
  background: rgba(255, 213, 79, 0.4);
  color: #fff;
}
</style>

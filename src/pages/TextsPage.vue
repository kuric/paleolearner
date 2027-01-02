<template>
  <q-page class="q-pa-md">
    <!-- Список текстів -->
    <template v-if="!store.activeText">
      <div class="row items-center justify-between q-mb-md">
        <div>
          <div class="eyebrow">{{ t('texts.title') }}</div>
          <div class="page-title">{{ store.summaries.length }} {{ t('texts.title') }}</div>
        </div>
        <q-btn round flat class="glass-card" icon="person" @click="$router.push('/profile')" />
      </div>

      <q-input
        v-model="store.searchQuery"
        outlined
        dense
        :placeholder="t('texts.placeholder')"
        class="search-field q-mb-md"
        clearable
      >
        <template #prepend><q-icon name="search" color="accent-contrast" /></template>
      </q-input>

      <div class="section-title">
        {{ t('texts.title').toUpperCase() }} ({{ store.filteredSummaries.length }})
      </div>

      <div v-if="store.loading" class="column items-center q-pa-lg">
        <q-spinner color="accent" size="40px" />
      </div>
      <div v-else-if="!store.filteredSummaries.length" class="text-center text-muted q-pa-lg">
        {{ t('texts.noTexts') }}
      </div>
      <div v-else class="q-pb-md">
        <div ref="summariesScrollRef" class="virtual-list">
          <div :style="summariesTotalStyle">
            <div
              v-for="v in summaryVirtualItems"
              :key="String(v.key)"
              :ref="(el) => summariesVirtualizer.measureElement(el as Element | null)"
              :data-index="v.index"
              :style="{ transform: `translateY(${v.start}px)` }"
              class="virtual-row"
            >
              <div
                class="glass-card q-pa-md cursor-pointer card-hover row items-center justify-between"
                @click="openText(store.filteredSummaries[v.index].id)"
              >
                <div style="min-width: 0">
                  <div class="text-weight-bold text-body1">
                    {{
                      loc(
                        store.filteredSummaries[v.index].nameUa,
                        store.filteredSummaries[v.index].nameEn ||
                          store.filteredSummaries[v.index].title,
                      )
                    }}
                  </div>
                  <div class="text-caption text-muted">
                    {{ store.filteredSummaries[v.index].id }}
                    <template v-if="store.filteredSummaries[v.index].wordCount">
                      · {{ store.filteredSummaries[v.index].wordCount }}
                      {{ t('texts.words') }}</template
                    >
                    <template v-if="store.filteredSummaries[v.index].lineCount">
                      · {{ store.filteredSummaries[v.index].lineCount }}
                      {{ t('texts.lines') }}</template
                    >
                  </div>
                </div>
                <q-icon name="chevron_right" color="accent" />
              </div>
            </div>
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
          color="accent"
          :icon="showTranslation ? 'visibility_off' : 'visibility'"
          :label="showTranslation ? t('texts.hideTranslation') : t('texts.showTranslation')"
          @click="showTranslation = !showTranslation"
        />
      </div>

      <div class="glass-card q-pa-md q-mb-md">
        <div class="text-h6 text-weight-bold">
          {{ loc(store.activeText.nameUa, store.activeText.nameEn) }}
        </div>
        <div v-if="store.activeText.speakerName" class="text-caption text-muted">
          {{ store.activeText.speakerName }}
        </div>
        <div v-if="outline" class="text-body2 text-muted q-mt-sm" style="white-space: pre-line">
          {{ outline }}
        </div>
      </div>

      <div v-if="store.loadingText" class="column items-center q-pa-lg">
        <q-spinner color="accent" size="40px" />
      </div>

      <div v-else class="q-pb-md">
        <div ref="linesScrollRef" class="virtual-list">
          <div :style="linesTotalStyle">
            <div
              v-for="v in lineVirtualItems"
              :key="String(v.key)"
              :ref="(el) => linesVirtualizer.measureElement(el as Element | null)"
              :data-index="v.index"
              :style="{ transform: `translateY(${v.start}px)` }"
              class="virtual-row"
            >
              <div class="glass-card q-pa-md">
                <!-- Токени -->
                <div class="text-body1" style="line-height: 2">
                  <template v-for="(tok, i) in store.activeText.lines[v.index].tokens" :key="i">
                    <span
                      class="token-chip"
                      :class="{
                        'token-bound': tok.bound,
                        'token-selected':
                          store.selectedToken &&
                          store.selectedToken.lineId === store.activeText.lines[v.index].id &&
                          store.selectedToken.surface === tok.surface &&
                          store.selectedToken.lemma === tok.lemma,
                      }"
                      @click="store.selectToken(tok, store.activeText.lines[v.index].id)"
                      >{{ tok.surface }}</span>{{ ' ' }}
                  </template>
                </div>

                <!-- Переклад рядка -->
                <div v-if="showTranslation" class="text-body2 text-gold q-mt-xs">
                  {{
                    loc(
                      store.activeText.lines[v.index].translationUkrainian,
                      store.activeText.lines[v.index].translation,
                    )
                  }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Нижня шторка з розбором морфеми -->
    <q-dialog v-model="tokenDialog" position="bottom">
      <q-card class="surface-card rounded-borders q-pa-md" style="width: 100%">
        <template v-if="store.selectedToken">
          <div class="eyebrow q-mb-xs">{{ t('texts.tokens') }}</div>
          <div class="text-h6 text-weight-bold">
            {{ store.selectedToken.surface }}
          </div>
          <div class="text-caption text-muted q-mb-sm">
            {{ t('texts.lemma') }}:
            <span class="text-gold">{{ store.selectedToken.lemma }}</span>
          </div>
          <div class="column q-gutter-y-xs">
            <div>
              <span class="text-caption text-muted">{{ t('texts.gloss') }}: </span>
              <span>{{ store.selectedToken.gloss || '—' }}</span>
            </div>
            <div>
              <span class="text-caption text-muted">{{ t('texts.translation') }}: </span>
              <span>{{ loc(store.selectedToken.ukrainian, store.selectedToken.named) }}</span>
            </div>
            <div v-if="dictEntry" class="q-mt-sm">
              <span class="text-caption text-muted">{{ t('review.dictionary') }}: </span>
              <span>{{ loc(dictEntry.ukrainian, dictEntry.translation) }}</span>
            </div>
          </div>
          <q-btn
            flat
            color="accent"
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
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { useTextsStore } from 'src/stores/useTextsStore';
import { useLexiconStore } from 'src/stores/useLexiconStore';
import { useAppStore } from 'src/stores/useAppStore';

const store = useTextsStore();
const lex = useLexiconStore();
const app = useAppStore();
const { t, locale } = useI18n();

const showTranslation = ref(false);
const tokenDialog = ref(false);

// Віртуальний список текстів (сумарі): стабільна швидкість навіть якщо
// пакет мови матиме сотні текстів.
const summariesScrollRef = ref<HTMLElement | null>(null);
const SUMMARY_H = 92;
const summariesVirtualizer = useVirtualizer(
  computed(() => ({
    count: store.filteredSummaries.length,
    getScrollElement: () => summariesScrollRef.value,
    estimateSize: () => SUMMARY_H,
    getItemKey: (index: number) => store.filteredSummaries[index].id,
    overscan: 6,
  })),
);
const summaryVirtualItems = computed(() => summariesVirtualizer.value.getVirtualItems());
const summariesTotalStyle = computed(() => ({
  height: `${summariesVirtualizer.value.getTotalSize()}px`,
}));

// Віртуальний список ліній тексту (@tanstack/vue-virtual): окремий текст
// має до ~476 ліній — рендеримо тільки видимі, швидше і менше RAM.
// TanStack сам перемірює рядки (measureElement + ResizeObserver), тож LINE_H —
// лише стартова оцінка.
const linesScrollRef = ref<HTMLElement | null>(null);
const LINE_H = 110;
const linesVirtualizer = useVirtualizer(
  computed(() => ({
    count: store.activeText?.lines.length ?? 0,
    getScrollElement: () => linesScrollRef.value,
    estimateSize: () => LINE_H,
    getItemKey: (index: number) => store.activeText?.lines[index]?.id ?? index,
    overscan: 6,
  })),
);

const lineVirtualItems = computed(() => linesVirtualizer.value.getVirtualItems());
const linesTotalStyle = computed(() => ({
  height: `${linesVirtualizer.value.getTotalSize()}px`,
}));

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

const outline = computed(() => {
  const a = store.activeText;
  if (!a) return '';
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
  await nextTick();
  linesVirtualizer.value.scrollToOffset(0);
}

// При згортанні тексту / зміні мови — скрол наверх.
watch(
  () => store.activeText?.id,
  () => {
    linesVirtualizer.value.scrollToOffset(0);
  },
);

onMounted(async () => {
  await store.loadTexts(app.activeLang);
  if (!lex.dictionary.length) await lex.loadLexicon(app.activeLang).catch(() => {});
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

// При зміні пошуку — скрол списку текстів наверх.
watch(
  () => store.searchQuery,
  () => {
    summariesVirtualizer.value.scrollToOffset(0);
  },
);
</script>

<style scoped>
.virtual-list {
  position: relative;
  height: 60vh;
  overflow-y: auto;
  contain: strict;
}
.virtual-row {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  padding-bottom: 10px;
  box-sizing: border-box;
  will-change: transform;
}
</style>

<template>
  <q-page class="q-pa-md">
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="eyebrow">{{ t('review.title') }}</div>
        <div class="page-title">{{ store.lexicon.length }} {{ t('common.words') }}</div>
      </div>
      <q-btn round flat class="glass-card" icon="person" @click="$router.push('/profile')" />
    </div>

    <q-input
      v-model="store.searchQuery"
      outlined
      dense
      :placeholder="t('review.placeholder')"
      class="search-field q-mb-md"
      clearable
    >
      <template #prepend><q-icon name="search" color="accent-contrast" /></template>
    </q-input>

    <!-- Перемикач Лексикон / Словник морфем -->
    <q-btn-toggle
      v-model="tab"
      spread
      no-caps
      toggle-color="accent"
      color="transparent"
      class="glass-card q-mb-md q-pa-xs"
      :options="[
        {
          label: `${t('review.lexicon')} (${store.lexicon.length})`,
          value: 'lexicon',
        },
        {
          label: `${t('review.dictionary')} (${store.dictionary.length})`,
          value: 'dictionary',
        },
      ]"
    />

    <template v-if="tab === 'lexicon'">
      <!-- Блок «Збережено» -->
      <div
        class="glass-card q-pa-md q-mb-md row items-center justify-between cursor-pointer card-hover"
        @click="store.onlyBookmarked = !store.onlyBookmarked"
      >
        <div class="row items-center q-gutter-x-sm">
          <q-icon name="bookmark" :color="store.onlyBookmarked ? 'gold' : 'grey-4'" size="24px" />
          <span class="text-weight-bold">{{ t('review.saved') }}</span>
        </div>
        <q-badge color="accent" :label="store.bookmarkedCount" />
      </div>

      <div class="row items-center justify-between q-mb-sm">
        <div class="section-title q-mb-none" style="margin-bottom: 0">
          {{
            store.onlyBookmarked
              ? t('review.saved').toUpperCase()
              : t('review.allTerms').toUpperCase()
          }}
          ({{ store.filteredEntries.length }})
        </div>
        <q-btn
          flat
          dense
          color="accent"
          icon-right="play_arrow"
          :label="t('review.playAll')"
          :disable="!hasAudio"
          @click="playAll"
        />
      </div>

      <div v-if="store.loading" class="column items-center q-pa-lg">
        <q-spinner color="accent" size="40px" />
      </div>

      <div v-else-if="!store.filteredEntries.length" class="text-center text-muted q-pa-lg">
        {{ t('review.noResults') }}
      </div>

      <div v-else class="q-pb-md">
        <div ref="lexScrollRef" class="virtual-list">
          <div :style="lexTotalStyle">
            <div
              v-for="v in lexVirtualItems"
              :key="String(v.key)"
              :ref="(el) => lexVirtualizer.measureElement(el as Element | null)"
              :data-index="v.index"
              :style="{ transform: `translateY(${v.start}px)` }"
              class="virtual-row"
            >
              <div class="glass-card q-pa-md row items-center justify-between no-wrap card-hover">
                <img
                  v-if="wordImage(store.filteredEntries[v.index].lemma)"
                  :src="wordImage(store.filteredEntries[v.index].lemma)!"
                  :alt="store.filteredEntries[v.index].lemma"
                  loading="lazy"
                  class="word-thumb q-mr-sm"
                />
                <div class="q-pr-sm" style="min-width: 0; flex: 1 1 auto; overflow-wrap: anywhere">
                  <div class="row items-baseline q-gutter-x-xs">
                    <span class="text-weight-bold text-body1" style="overflow-wrap: anywhere">{{
                      store.filteredEntries[v.index].lemma
                    }}</span>
                    <span v-if="store.filteredEntries[v.index].pos" class="text-caption text-gold">
                      {{ store.filteredEntries[v.index].pos }}
                    </span>
                  </div>
                  <div class="text-body2 text-muted">
                    {{ store.filteredEntries[v.index].translation }}
                  </div>
                  <div
                    v-if="store.filteredEntries[v.index].altTranslation"
                    class="text-caption text-dim"
                  >
                    {{ store.filteredEntries[v.index].altTranslation }}
                  </div>
                  <div v-if="store.filteredEntries[v.index].gloss" class="text-caption text-gold">
                    gloss: {{ store.filteredEntries[v.index].gloss }}
                  </div>
                </div>
                <div class="row no-wrap q-gutter-x-xs">
                  <q-btn
                    round
                    flat
                    icon="volume_up"
                    :disable="!hasAudio"
                    @click="playSingle(store.filteredEntries[v.index].key)"
                  />
                  <q-btn
                    round
                    flat
                    :icon="
                      store.filteredEntries[v.index].isBookmarked ? 'bookmark' : 'bookmark_border'
                    "
                    :color="store.filteredEntries[v.index].isBookmarked ? 'gold' : 'grey'"
                    @click="store.toggleBookmark(store.filteredEntries[v.index].key)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div v-if="!filteredDictionary.length" class="text-center text-muted q-pa-lg">
        {{ t('review.noResults') }}
      </div>
      <div v-else class="q-pb-md">
        <div ref="dictScrollRef" class="virtual-list">
          <div :style="dictTotalStyle">
            <div
              v-for="v in dictVirtualItems"
              :key="String(v.key)"
              :ref="(el) => dictVirtualizer.measureElement(el as Element | null)"
              :data-index="v.index"
              :style="{ transform: `translateY(${v.start}px)` }"
              class="virtual-row"
            >
              <div class="glass-card q-pa-md row items-center no-wrap">
                <img
                  v-if="wordImage(filteredDictionary[v.index].transliteration)"
                  :src="wordImage(filteredDictionary[v.index].transliteration)!"
                  :alt="filteredDictionary[v.index].transliteration"
                  loading="lazy"
                  class="word-thumb q-mr-sm"
                />
                <div style="min-width: 0; flex: 1 1 auto">
                  <div class="row items-baseline q-gutter-x-xs">
                    <span class="text-weight-bold">
                      {{ filteredDictionary[v.index].transliteration }}
                    </span>
                    <span v-if="filteredDictionary[v.index].grammar" class="text-caption text-gold">
                      {{ filteredDictionary[v.index].grammar }}
                    </span>
                  </div>
                  <div class="text-body2 text-muted">
                    {{
                      loc(
                        filteredDictionary[v.index].ukrainian,
                        filteredDictionary[v.index].translation,
                      )
                    }}
                  </div>
                  <div v-if="filteredDictionary[v.index].ipa" class="text-caption text-dim">
                    IPA: {{ filteredDictionary[v.index].ipa }}
                  </div>
                </div>
                <q-btn
                  round
                  flat
                  icon="volume_up"
                  :disable="!hasAudio"
                  @click="playSingle(filteredDictionary[v.index].transliteration)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { useLexiconStore } from 'src/stores/useLexiconStore';
import { useAppStore } from 'src/stores/useAppStore';
import { usePhraseAudio } from 'src/composables/usePhraseAudio';
import { imageForLemma } from 'src/components/lesson/assetRegistry';

const store = useLexiconStore();
const app = useAppStore();
const { t, locale } = useI18n();
// Голос із audio_clips: opus-файли лежать в embedded-асетах (audio/), а не старі .ogg
const { speak } = usePhraseAudio();

const tab = ref<'lexicon' | 'dictionary'>('lexicon');
// Аудіо в пакеті є (opus винесені з БД у файли) — кнопки активні
const hasAudio = ref(true);
const playing = ref(false);

// Віртуальні списки (@tanstack/vue-virtual): 3525+ записів словника без
// рендера всіх DOM-вузлів — швидкий скрол на мобільних і менше RAM.
const lexScrollRef = ref<HTMLElement | null>(null);
const dictScrollRef = ref<HTMLElement | null>(null);

// Приблизна висота рядка (картка + gap). TanStack сам перемірює рядки
// через measureElement + ResizeObserver, тож estimate — лише стартове значення.
const ROW_H_LEX = 96;
const ROW_H_DICT = 88;

const lexVirtualizer = useVirtualizer(
  computed(() => ({
    count: store.filteredEntries.length,
    getScrollElement: () => lexScrollRef.value,
    estimateSize: () => ROW_H_LEX,
    getItemKey: (index: number) => store.filteredEntries[index].key,
    overscan: 8,
  })),
);
const filteredDictionary = computed(() => {
  const q = store.searchQuery.trim().toLowerCase();
  if (!q) return store.dictionary;
  return store.dictionary.filter((d) =>
    [d.transliteration, d.ukrainian, d.translation, d.meaningEn, d.meaningUa, d.grammar]
      .filter(Boolean)
      .some((f) => String(f).toLowerCase().includes(q)),
  );
});
const dictVirtualizer = useVirtualizer(
  computed(() => ({
    count: filteredDictionary.value.length,
    getScrollElement: () => dictScrollRef.value,
    estimateSize: () => ROW_H_DICT,
    getItemKey: (index: number) => index,
    overscan: 8,
  })),
);

const lexVirtualItems = computed(() => lexVirtualizer.value.getVirtualItems());
const dictVirtualItems = computed(() => dictVirtualizer.value.getVirtualItems());
const lexTotalStyle = computed(() => ({ height: `${lexVirtualizer.value.getTotalSize()}px` }));
const dictTotalStyle = computed(() => ({ height: `${dictVirtualizer.value.getTotalSize()}px` }));

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

function wordImage(lemma: string): string | null {
  return imageForLemma(lemma);
}

function playSingle(lemma: string) {
  if (!hasAudio.value) return;
  void speak(lemma).catch(() => {});
}

let stopFlag = false;
async function playAll() {
  if (!hasAudio.value || playing.value) return;
  playing.value = true;
  stopFlag = false;
  for (const term of store.filteredEntries) {
    if (stopFlag) break;
    await speak(term.key).catch(() => {});
    await new Promise((r) => setTimeout(r, 900));
  }
  playing.value = false;
}

onMounted(async () => {
  await store.loadLexicon(app.activeLang);
});

watch(
  () => app.activeLang,
  async (lang) => {
    if (lang && store.loadedLang !== lang) await store.loadLexicon(lang);
  },
);

// Після зміни фільтра / таба — скрол наверх (інакше залишається стара позиція).
watch(
  () => store.searchQuery,
  () => {
    lexVirtualizer.value.scrollToOffset(0);
    dictVirtualizer.value.scrollToOffset(0);
  },
);
watch(tab, () => {
  lexVirtualizer.value.scrollToOffset(0);
  dictVirtualizer.value.scrollToOffset(0);
});
</script>

<style scoped>
.word-thumb {
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  object-fit: contain;
  border-radius: 10px;
}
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
  padding-bottom: 8px;
  box-sizing: border-box;
  will-change: transform;
}
</style>

<template>
  <q-page class="q-pa-md">
    <q-input
      v-model="store.searchQuery"
      filled
      dark
      rounded
      :placeholder="t('review.placeholder')"
      class="q-mb-md"
      clearable
    >
      <template #prepend><q-icon name="search" /></template>
    </q-input>

    <!-- Перемикач Лексикон / Словник морфем -->
    <q-btn-toggle
      v-model="tab"
      spread
      no-caps
      toggle-color="deep-purple-5"
      color="transparent"
      class="glass-card q-mb-md"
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
        class="glass-card q-pa-md q-mb-md row items-center justify-between cursor-pointer"
        @click="store.onlyBookmarked = !store.onlyBookmarked"
      >
        <div class="row items-center q-gutter-x-sm">
          <q-icon
            name="bookmark"
            :color="store.onlyBookmarked ? 'amber' : 'grey-4'"
            size="24px"
          />
          <span class="text-weight-bold">{{ t("review.saved") }}</span>
        </div>
        <q-badge color="deep-purple-5" :label="store.bookmarkedCount" />
      </div>

      <div class="row items-center justify-between q-mb-sm">
        <div class="text-caption text-grey-3">
          {{
            store.onlyBookmarked
              ? t("review.saved").toUpperCase()
              : t("review.allTerms").toUpperCase()
          }}
          ({{ store.filteredEntries.length }})
        </div>
        <q-btn
          flat
          dense
          color="amber"
          icon-right="play_arrow"
          :label="t('review.playAll')"
          :disable="!hasAudio"
          @click="playAll"
        />
      </div>

      <div v-if="store.loading" class="column items-center q-pa-lg">
        <q-spinner color="amber" size="40px" />
      </div>

      <div
        v-else-if="!store.filteredEntries.length"
        class="text-center text-grey-3 q-pa-lg"
      >
        {{ t("review.noResults") }}
      </div>

      <div v-else class="column q-gutter-y-sm">
        <div
          v-for="term in store.filteredEntries"
          :key="term.key"
          class="glass-card q-pa-md row items-center justify-between"
        >
          <div class="q-pr-sm" style="min-width: 0">
            <div class="row items-baseline q-gutter-x-xs">
              <span class="text-weight-bold text-body1">{{ term.lemma }}</span>
              <span v-if="term.pos" class="text-caption text-amber-3">{{
                term.pos
              }}</span>
            </div>
            <div class="text-body2 text-grey-3">{{ term.translation }}</div>
            <div v-if="term.altTranslation" class="text-caption text-grey-4">
              {{ term.altTranslation }}
            </div>
            <div v-if="term.gloss" class="text-caption text-amber-3">
              gloss: {{ term.gloss }}
            </div>
          </div>
          <div class="row q-gutter-x-xs">
            <q-btn
              round
              flat
              icon="volume_up"
              :disable="!hasAudio"
              @click="playSingle(term.key)"
            />
            <q-btn
              round
              flat
              :icon="term.isBookmarked ? 'bookmark' : 'bookmark_border'"
              :color="term.isBookmarked ? 'amber' : 'white'"
              @click="store.toggleBookmark(term.key)"
            />
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div
        v-if="!filteredDictionary.length"
        class="text-center text-grey-3 q-pa-lg"
      >
        {{ t("review.noResults") }}
      </div>
      <div v-else class="column q-gutter-y-sm">
        <div
          v-for="(entry, i) in filteredDictionary"
          :key="i"
          class="glass-card q-pa-md"
        >
          <div class="row items-baseline q-gutter-x-xs">
            <span class="text-weight-bold">{{ entry.transliteration }}</span>
            <span v-if="entry.grammar" class="text-caption text-amber-3">{{
              entry.grammar
            }}</span>
          </div>
          <div class="text-body2 text-grey-3">
            {{ loc(entry.ukrainian, entry.translation) }}
          </div>
          <div v-if="entry.ipa" class="text-caption text-grey-4">
            IPA: {{ entry.ipa }}
          </div>
        </div>
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useLexiconStore } from "src/stores/useLexiconStore";
import { useAppStore } from "src/stores/useAppStore";
import { useMedia } from "src/composables/useMedia";

const store = useLexiconStore();
const app = useAppStore();
const { t, locale } = useI18n();
const { playPackAudio } = useMedia();

const tab = ref<"lexicon" | "dictionary">("lexicon");
const hasAudio = ref(false);
const playing = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === "uk-UA") return (uk && uk.trim()) || en || uk || "";
  return (en && en.trim()) || uk || en || "";
}

const filteredDictionary = computed(() => {
  const q = store.searchQuery.trim().toLowerCase();
  if (!q) return store.dictionary;
  return store.dictionary.filter((d) =>
    [
      d.transliteration,
      d.ukrainian,
      d.translation,
      d.meaningEn,
      d.meaningUa,
      d.grammar,
    ]
      .filter(Boolean)
      .some((f) => String(f).toLowerCase().includes(q)),
  );
});

// Аудіо в пакеті айну відсутнє (папка audio порожня) — кнопки дизейблимо, але логіка готова
function detectAudio(): boolean {
  return false;
}

function playSingle(_lemma: string) {
  if (!hasAudio.value) return;
  void playPackAudio(app.activeLang, `audio/${_lemma}.ogg`, true);
}

let stopFlag = false;
async function playAll() {
  if (!hasAudio.value || playing.value) return;
  playing.value = true;
  stopFlag = false;
  for (const term of store.filteredEntries) {
    if (stopFlag) break;
    await playPackAudio(app.activeLang, `audio/${term.key}.ogg`, true);
    await new Promise((r) => setTimeout(r, 900));
  }
  playing.value = false;
}

onMounted(async () => {
  hasAudio.value = detectAudio();
  await store.loadLexicon(app.activeLang);
});

watch(
  () => app.activeLang,
  async (lang) => {
    if (lang && store.loadedLang !== lang) await store.loadLexicon(lang);
  },
);
</script>

<template>
  <div class="column items-center q-pa-md q-gutter-y-md full-width">
    <div class="text-h4 pop">🎉</div>
    <div class="text-h5 text-weight-bold">{{ t('lesson.result') }}</div>

    <!-- Зірки -->
    <div class="row q-gutter-x-sm">
      <q-icon
        v-for="i in 3"
        :key="i"
        :name="i <= stars ? 'star' : 'star_border'"
        class="star-pop"
        :color="i <= stars ? 'gold' : 'grey'"
      />
    </div>
    <div class="text-caption text-muted">{{ t('lesson.starsEarned') }}: {{ stars }}/3</div>

    <!-- XP -->
    <div class="glass-card q-pa-md row items-center q-gutter-x-sm">
      <q-icon name="military_tech" color="accent" size="32px" />
      <span class="text-h6 text-weight-bold">+{{ xp }} {{ t('lesson.xpEarned') }}</span>
    </div>

    <!-- Вивчені слова -->
    <div v-if="learnedWords.length" class="glass-card q-pa-md full-width" style="max-width: 440px">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="auto_stories" color="accent" />
        {{ t('lesson.learnedWords') }} ({{ learnedWords.length }})
      </div>
      <div ref="wordsScrollRef" class="virtual-list summary-words">
        <div :style="wordsTotalStyle">
          <div
            v-for="v in wordVirtualItems"
            :key="String(v.key)"
            :ref="(el) => wordsVirtualizer.measureElement(el as Element | null)"
            :data-index="v.index"
            :style="{ transform: `translateY(${v.start}px)` }"
            class="virtual-row"
          >
            <div class="summary-word">
              <div class="row items-center no-wrap" style="min-width: 0">
                <img
                  v-if="wordImage(learnedWords[v.index].ainu)"
                  :src="wordImage(learnedWords[v.index].ainu)!"
                  :alt="learnedWords[v.index].ainu"
                  loading="lazy"
                  class="summary-word__thumb q-mr-sm"
                />
                <div>
                  <div class="summary-word__ainu">{{ learnedWords[v.index].ainu }}</div>
                  <div v-if="learnedWords[v.index].kana" class="text-caption text-dim">
                    {{ learnedWords[v.index].kana }}
                  </div>
                </div>
              </div>
              <div class="summary-word__tr text-right" style="max-width: 55%">
                {{ learnedWords[v.index].translation }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="row q-gutter-x-sm q-pb-md">
      <q-btn class="btn-green q-px-lg" rounded :label="t('lesson.finish')" @click="$emit('done')" />
      <q-btn
        class="btn-ghost q-px-lg"
        rounded
        :label="t('lesson.restart')"
        @click="$emit('restart')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { imageForLemma } from 'src/components/lesson/assetRegistry';

const props = withDefaults(
  defineProps<{
    stars: number;
    xp?: number;
    learnedWords?: { ainu: string; kana?: string; translation: string }[];
  }>(),
  { learnedWords: () => [] },
);
defineEmits(['done', 'restart']);
const { t } = useI18n();

// Віртуальний список вивчених слів (в уроці — десятки термінів).
const wordsScrollRef = ref<HTMLElement | null>(null);
const WORD_H = 58;
const wordsVirtualizer = useVirtualizer(
  computed(() => ({
    count: props.learnedWords.length,
    getScrollElement: () => wordsScrollRef.value,
    estimateSize: () => WORD_H,
    getItemKey: (index: number) => index,
    overscan: 6,
  })),
);
const wordVirtualItems = computed(() => wordsVirtualizer.value.getVirtualItems());
const wordsTotalStyle = computed(() => ({
  height: `${wordsVirtualizer.value.getTotalSize()}px`,
}));

function wordImage(lemma: string): string | null {
  return imageForLemma(lemma);
}
</script>

<style scoped>
.summary-word__thumb {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  object-fit: contain;
  border-radius: 8px;
}
.virtual-list {
  position: relative;
  overflow-y: auto;
  contain: strict;
}
.summary-words {
  max-height: 40vh;
}
.virtual-row {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  box-sizing: border-box;
  will-change: transform;
}
</style>

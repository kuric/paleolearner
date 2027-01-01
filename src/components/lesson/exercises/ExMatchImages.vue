<template>
  <div class="column items-center q-pa-md full-height justify-between">
    <div class="full-width">
      <div class="text-caption text-muted text-center q-mb-sm">
        {{ t('lesson.chooseTranslation') }}
      </div>

      <!-- Сітка карток 2x2 -->
      <div class="row q-col-gutter-md justify-center" style="max-width: 440px; margin: 0 auto">
        <div v-for="(card, i) in cards" :key="i" class="col-6">
          <div
            class="glass-card column items-center q-pa-sm cursor-pointer"
            :class="{
              'word-tile--correct': card.matched,
              'word-tile--wrong': card.wrongShake,
            }"
            @click="handleCardTap(card)"
            @dragover.prevent
            @drop="handleDrop(card)"
          >
            <div
              v-if="!card.imageUrl"
              class="row items-center justify-center rounded-borders"
              style="width: 110px; height: 110px; background: var(--surface-2)"
            >
              <q-icon name="record_voice_over" size="48px" color="accent" />
            </div>
            <q-img
              v-else
              :src="card.imageUrl"
              ratio="1"
              class="rounded-borders"
              style="width: 110px"
            />
            <div class="text-weight-bold q-mt-sm text-body1 text-center">
              {{ card.target_text }}
            </div>
            <div v-if="card.matched" class="text-caption text-white text-center">
              {{ card.translation }}
            </div>
          </div>
        </div>
      </div>

      <!-- Поточний чіп перекладу -->
      <div v-if="currentChip" class="q-mt-md text-center">
        <div
          draggable="true"
          @dragstart="draggedId = currentChip.id"
          class="inline-block bg-accent text-white q-px-lg q-py-sm rounded-borders text-h6 shadow-4 cursor-grab"
        >
          {{ currentChip.translation }}
          <q-icon name="drag_indicator" size="xs" class="q-ml-xs" />
        </div>
      </div>
    </div>

    <q-btn
      v-if="allMatched"
      color="positive"
      class="full-width q-py-md text-weight-bold"
      rounded
      :label="t('common.continue')"
      @click="$emit('completed', true)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMedia } from 'src/composables/useMedia';
import { usePhraseAudio } from 'src/composables/usePhraseAudio';

export interface MatchCardData {
  id: string;
  target_text: string;
  translation: string;
  audio_path?: string;
  image_path?: string;
}

const props = defineProps<{ cardsData: MatchCardData[]; langCode: string }>();
const emit = defineEmits(['completed', 'mistake']);
const { t } = useI18n();
const { getPackAssetUrl } = useMedia();
const { speak } = usePhraseAudio();

const cards = ref(
  props.cardsData.map((c) => ({
    ...c,
    matched: false,
    wrongShake: false,
    imageUrl: '' as string,
  })),
);
void (async () => {
  for (const c of cards.value) {
    if (c.image_path) {
      c.imageUrl = await getPackAssetUrl(props.langCode, c.image_path).catch(() => '');
    }
  }
})();

const remainingQueue = ref([...props.cardsData].sort(() => Math.random() - 0.5));
const draggedId = ref<string | null>(null);
const currentChip = computed(() => remainingQueue.value[0] || null);
const allMatched = computed(() => cards.value.every((c) => c.matched));

function checkMatch(card: (typeof cards.value)[number]) {
  if (!currentChip.value || card.matched) return;
  if (card.id === currentChip.value.id) {
    card.matched = true;
    // Голос — через speak() (шукає в audio_clips за текстом, або бере audio_path)
    if (card.audio_path) {
      void getPackAssetUrl(props.langCode, card.audio_path).then((url) => {
        if (url) new Audio(url).play().catch(() => {});
      });
    } else {
      void speak(card.target_text).catch(() => {});
    }
    remainingQueue.value.shift();
  } else {
    card.wrongShake = true;
    emit('mistake');
    setTimeout(() => (card.wrongShake = false), 500);
  }
}

function handleCardTap(card: (typeof cards.value)[number]) {
  checkMatch(card);
}

function handleDrop(card: (typeof cards.value)[number]) {
  if (draggedId.value === currentChip.value?.id) checkMatch(card);
}
</script>

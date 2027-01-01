<template>
  <div class="exercise-shell">
    <div class="q-pa-md q-mx-auto" style="width: 100%; max-width: 460px">
      <div class="text-caption text-dim text-center q-mb-xs">
        {{ t('lesson.imageWordPrompt') }}
      </div>

      <!-- Слово-запитання -->
      <div class="glass-card q-pa-md text-center q-mb-md">
        <div class="text-h5 text-weight-bold text-gold">{{ ainuWord }}</div>
        <div v-if="transcription" class="text-caption text-dim q-mt-xs">
          {{ transcription }}
        </div>
        <q-btn flat dense round icon="volume_up" color="accent" class="q-ml-xs" @click="play" />
      </div>

      <!-- 2x2 картинок -->
      <div class="row q-col-gutter-sm">
        <div v-for="card in cards" :key="card.key" class="col-6">
          <div
            class="image-choice"
            :class="{
              'image-choice--correct': answered && card.key === correctKey,
              'image-choice--wrong': answered && card.key === chosenKey && card.key !== correctKey,
              shake: answered && card.key === chosenKey && card.key !== correctKey,
            }"
            @click="choose(card.key)"
          >
            <img :src="cardImage(card.key)" :alt="card.ainu" />

            <div v-if="card.translation" class="image-choice__sub">
              {{ card.translation }}
            </div>
            <div v-else class="image-choice__label">{{ card.ainu }}</div>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="answered"
      class="feedback-bar"
      :class="lastCorrect ? 'feedback-bar--correct' : 'feedback-bar--wrong'"
    >
      <div class="row items-center q-gutter-x-sm q-mb-sm">
        <q-icon
          :name="lastCorrect ? 'check_circle' : 'cancel'"
          :color="lastCorrect ? 'green' : 'red'"
          size="28px"
        />
        <span class="text-weight-bold">
          {{ lastCorrect ? t('lesson.correctFeedback') : t('lesson.wrongFeedback') }}
        </span>
      </div>
      <q-btn
        class="full-width q-py-md"
        :class="lastCorrect ? 'btn-green' : 'btn-pink'"
        rounded
        :label="t('common.continue')"
        @click="emit('completed', lastCorrect)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePhraseAudio } from 'src/composables/usePhraseAudio';
import { imageForLemma } from 'src/components/lesson/assetRegistry';

export interface ImageCard {
  key: string;
  ainu: string;
  translation?: string;
}

const props = defineProps<{
  ainuWord: string;
  transcription?: string;
  cards: ImageCard[];
  correctKey: string;
  langCode: string;
  termKey?: string;
}>();
const emit = defineEmits(['completed', 'mistake']);
const { t } = useI18n();
// Голос із audio_clips (mp3-файли, які вже лежать у packs/<lang>/audio/),
// а не застарілий шлях `audio/<слово>.ogg` (таких файлів у пакеті немає —
// звідси й була NotSupportedError: «no supported source was found»).
const { speak } = usePhraseAudio();

const answered = ref(false);
const lastCorrect = ref(false);
const chosenKey = ref<string | null>(null);

function cardImage(key: string): string {
  return imageForLemma(key) || '';
}

function play() {
  void speak(props.ainuWord).catch(() => {});
}

function choose(key: string) {
  if (answered.value) return;
  chosenKey.value = key;
  answered.value = true;
  lastCorrect.value = key === props.correctKey;
  if (!lastCorrect.value) emit('mistake');
}
</script>

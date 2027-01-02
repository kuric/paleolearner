<template>
  <div class="exercise-shell">
    <div class="q-pa-md q-mx-auto" style="width: 100%; max-width: 460px">
      <div class="text-caption text-dim text-center q-mb-xs">
        {{ instruction }}
      </div>

      <!-- Слово/фраза-запитання -->
      <div class="glass-card q-pa-md text-center q-mb-md">
        <div class="text-h5 text-weight-bold" :class="isAinuPrompt ? 'text-gold' : ''">
          {{ exercise.prompt }}
        </div>
      </div>

      <!-- Варіанти відповідей -->
      <div class="column q-gutter-y-sm">
        <div
          v-for="opt in exercise.options"
          :key="opt"
          class="option-card"
          :class="{
            'option-card--correct': answered && opt === exercise.correct,
            'option-card--wrong': answered && opt === chosen && opt !== exercise.correct,
            shake: answered && opt === chosen && opt !== exercise.correct,
          }"
          @click="choose(opt)"
        >
          {{ opt }}
        </div>
      </div>
    </div>

    <!-- Нижній фідбек -->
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
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GeneratedExercise } from 'src/services/ExerciseGenerator';
import { usePhraseAudio } from 'src/composables/usePhraseAudio';

const props = defineProps<{ exercise: GeneratedExercise; langCode: string }>();
const emit = defineEmits(['completed', 'mistake']);
const { t } = useI18n();
// Голос із audio_clips (opus в embedded-асетах `audio/`), а не старий `audio/<слово>.ogg`
const { speak } = usePhraseAudio();

const answered = ref(false);
const lastCorrect = ref(false);
const chosen = ref<string | null>(null);

const isAinuPrompt = computed(() => props.exercise.type === 'translate_choice');
const instruction = computed(() =>
  isAinuPrompt.value ? t('lesson.chooseTranslation') : t('lesson.chooseAinu'),
);

function choose(opt: string) {
  if (answered.value) return;
  chosen.value = opt;
  answered.value = true;
  const ok = opt === props.exercise.correct;
  lastCorrect.value = ok;
  if (ok) {
    const ainuWord = isAinuPrompt.value ? props.exercise.prompt : opt;
    void speak(ainuWord).catch(() => {});
  } else {
    emit('mistake');
  }
}
</script>

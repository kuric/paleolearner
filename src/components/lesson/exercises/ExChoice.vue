<template>
  <div class="column items-center q-pa-md full-height justify-between">
    <div class="full-width">
      <div class="text-caption text-grey-3 text-center q-mb-xs">
        {{ instruction }}
      </div>
      <div class="glass-card q-pa-md text-center q-mb-md">
        <div
          class="text-h5 text-weight-bold"
          :class="isAinuPrompt ? 'text-amber-3' : ''"
        >
          {{ exercise.prompt }}
        </div>
      </div>

      <div
        class="column q-gutter-y-sm"
        style="max-width: 440px; margin: 0 auto"
      >
        <q-btn
          v-for="opt in exercise.options"
          :key="opt"
          unevaluated
          class="full-width q-py-sm text-left"
          :class="btnClass(opt)"
          :color="btnColor(opt)"
          :label="opt"
          no-caps
          @click="choose(opt)"
        />
      </div>

      <div v-if="answered" class="q-mt-md text-center">
        <div v-if="lastCorrect" class="text-positive text-weight-bold">
          {{ t("lesson.correctFeedback") }}
        </div>
        <div v-else class="text-negative text-weight-bold">
          {{ t("lesson.wrongFeedback") }}
        </div>
      </div>
    </div>

    <q-btn
      v-if="answered && lastCorrect"
      color="positive"
      class="full-width q-py-md text-weight-bold"
      rounded
      :label="t('common.continue')"
      @click="$emit('completed', true)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { GeneratedExercise } from "src/services/ExerciseGenerator";
import { useMedia } from "src/composables/useMedia";

const props = defineProps<{ exercise: GeneratedExercise; langCode: string }>();
const emit = defineEmits(["completed", "mistake"]);
const { t } = useI18n();
const { playPackAudio } = useMedia();

const answered = ref(false);
const lastCorrect = ref(false);
const chosen = ref<string | null>(null);

const isAinuPrompt = computed(() => props.exercise.type === "translate_choice");
const instruction = computed(() =>
  isAinuPrompt.value ? t("lesson.chooseTranslation") : t("lesson.chooseAinu"),
);

function btnColor(opt: string): string {
  if (!answered.value) return "deep-purple-5";
  if (opt === props.exercise.correct) return "positive";
  if (opt === chosen.value) return "negative";
  return "deep-purple-5";
}

function btnClass(_opt: string): string {
  return "";
}

function choose(opt: string) {
  if (answered.value) return;
  chosen.value = opt;
  answered.value = true;
  const ok = opt === props.exercise.correct;
  lastCorrect.value = ok;
  if (ok) {
    // озвучка слова айну, якщо є аудіо (пакет може бути без аудіо)
    const ainuWord = isAinuPrompt.value ? props.exercise.prompt : opt;
    void playPackAudio(props.langCode, `audio/${ainuWord}.ogg`, true).catch(
      () => {},
    );
  } else {
    emit("mistake");
  }
}
</script>

<template>
  <div class="column items-center q-pa-md full-height justify-between">
    <div class="full-width">
      <div class="text-caption text-grey-3 text-center q-mb-xs">
        {{ t("lesson.openQuestion") }}
      </div>
      <div class="glass-card q-pa-md text-body1" style="white-space: pre-line">
        {{ exercise.prompt }}
      </div>

      <div v-if="exercise.hint" class="q-mt-sm text-caption text-amber-3">
        <q-icon name="lightbulb" size="16px" /> {{ t("lesson.hint") }}:
        {{ exercise.hint }}
      </div>

      <div
        v-if="showAnswer"
        class="glass-card q-pa-md q-mt-md"
        style="background: rgba(0, 230, 118, 0.15)"
      >
        <div class="text-caption text-grey-3 q-mb-xs">
          {{ t("lesson.correctAnswer") }}
        </div>
        <div class="text-body1 q-mb-xs" style="white-space: pre-line">
          {{ exercise.answer }}
        </div>
        <div
          v-if="exercise.explanation"
          class="text-caption text-grey-3"
          style="white-space: pre-line"
        >
          {{ exercise.explanation }}
        </div>
      </div>
    </div>

    <div class="full-width column q-gutter-y-sm">
      <template v-if="!showAnswer">
        <q-btn
          color="deep-purple-5"
          class="full-width q-py-md text-weight-bold"
          rounded
          :label="t('common.showAnswer')"
          @click="showAnswer = true"
        />
      </template>
      <template v-else>
        <q-btn
          color="positive"
          class="full-width q-py-md text-weight-bold"
          rounded
          :label="t('lesson.selfCorrect')"
          @click="emit('completed', true)"
        />
        <q-btn
          outline
          color="negative"
          class="full-width q-py-md"
          rounded
          :label="t('lesson.selfWrong')"
          @click="selfWrong"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import type { GeneratedExercise } from "src/services/ExerciseGenerator";

defineProps<{ exercise: GeneratedExercise; langCode?: string }>();
const emit = defineEmits(["completed", "mistake"]);
const { t } = useI18n();
const showAnswer = ref(false);

function selfWrong() {
  emit("mistake");
  // Залишаємо учень на вправі, але даємо змогу піти далі (правильна відповідь уже показана)
  emit("completed", false);
}
</script>

<template>
  <div class="exercise-shell">
    <div class="q-pa-md q-mx-auto" style="width: 100%; max-width: 460px; flex: 1">
      <div class="text-caption text-dim text-center q-mb-xs">
        {{ t('lesson.fillBlank') }}
      </div>

      <div class="glass-card q-pa-md text-center q-mb-md text-h6">
        <span v-for="(part, i) in parts" :key="i">
          <span v-if="part === '___'" class="text-amber-3 text-weight-bold">
            {{ answered ? (lastCorrect ? correct : `(${correct})`) : '___' }}
          </span>
          <span v-else>{{ part }}</span>
          <span v-if="i < parts.length - 1"> </span>
        </span>
      </div>

      <div class="row q-gutter-sm justify-center">
        <div
          v-for="opt in options"
          :key="opt"
          class="option-card q-px-md q-py-sm"
          :class="{
            'option-card--correct': answered && opt === correct,
            'option-card--wrong': answered && opt === chosen && opt !== correct,
            shake: answered && opt === chosen && opt !== correct,
          }"
          @click="choose(opt)"
        >
          {{ opt }}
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
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  prompt: string;
  options: string[];
  correct: string;
  sentenceParts?: string[];
}>();
const emit = defineEmits(['completed', 'mistake']);
const { t } = useI18n();

const parts = computed(() => {
  if (props.sentenceParts?.length) return props.sentenceParts;
  return [props.prompt.includes('___') ? props.prompt : `${props.prompt} ___`];
});

const answered = ref(false);
const lastCorrect = ref(false);
const chosen = ref<string | null>(null);

function choose(opt: string) {
  if (answered.value) return;
  chosen.value = opt;
  answered.value = true;
  lastCorrect.value = opt === props.correct;
  if (!lastCorrect.value) emit('mistake');
}
</script>

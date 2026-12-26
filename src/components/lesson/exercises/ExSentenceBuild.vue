<template>
  <div class="exercise-shell">
    <div class="q-pa-md q-mx-auto" style="width: 100%; max-width: 460px; flex: 1">
      <div class="text-caption text-dim text-center q-mb-xs">
        {{ t('lesson.buildSentence') }}
      </div>

      <div class="glass-card q-pa-md text-body1 text-center q-mb-md">
        {{ exercise.prompt }}
      </div>

      <!-- Відповідь, яку збирає учень -->
      <div class="glass-card q-pa-sm q-mb-md" style="min-height: 56px">
        <div v-if="built.length" class="row q-gutter-xs">
          <span v-for="(tok, i) in built" :key="i" class="morpheme-chip" @click="removeToken(i)">
            {{ tok }}
          </span>
        </div>
        <div v-else class="text-caption text-dim text-center q-pa-xs">…</div>
      </div>

      <!-- Доступні слова -->
      <div class="row q-gutter-xs justify-center">
        <span
          v-for="(opt, i) in available"
          :key="`${opt}-${i}`"
          class="morpheme-chip morpheme-chip--bound"
          @click="addToken(i)"
        >
          {{ opt }}
        </span>
      </div>

      <div v-if="answered && !lastCorrect" class="q-mt-md text-center text-caption text-dim">
        {{ t('lesson.correctAnswer') }}: {{ correctText }}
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

    <div v-else class="feedback-bar">
      <q-btn
        class="btn-gold full-width q-py-md"
        rounded
        :label="t('common.check')"
        :disable="built.length === 0"
        @click="check"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GeneratedExercise } from 'src/services/ExerciseGenerator';

const props = defineProps<{ exercise: GeneratedExercise; langCode?: string }>();
const emit = defineEmits(['completed', 'mistake']);
const { t } = useI18n();

const correctTokens = computed<string[]>(() =>
  Array.isArray(props.exercise.correct) ? props.exercise.correct : [],
);
const correctText = computed(() => correctTokens.value.join(' '));

const available = ref<string[]>([...(props.exercise.options || [])]);
const built = ref<string[]>([]);
const answered = ref(false);
const lastCorrect = ref(false);

function addToken(i: number) {
  if (answered.value) return;
  built.value.push(available.value[i]);
  available.value.splice(i, 1);
}

function removeToken(i: number) {
  if (answered.value) return;
  const tok = built.value[i];
  built.value.splice(i, 1);
  available.value.push(tok);
}

function check() {
  if (answered.value) return;
  answered.value = true;
  const ok =
    built.value.length === correctTokens.value.length &&
    built.value.every((tok, i) => tok === correctTokens.value[i]);
  lastCorrect.value = ok;
  if (!ok) emit('mistake');
}
</script>

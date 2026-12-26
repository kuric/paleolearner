<template>
  <div class="column items-center q-pa-md full-height justify-between">
    <div class="full-width">
      <div class="text-caption text-grey-3 text-center q-mb-xs">
        {{ t("lesson.buildSentence") }}
      </div>
      <div class="glass-card q-pa-md text-body1 text-center q-mb-md">
        {{ exercise.prompt }}
      </div>

      <!-- Відповідь, яку збирає учень -->
      <div class="glass-card q-pa-sm q-mb-md" style="min-height: 48px">
        <div v-if="built.length" class="row q-gutter-xs">
          <q-chip
            v-for="(tok, i) in built"
            :key="i"
            removable
            color="deep-purple-5"
            text-color="white"
            @remove="removeToken(i)"
          >
            {{ tok }}
          </q-chip>
        </div>
        <div v-else class="text-caption text-grey-3 text-center q-pa-xs">…</div>
      </div>

      <!-- Доступні слова -->
      <div class="row q-gutter-xs justify-center">
        <q-chip
          v-for="(opt, i) in available"
          :key="`${opt}-${i}`"
          clickable
          color="deep-purple-4"
          text-color="white"
          @click="addToken(i)"
        >
          {{ opt }}
        </q-chip>
      </div>

      <div v-if="answered" class="q-mt-md text-center">
        <div v-if="lastCorrect" class="text-positive text-weight-bold">
          {{ t("lesson.correctFeedback") }}
        </div>
        <div v-else class="text-negative text-weight-bold">
          {{ t("lesson.wrongFeedback") }}
          <div class="text-grey-3 text-caption q-mt-xs">
            {{ t("lesson.correctAnswer") }}: {{ correctText }}
          </div>
        </div>
      </div>
    </div>

    <q-btn
      v-if="!answered"
      color="primary"
      class="full-width q-py-md text-weight-bold"
      rounded
      :label="t('common.check')"
      :disable="built.length === 0"
      @click="check"
    />
    <q-btn
      v-else-if="lastCorrect"
      color="positive"
      class="full-width q-py-md text-weight-bold"
      rounded
      :label="t('common.continue')"
      @click="emit('completed', true)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { GeneratedExercise } from "src/services/ExerciseGenerator";

const props = defineProps<{ exercise: GeneratedExercise; langCode?: string }>();
const emit = defineEmits(["completed", "mistake"]);
const { t } = useI18n();

const correctTokens = computed<string[]>(() =>
  Array.isArray(props.exercise.correct) ? props.exercise.correct : [],
);
const correctText = computed(() => correctTokens.value.join(" "));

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
  if (!ok) emit("mistake");
}
</script>

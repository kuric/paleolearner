<template>
  <div class="column items-center q-pa-md full-height justify-between">
    <div class="full-width">
      <div class="text-caption text-grey-3 text-center q-mb-xs">
        {{ t("lesson.fillBlank") }}
      </div>
      <div class="glass-card q-pa-md text-center q-mb-md text-h6">
        <span v-for="(part, i) in parts" :key="i">
          <span v-if="part === '___'" class="text-amber-3 text-weight-bold">
            {{ answered ? (lastCorrect ? correct : `(${correct})`) : "___" }}
          </span>
          <span v-else>{{ part }}</span>
          <span v-if="i < parts.length - 1"> </span>
        </span>
      </div>
      <div class="row q-gutter-sm justify-center">
        <q-btn
          v-for="opt in options"
          :key="opt"
          :label="opt"
          no-caps
          :color="optColor(opt)"
          :disable="answered && lastCorrect"
          @click="choose(opt)"
        />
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

const props = defineProps<{
  prompt: string;
  options: string[];
  correct: string;
  sentenceParts?: string[];
}>();
const emit = defineEmits(["completed", "mistake"]);
const { t } = useI18n();

const parts = computed(() => {
  if (props.sentenceParts?.length) return props.sentenceParts;
  return [props.prompt.includes("___") ? props.prompt : `${props.prompt} ___`];
});

const answered = ref(false);
const lastCorrect = ref(false);
const chosen = ref<string | null>(null);

function optColor(opt: string): string {
  if (!answered.value) return "deep-purple-5";
  if (opt === props.correct) return "positive";
  if (opt === chosen.value) return "negative";
  return "deep-purple-5";
}

function choose(opt: string) {
  if (answered.value && lastCorrect.value) return;
  chosen.value = opt;
  answered.value = true;
  lastCorrect.value = opt === props.correct;
  if (!lastCorrect.value) emit("mistake");
}
</script>

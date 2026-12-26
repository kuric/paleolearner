<template>
  <div class="column items-center q-pa-md q-gutter-y-md full-width">
    <div class="text-h4">🎉</div>
    <div class="text-h5 text-weight-bold">{{ t("lesson.result") }}</div>

    <!-- Зірки -->
    <div class="row q-gutter-x-sm">
      <q-icon
        v-for="i in 3"
        :key="i"
        :name="i <= stars ? 'star' : 'star_border'"
        size="44px"
        :color="i <= stars ? 'amber' : 'grey-6'"
      />
    </div>
    <div class="text-caption text-grey-3">
      {{ t("lesson.starsEarned") }}: {{ stars }}/3
    </div>

    <!-- XP -->
    <div class="glass-card q-pa-md row items-center q-gutter-x-sm">
      <q-icon name="military_tech" color="amber" size="32px" />
      <span class="text-h6 text-weight-bold"
        >+{{ xp }} {{ t("lesson.xpEarned") }}</span
      >
    </div>

    <!-- Вивчені слова -->
    <div
      v-if="learnedWords.length"
      class="glass-card q-pa-md full-width"
      style="max-width: 440px"
    >
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="auto_stories" color="amber" />
        {{ t("lesson.learnedWords") }} ({{ learnedWords.length }})
      </div>
      <div class="column q-gutter-y-xs">
        <div
          v-for="(w, i) in learnedWords"
          :key="i"
          class="row items-center justify-between"
        >
          <div>
            <span class="text-weight-bold">{{ w.ainu }}</span>
            <span v-if="w.kana" class="text-caption text-grey-3 q-ml-xs">{{
              w.kana
            }}</span>
            <div class="text-body2 text-grey-3">{{ w.translation }}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="row q-gutter-x-sm">
      <q-btn
        color="positive"
        rounded
        class="q-px-lg"
        :label="t('lesson.finish')"
        @click="$emit('done')"
      />
      <q-btn
        outline
        color="white"
        rounded
        :label="t('lesson.restart')"
        @click="$emit('restart')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

defineProps<{
  stars: number;
  xp?: number;
  learnedWords?: { ainu: string; kana?: string; translation: string }[];
}>();
defineEmits(["done", "restart"]);
const { t } = useI18n();
</script>

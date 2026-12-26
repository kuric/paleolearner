<template>
  <div v-if="lesson" class="q-pa-md column q-gutter-y-md">
    <!-- Заголовок уроку -->
    <div class="glass-card q-pa-md">
      <div class="row items-center q-gutter-x-sm q-mb-xs">
        <q-badge color="deep-purple-4">{{ lesson.level }}</q-badge>
        <span v-if="lesson.estimatedMinutes" class="text-caption text-grey-3">
          <q-icon name="schedule" size="14px" /> {{ lesson.estimatedMinutes }}
          {{ t("common.minutes") }}
        </span>
      </div>
      <div class="text-h5 text-weight-bold">
        {{ loc(lesson.titleUk, lesson.title) }}
      </div>
      <div v-if="lesson.ainuTitle" class="text-subtitle1 text-amber-3 q-mt-xs">
        {{ lesson.ainuTitle }}
      </div>
      <div v-if="lesson.ainuKana" class="text-caption text-grey-3">
        {{ lesson.ainuKana }}
      </div>
      <div
        v-if="lesson.subtitle || lesson.subtitleUk"
        class="text-body2 text-grey-3 q-mt-xs"
      >
        {{ loc(lesson.subtitleUk, lesson.subtitle) }}
      </div>
      <div class="text-body1 q-mt-sm">
        {{ loc(lesson.summaryUk, lesson.summary) }}
      </div>
    </div>

    <!-- Цілі уроку -->
    <div v-if="objectives.length" class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="flag" color="amber" /> {{ t("lesson.objectives") }}
      </div>
      <ul class="q-pl-md q-my-none">
        <li v-for="(o, i) in objectives" :key="i" class="text-body2 q-mb-xs">
          {{ o }}
        </li>
      </ul>
    </div>

    <!-- Секції теорії -->
    <div
      v-for="sec in lesson.sections || []"
      :key="sec.id"
      class="glass-card q-pa-md"
    >
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ loc(sec.headingUk, sec.heading) }}
      </div>
      <p
        v-for="(p, i) in paragraphsOf(sec)"
        :key="i"
        class="text-body2"
        style="white-space: pre-line"
      >
        {{ p }}
      </p>

      <!-- Таблиця -->
      <div v-if="sec.table" class="q-my-md">
        <div
          v-if="sec.table.caption || sec.table.captionUk"
          class="text-caption text-grey-3 q-mb-xs"
        >
          {{ loc(sec.table.captionUk, sec.table.caption) }}
        </div>
        <table class="theory-table full-width">
          <thead>
            <tr>
              <th v-for="(h, i) in headersOf(sec)" :key="i">{{ h }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, ri) in rowsOf(sec)" :key="ri">
              <td v-for="(cell, ci) in row" :key="ci">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Приклади -->
      <div v-if="sec.examples?.length" class="q-mt-md">
        <div class="text-caption text-grey-3 q-mb-xs">
          {{ t("lesson.examples") }}
        </div>
        <div
          v-for="(ex, i) in sec.examples"
          :key="i"
          class="glass-card q-pa-sm q-mb-xs"
          style="background: rgba(255, 255, 255, 0.07)"
        >
          <div>
            <span class="text-weight-bold">{{ ex.ainu }}</span>
            <span v-if="ex.kana" class="text-grey-3 q-ml-sm">{{
              ex.kana
            }}</span>
            <span v-if="ex.gloss" class="text-amber-3 q-ml-sm"
              >— {{ ex.gloss }}</span
            >
          </div>
          <div class="text-body2">{{ loc(ex.englishUk, ex.english) }}</div>
          <div
            v-if="ex.note || ex.noteUk"
            class="text-caption text-grey-3 q-mt-xs"
          >
            {{ loc(ex.noteUk, ex.note) }}
          </div>
        </div>
      </div>
    </div>

    <!-- Ключові слова -->
    <div v-if="lesson.vocabulary?.length" class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="translate" color="amber" /> {{ t("lesson.keyWords") }}
      </div>
      <div class="row q-col-gutter-sm">
        <div
          v-for="(v, i) in lesson.vocabulary"
          :key="i"
          class="col-12 col-sm-6"
        >
          <div
            class="glass-card q-pa-sm"
            style="background: rgba(255, 255, 255, 0.07)"
          >
            <div class="row items-baseline q-gutter-x-xs">
              <span class="text-weight-bold">{{ v.ainu }}</span>
              <span v-if="v.kana" class="text-caption text-grey-3">{{
                v.kana
              }}</span>
              <span v-if="v.pos" class="text-caption text-amber-3">{{
                v.pos
              }}</span>
            </div>
            <div class="text-body2">{{ loc(v.meaningUk, v.meaning) }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Культурна нотатка -->
    <div v-if="lesson.culturalNote" class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="auto_stories" color="amber" />
        {{ t("lesson.culturalNote") }}
      </div>
      <div class="text-weight-bold q-mb-xs">
        {{ loc(lesson.culturalNote.titleUk, lesson.culturalNote.title) }}
      </div>
      <div class="text-body2" style="white-space: pre-line">
        {{ loc(lesson.culturalNote.textUk, lesson.culturalNote.text) }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { LessonContent, LessonSection } from "src/types/models";

const props = defineProps<{ lesson: LessonContent | null }>();
const { t, locale } = useI18n();

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === "uk-UA") return (uk && uk.trim()) || en || uk || "";
  return (en && en.trim()) || uk || en || "";
}

const objectives = computed(() => {
  const l = props.lesson;
  if (!l) return [];
  const uk = l.objectivesUk || [];
  const en = l.objectives || [];
  return locale.value === "uk-UA" ? (uk.length ? uk : en) : en.length ? en : uk;
});

function paragraphsOf(sec: LessonSection): string[] {
  const uk = sec.paragraphsUk || [];
  const en = sec.paragraphs || [];
  return locale.value === "uk-UA" ? (uk.length ? uk : en) : en.length ? en : uk;
}

function headersOf(sec: LessonSection): string[] {
  const t2 = sec.table;
  if (!t2) return [];
  const uk = t2.headersUk || [];
  const en = t2.headers || [];
  return locale.value === "uk-UA" ? (uk.length ? uk : en) : en.length ? en : uk;
}

function rowsOf(sec: LessonSection): string[][] {
  const t2 = sec.table;
  if (!t2) return [];
  const uk = t2.rowsUk || [];
  const en = t2.rows || [];
  return locale.value === "uk-UA" ? (uk.length ? uk : en) : en.length ? en : uk;
}
</script>

<style scoped>
.theory-table {
  border-collapse: collapse;
  font-size: 0.85rem;
}
.theory-table th,
.theory-table td {
  border: 1px solid rgba(255, 255, 255, 0.2);
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
}
.theory-table th {
  background: rgba(255, 255, 255, 0.1);
}
</style>

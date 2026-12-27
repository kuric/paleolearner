<template>
  <div v-if="lesson" class="q-pa-md column q-gutter-y-md theory-section">
    <!-- Заголовок уроку -->
    <div class="glass-card q-pa-md">
      <div class="row items-center q-gutter-x-sm q-mb-xs">
        <q-badge color="accent">{{ lesson.level }}</q-badge>
        <span v-if="lesson.estimatedMinutes" class="text-caption text-muted">
          <q-icon name="schedule" size="14px" /> {{ lesson.estimatedMinutes }}
          {{ t('common.minutes') }}
        </span>
      </div>
      <div class="text-h5 text-weight-bold">
        {{ loc(lesson.titleUk, lesson.title) }}
      </div>
      <div v-if="lesson.ainuTitle" class="text-subtitle1 text-gold q-mt-xs">
        {{ lesson.ainuTitle }}
      </div>
      <div v-if="lesson.ainuKana" class="text-caption text-muted">
        {{ lesson.ainuKana }}
      </div>
      <div v-if="lesson.subtitle || lesson.subtitleUk" class="text-body2 text-muted q-mt-xs">
        {{ loc(lesson.subtitleUk, lesson.subtitle) }}
      </div>
      <div class="text-body1 q-mt-sm">
        {{ loc(lesson.summaryUk, lesson.summary) }}
      </div>
    </div>

    <!-- Цілі уроку -->
    <div v-if="objectives.length" class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="flag" color="accent" /> {{ t('lesson.objectives') }}
      </div>
      <ul class="q-pl-md q-my-none">
        <li v-for="(o, i) in objectives" :key="i" class="text-body2 q-mb-xs">
          {{ o }}
        </li>
      </ul>
    </div>

    <!-- Секції теорії -->
    <div v-for="sec in lesson.sections || []" :key="sec.id" class="glass-card q-pa-md">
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
          class="text-caption text-muted q-mb-xs"
        >
          {{ loc(sec.table.captionUk, sec.table.caption) }}
        </div>
        <div class="theory-table-wrap">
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
      </div>

      <!-- Приклади -->
      <div v-if="sec.examples?.length" class="q-mt-md">
        <div class="text-caption text-muted q-mb-xs">
          {{ t('lesson.examples') }}
        </div>
        <div
          v-for="(ex, i) in sec.examples"
          :key="i"
          class="glass-card q-pa-sm q-mb-xs"
          style="background: var(--surface-2)"
        >
          <div>
            <span class="text-weight-bold">{{ ex.ainu }}</span>
            <span v-if="ex.kana" class="text-muted q-ml-sm">{{ ex.kana }}</span>
            <span v-if="ex.gloss" class="text-gold q-ml-sm">— {{ ex.gloss }}</span>
          </div>
          <div class="text-body2">{{ loc(ex.englishUk, ex.english) }}</div>
          <div v-if="ex.note || ex.noteUk" class="text-caption text-muted q-mt-xs">
            {{ loc(ex.noteUk, ex.note) }}
          </div>
        </div>
      </div>
    </div>

    <!-- Ключові слова -->
    <div v-if="lesson.vocabulary?.length" class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="translate" color="accent" /> {{ t('lesson.keyWords') }}
      </div>
      <div class="row q-col-gutter-sm">
        <div v-for="(v, i) in lesson.vocabulary" :key="i" class="col-12 col-sm-6">
          <div
            class="glass-card q-pa-sm row items-center no-wrap"
            style="background: var(--surface-2)"
          >
            <img
              v-if="wordImage(v.ainu)"
              :src="wordImage(v.ainu)!"
              :alt="v.ainu"
              loading="lazy"
              class="theory-word-thumb q-mr-sm"
            />
            <div style="min-width: 0; flex: 1 1 auto">
              <div class="row items-baseline q-gutter-x-xs">
                <span class="text-weight-bold">{{ v.ainu }}</span>
                <span v-if="v.kana" class="text-caption text-muted">{{ v.kana }}</span>
                <span v-if="v.pos" class="text-caption text-gold">{{ v.pos }}</span>
              </div>
              <div class="text-body2">{{ loc(v.meaningUk, v.meaning) }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Культурна нотатка -->
    <div v-if="lesson.culturalNote" class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="auto_stories" color="accent" />
        {{ t('lesson.culturalNote') }}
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
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { LessonContent, LessonSection } from 'src/types/models';
import { imageForLemma } from 'src/components/lesson/assetRegistry';

const props = defineProps<{ lesson: LessonContent | null }>();
const { t, locale } = useI18n();

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

function wordImage(lemma: string): string | null {
  return imageForLemma(lemma);
}

const objectives = computed(() => {
  const l = props.lesson;
  if (!l) return [];
  const uk = l.objectivesUk || [];
  const en = l.objectives || [];
  return locale.value === 'uk-UA' ? (uk.length ? uk : en) : en.length ? en : uk;
});

function paragraphsOf(sec: LessonSection): string[] {
  const uk = sec.paragraphsUk || [];
  const en = sec.paragraphs || [];
  return locale.value === 'uk-UA' ? (uk.length ? uk : en) : en.length ? en : uk;
}

function headersOf(sec: LessonSection): string[] {
  const t2 = sec.table;
  if (!t2) return [];
  const uk = t2.headersUk || [];
  const en = t2.headers || [];
  return locale.value === 'uk-UA' ? (uk.length ? uk : en) : en.length ? en : uk;
}

function rowsOf(sec: LessonSection): string[][] {
  const t2 = sec.table;
  if (!t2) return [];
  const uk = t2.rowsUk || [];
  const en = t2.rows || [];
  return locale.value === 'uk-UA' ? (uk.length ? uk : en) : en.length ? en : uk;
}
</script>

<style scoped>
/* .theory-section — flex-column: діти не мають розтягуватись до min-content
   таблиці (min-width:auto за замовчуванням у flex-елементів). */
.theory-section > * {
  min-width: 0;
  max-width: 100%;
}
/* Таблиця теорії може бути ширшою за екран (кілька колонок) — на маленьких
   телефонах прокручуємо лише таблицю, а не всю сторінку. */
.theory-table-wrap {
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}
.theory-word-thumb {
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  object-fit: contain;
  border-radius: 10px;
}
</style>

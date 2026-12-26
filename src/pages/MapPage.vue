<template>
  <q-page class="q-pa-md">
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="eyebrow">{{ t('map.title') }}</div>
        <div class="page-title">{{ courseStore.completionPercentage }}% {{ t('map.ready') }}</div>
      </div>
      <div class="row q-gutter-x-xs">
        <div class="pill pill--gold">
          <q-icon name="star" size="16px" /> {{ courseStore.totalStars }}
        </div>
      </div>
    </div>

    <!-- Верхня панель статистики курсу -->
    <div class="glass-card row justify-around q-pa-md q-mb-md text-center">
      <div>
        <div class="text-caption text-muted">{{ t('map.completion') }}</div>
        <div class="text-h6 text-weight-bold">{{ courseStore.completionPercentage }}%</div>
      </div>
      <div>
        <div class="text-caption text-muted">{{ t('map.categories') }}</div>
        <div class="text-h6 text-weight-bold">
          {{ completedLevelsCount }}/{{ courseStore.levels.length }}
        </div>
      </div>
      <div>
        <div class="text-caption text-muted">{{ t('map.lessons') }}</div>
        <div class="text-h6 text-weight-bold">
          {{ courseStore.completedLessonIds.size }}/{{ courseStore.totalLessonsCount }}
        </div>
      </div>
      <div>
        <div class="text-caption text-muted">{{ t('map.stars') }}</div>
        <div class="text-h6 text-weight-bold">{{ courseStore.totalStars }}</div>
      </div>
    </div>

    <!-- Корпус -->
    <div
      v-if="courseStore.stats"
      class="glass-card glass-card--inset q-pa-sm q-mb-md text-center text-caption text-muted"
    >
      <q-icon name="library_books" size="16px" color="amber" />
      {{ t('map.corpus') }}:
      {{
        t('map.corpusStats', {
          lemmas: courseStore.stats.lemmas,
          tokens: courseStore.stats.tokens,
          texts: courseStore.stats.texts,
        })
      }}
    </div>

    <div v-if="courseStore.loading" class="column items-center q-pa-xl">
      <q-spinner color="amber" size="40px" />
    </div>

    <!-- Рівні курсу як траєкторія -->
    <div v-else class="column q-gutter-y-lg q-pb-xl">
      <div v-for="(group, gi) in courseStore.levels" :key="group.level">
        <div class="level-banner q-mb-md">
          <div>
            <div class="eyebrow">{{ t('map.unit') }} {{ gi + 1 }}</div>
            <div class="level-banner__title">{{ levelTitle(group.level) }}</div>
          </div>
          <div class="text-right">
            <div class="text-weight-bold text-amber-4">
              {{ courseStore.levelProgress(group).percent }}%
            </div>
            <div class="level-banner__sub">
              {{ courseStore.levelProgress(group).done }}/{{ group.lessons.length }}
              {{ t('map.levelDone') }}
            </div>
          </div>
        </div>

        <!-- Траєкторія уроків рівня -->
        <div class="unit-path">
          <div class="unit-path__line" />
          <div
            v-for="lesson in group.lessons"
            :key="lesson.id"
            class="unit-node"
            @click="openLesson(lesson, indexOfLesson(lesson.id))"
          >
            <div
              class="unit-node__bubble"
              :class="{
                'unit-node__bubble--done': courseStore.isCompleted(lesson.id),
                'unit-node__bubble--locked': !courseStore.isUnlocked(indexOfLesson(lesson.id)),
                'unit-node__bubble--current':
                  !courseStore.isCompleted(lesson.id) &&
                  courseStore.isUnlocked(indexOfLesson(lesson.id)),
              }"
            >
              <q-icon
                v-if="courseStore.isCompleted(lesson.id)"
                name="check"
                size="36px"
                color="white"
              />
              <q-icon
                v-else-if="!courseStore.isUnlocked(indexOfLesson(lesson.id))"
                name="lock"
                size="30px"
              />
              <span v-else>{{ lesson.lesson_number }}</span>
            </div>
            <div class="unit-node__stars">
              <q-icon
                v-for="s in 3"
                :key="s"
                name="star"
                size="14px"
                :color="s <= (courseStore.completedStars[lesson.id] || 0) ? 'amber' : 'grey-7'"
              />
            </div>
            <div class="unit-node__label">
              {{ loc(lesson.titleUk, lesson.title) }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <q-dialog v-model="lockedDialog">
      <q-card class="bg-deep-purple-10 text-white rounded-borders q-pa-md">
        <div class="text-body1 text-center">{{ t('map.locked') }}</div>
        <q-btn
          flat
          color="amber"
          class="full-width q-mt-sm"
          :label="t('common.close')"
          v-close-popup
        />
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useAppStore } from 'src/stores/useAppStore';
import type { LessonRow } from 'src/types/models';

const courseStore = useCourseStore();
const app = useAppStore();
const router = useRouter();
const { t, locale } = useI18n();
const lockedDialog = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

const LEVEL_TITLES: Record<string, { uk: string; en: string }> = {
  Foundations: { uk: 'Основи', en: 'Foundations' },
  Beginner: { uk: 'Початківець', en: 'Beginner' },
  Elementary: { uk: 'Базовий', en: 'Elementary' },
  Intermediate: { uk: 'Середній', en: 'Intermediate' },
};

function levelTitle(level: string): string {
  const t2 = LEVEL_TITLES[level];
  if (!t2) return level;
  return locale.value === 'uk-UA' ? t2.uk : t2.en;
}

const completedLevelsCount = computed(
  () => courseStore.levels.filter((g) => courseStore.levelProgress(g).percent === 100).length,
);

function indexOfLesson(id: string): number {
  return courseStore.lessons.findIndex((l) => l.id === id);
}

function openLesson(lesson: LessonRow, index: number) {
  if (!courseStore.isUnlocked(index)) {
    lockedDialog.value = true;
    return;
  }
  router.push(`/lesson/${lesson.id}`);
}

onMounted(async () => {
  await courseStore.loadCourseMap(app.activeLang);
});

watch(
  () => app.activeLang,
  async (lang) => {
    if (lang && courseStore.loadedLang !== lang) await courseStore.loadCourseMap(lang);
  },
);
</script>

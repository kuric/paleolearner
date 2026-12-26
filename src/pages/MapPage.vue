<template>
  <q-page class="q-pa-md">
    <!-- Верхня панель статистики курсу -->
    <div class="glass-card row justify-around q-pa-md q-mb-lg text-center">
      <div>
        <div class="text-caption text-grey-3">{{ t("map.completion") }}</div>
        <div class="text-h6 text-weight-bold">
          {{ courseStore.completionPercentage }}%
        </div>
      </div>
      <div>
        <div class="text-caption text-grey-3">{{ t("map.categories") }}</div>
        <div class="text-h6 text-weight-bold">
          {{ completedLevelsCount }}/{{ courseStore.levels.length }}
        </div>
      </div>
      <div>
        <div class="text-caption text-grey-3">{{ t("map.lessons") }}</div>
        <div class="text-h6 text-weight-bold">
          {{ courseStore.completedLessonIds.size }}/{{
            courseStore.totalLessonsCount
          }}
        </div>
      </div>
      <div>
        <div class="text-caption text-grey-3">{{ t("map.stars") }}</div>
        <div class="text-h6 text-weight-bold">{{ courseStore.totalStars }}</div>
      </div>
    </div>

    <!-- Корпус (статистика з datasets ainu-stats) -->
    <div
      v-if="courseStore.stats"
      class="glass-card q-pa-sm q-mb-lg text-center text-caption text-grey-3"
    >
      <q-icon name="library_books" size="16px" color="amber" />
      {{ t("map.corpus") }}:
      {{
        t("map.corpusStats", {
          lemmas: courseStore.stats.lemmas,
          tokens: courseStore.stats.tokens,
          texts: courseStore.stats.texts,
        })
      }}
    </div>

    <div v-if="courseStore.loading" class="column items-center q-pa-xl">
      <q-spinner color="amber" size="40px" />
    </div>

    <!-- Рівні курсу -->
    <div v-else class="column q-gutter-y-lg q-pb-xl">
      <div
        v-for="group in courseStore.levels"
        :key="group.level"
        class="glass-card q-pa-md"
      >
        <div class="row items-center justify-between q-mb-sm">
          <div class="text-subtitle1 text-weight-bold">{{ group.level }}</div>
          <div class="text-caption text-grey-3">
            {{ courseStore.levelProgress(group).done }}/{{
              group.lessons.length
            }}
            {{ t("map.levelDone") }} ·
            {{ courseStore.levelProgress(group).percent }}%
          </div>
        </div>
        <q-linear-progress
          :value="courseStore.levelProgress(group).percent / 100"
          color="amber"
          track-color="deep-purple-8"
          rounded
          class="q-mb-md"
        />

        <!-- Список уроків рівня -->
        <div class="column q-gutter-y-xs">
          <div
            v-for="(lesson, i) in group.lessons"
            :key="lesson.id"
            class="row items-center justify-between q-pa-sm rounded-borders cursor-pointer"
            :style="{
              background: courseStore.isCompleted(lesson.id)
                ? 'rgba(0, 230, 118, 0.12)'
                : 'rgba(255, 255, 255, 0.06)',
              opacity: courseStore.isUnlocked(indexOfLesson(lesson.id))
                ? 1
                : 0.55,
            }"
            @click="openLesson(lesson, indexOfLesson(lesson.id))"
          >
            <div class="row items-center q-gutter-x-sm">
              <q-icon
                :name="
                  courseStore.isCompleted(lesson.id)
                    ? 'check_circle'
                    : courseStore.isUnlocked(indexOfLesson(lesson.id))
                      ? 'play_circle'
                      : 'lock'
                "
                :color="
                  courseStore.isCompleted(lesson.id)
                    ? 'positive'
                    : courseStore.isUnlocked(indexOfLesson(lesson.id))
                      ? 'amber'
                      : 'grey-6'
                "
                size="28px"
              />
              <div>
                <div class="text-weight-bold">
                  {{ lesson.lesson_number }}.
                  {{ loc(lesson.titleUk, lesson.title) }}
                </div>
                <div v-if="lesson.ainu_title" class="text-caption text-amber-3">
                  {{ lesson.ainu_title }}
                </div>
                <div class="text-caption text-grey-3">
                  {{ loc(lesson.summaryUk, lesson.summary) }}
                </div>
              </div>
            </div>
            <div class="row items-center q-gutter-x-xs">
              <q-icon
                v-for="s in 3"
                :key="s"
                name="star"
                size="16px"
                :color="
                  s <= (courseStore.completedStars[lesson.id] || 0)
                    ? 'amber'
                    : 'grey-7'
                "
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <q-dialog v-model="lockedDialog">
      <q-card class="bg-deep-purple-10 text-white rounded-borders q-pa-md">
        <div class="text-body1 text-center">{{ t("map.locked") }}</div>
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
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useCourseStore } from "src/stores/useCourseStore";
import { useAppStore } from "src/stores/useAppStore";
import type { LessonRow } from "src/types/models";

const courseStore = useCourseStore();
const app = useAppStore();
const router = useRouter();
const { t, locale } = useI18n();
const lockedDialog = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === "uk-UA") return (uk && uk.trim()) || en || uk || "";
  return (en && en.trim()) || uk || en || "";
}

const completedLevelsCount = computed(
  () =>
    courseStore.levels.filter(
      (g) => courseStore.levelProgress(g).percent === 100,
    ).length,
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
    if (lang && courseStore.loadedLang !== lang)
      await courseStore.loadCourseMap(lang);
  },
);

watch(
  () => [locale.value],
  () => {
    // назви рівнів/уроків залишаються англійськими з таблиці lessons; переклад — у контенті уроку
  },
);
</script>

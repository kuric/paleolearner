<template>
  <q-page class="q-pa-md">
    <div v-if="loading" class="column items-center q-pa-xl">
      <q-spinner color="amber" size="48px" />
      <div class="q-mt-sm text-grey-3">{{ t("common.loading") }}</div>
    </div>

    <template v-else>
      <!-- Поточний урок -->
      <div class="glass-card q-pa-lg q-mb-md">
        <div class="text-caption text-grey-3 q-mb-xs">
          {{ t("home.currentLesson") }}
        </div>
        <template v-if="nextLesson">
          <div class="text-h6 text-weight-bold">
            {{ nextLesson.lesson_number }}.
            {{ loc(nextLesson.titleUk, nextLesson.title) }}
          </div>
          <div
            v-if="nextLesson.ainu_title"
            class="text-subtitle2 text-amber-3 q-mb-xs"
          >
            {{ nextLesson.ainu_title }}
          </div>
          <div class="text-body2 text-grey-3 q-mb-md">
            {{ loc(nextLesson.summaryUk, nextLesson.summary) }}
          </div>
          <q-btn
            color="positive"
            rounded
            class="full-width q-py-md text-weight-bold"
            :label="
              courseStore.isCompleted(nextLesson.id)
                ? t('home.continueLesson')
                : t('common.start')
            "
            @click="$router.push(`/lesson/${nextLesson.id}`)"
          />
        </template>
        <template v-else>
          <div class="text-body1 q-mb-md">{{ t("home.allLessonsDone") }}</div>
          <q-btn
            color="primary"
            rounded
            class="full-width"
            :label="t('home.openMap')"
            @click="$router.push('/map')"
          />
        </template>
      </div>

      <!-- Щоденний челендж -->
      <div class="glass-card q-pa-md q-mb-md row items-center justify-between">
        <div>
          <div class="text-subtitle1 text-weight-bold">
            <q-icon name="local_fire_department" color="amber" />
            {{ t("home.dailyChallenge") }}
          </div>
          <div class="text-caption text-grey-3">
            {{ t("home.dailyChallengeDesc") }}
          </div>
        </div>
        <q-badge
          :color="userStore.dailyDone ? 'positive' : 'grey-7'"
          class="q-px-sm q-py-xs"
        >
          {{ userStore.dailyDone ? t("home.dailyDone") : t("home.dailyTodo") }}
        </q-badge>
      </div>

      <!-- Прогрес курсу -->
      <div class="glass-card q-pa-md q-mb-md">
        <div class="row items-center justify-between q-mb-xs">
          <div class="text-subtitle1 text-weight-bold">
            {{ t("home.courseProgress") }}
          </div>
          <div class="text-weight-bold text-amber-3">
            {{ courseStore.completionPercentage }}%
          </div>
        </div>
        <q-linear-progress
          :value="courseStore.completionPercentage / 100"
          color="amber"
          track-color="deep-purple-8"
          rounded
          size="10px"
        />
        <div class="row q-gutter-x-md q-mt-sm text-caption text-grey-3">
          <span>
            <q-icon name="school" size="14px" />
            {{ courseStore.completedLessonIds.size }}/{{
              courseStore.totalLessonsCount
            }}
            {{ t("common.lessons") }}
          </span>
          <span>
            <q-icon name="star" size="14px" color="amber" />
            {{ courseStore.totalStars }}
          </span>
          <span>
            <q-icon name="bolt" size="14px" color="amber" />
            {{ userStore.xpToday }} {{ t("home.xpToday") }}
          </span>
        </div>
      </div>

      <!-- Календар активності (35 днів) -->
      <div class="glass-card q-pa-md">
        <div class="text-subtitle1 text-weight-bold q-mb-sm">
          <q-icon name="calendar_month" color="amber" />
          {{ t("home.calendar") }}
        </div>
        <div class="calendar-grid">
          <div
            v-for="day in userStore.calendarDays"
            :key="day.date"
            class="calendar-cell"
            :class="
              day.done
                ? 'cell-done'
                : day.xp > 0
                  ? 'cell-partial'
                  : 'cell-empty'
            "
            :title="`${day.date} · ${day.xp} XP`"
          />
        </div>
        <div
          class="row q-gutter-x-md q-mt-sm text-caption text-grey-3 items-center"
        >
          <span class="row items-center q-gutter-x-xs">
            <span class="legend-cell cell-empty"></span>
            {{ t("common.noData") }}
          </span>
          <span class="row items-center q-gutter-x-xs">
            <span class="legend-cell cell-partial"></span> XP
          </span>
          <span class="row items-center q-gutter-x-xs">
            <span class="legend-cell cell-done"></span>
            {{ t("home.dailyDone") }}
          </span>
        </div>
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useCourseStore } from "src/stores/useCourseStore";
import { useUserStore } from "src/stores/useUserStore";
import { useAppStore } from "src/stores/useAppStore";

const courseStore = useCourseStore();
const userStore = useUserStore();
const app = useAppStore();
const { t, locale } = useI18n();

const loading = ref(true);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === "uk-UA") return (uk && uk.trim()) || en || uk || "";
  return (en && en.trim()) || uk || en || "";
}

const nextLesson = computed(() => courseStore.nextLesson());

async function loadAll() {
  loading.value = true;
  try {
    await Promise.all([
      courseStore.loadCourseMap(app.activeLang),
      userStore.loadUserStats(app.activeLang),
    ]);
  } finally {
    loading.value = false;
  }
}

onMounted(loadAll);

watch(
  () => app.activeLang,
  async (lang) => {
    if (lang && courseStore.loadedLang !== lang) await loadAll();
  },
);
</script>

<style scoped>
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 5px;
  max-width: 260px;
}
.calendar-cell {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 6px;
  display: inline-block;
}
.legend-cell {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  display: inline-block;
}
.cell-empty {
  background: rgba(255, 255, 255, 0.08);
}
.cell-partial {
  background: rgba(255, 213, 79, 0.45);
}
.cell-done {
  background: #00e676;
}
</style>

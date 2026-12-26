<template>
  <q-page class="q-pa-md">
    <div v-if="loading" class="column items-center q-pa-xl">
      <q-spinner color="amber" size="48px" />
      <div class="q-mt-sm text-muted">{{ t('common.loading') }}</div>
    </div>

    <template v-else>
      <!-- Привітання -->
      <div class="row items-center justify-between q-mb-md">
        <div>
          <div class="eyebrow">{{ t('home.greeting') }}</div>
          <div class="page-title">{{ t('home.title') }}</div>
        </div>
        <q-btn round flat class="glass-card" @click="$router.push('/profile')">
          <q-icon name="person" size="22px" color="amber" />
        </q-btn>
      </div>

      <!-- Поточний урок -->
      <div class="glass-card q-pa-lg q-mb-md">
        <div class="row items-center justify-between q-mb-sm">
          <div class="eyebrow">{{ t('home.currentLesson') }}</div>
          <q-badge
            color="deep-purple-4"
            :label="nextLesson ? `${nextLesson.lesson_number}/36` : '✓'"
          />
        </div>
        <template v-if="nextLesson">
          <div class="row q-col-gutter-x-md items-center">
            <div class="col-auto">
              <div class="unit-node__bubble unit-node__bubble--current floaty">
                <q-icon name="school" size="34px" color="white" />
              </div>
            </div>
            <div class="col">
              <div class="text-h6 text-weight-bold leading-tight">
                {{ loc(nextLesson.titleUk, nextLesson.title) }}
              </div>
              <div v-if="nextLesson.ainu_title" class="text-amber-3 q-mt-xs">
                {{ nextLesson.ainu_title }}
              </div>
            </div>
          </div>
          <div class="text-body2 text-muted q-mt-sm">
            {{ loc(nextLesson.summaryUk, nextLesson.summary) }}
          </div>
          <div class="row q-gutter-x-sm q-mt-md">
            <q-btn
              class="btn-gold q-px-lg q-py-sm full-width"
              rounded
              :label="
                courseStore.isCompleted(nextLesson.id)
                  ? t('home.continueLesson')
                  : t('common.start')
              "
              @click="$router.push(`/lesson/${nextLesson.id}`)"
            />
          </div>
        </template>
        <template v-else>
          <div class="text-body1 q-mb-md">{{ t('home.allLessonsDone') }}</div>
          <q-btn
            class="btn-ghost q-px-lg full-width"
            rounded
            :label="t('home.openMap')"
            @click="$router.push('/map')"
          />
        </template>
      </div>

      <!-- Щоденний челендж -->
      <div
        class="glass-card q-pa-md q-mb-md row items-center justify-between card-hover"
        @click="$router.push('/challenge')"
      >
        <div class="row items-center q-gutter-x-sm">
          <div class="unit-node__bubble" style="width: 46px; height: 46px; font-size: 14px">
            <q-icon name="local_fire_department" size="24px" color="amber" />
          </div>
          <div>
            <div class="text-subtitle1 text-weight-bold">{{ t('home.dailyChallenge') }}</div>
            <div class="text-caption text-dim">{{ t('home.dailyChallengeDesc') }}</div>
          </div>
        </div>
        <q-badge :color="userStore.dailyDone ? 'positive' : 'grey-7'" class="q-px-sm q-py-xs">
          {{ userStore.dailyDone ? t('home.dailyDone') : t('home.dailyTodo') }}
        </q-badge>
      </div>

      <!-- Прогрес курсу -->
      <div class="glass-card q-pa-md q-mb-md">
        <div class="row items-center justify-between q-mb-xs">
          <div class="text-subtitle1 text-weight-bold">{{ t('home.courseProgress') }}</div>
          <div class="text-weight-bold text-amber-4">{{ courseStore.completionPercentage }}%</div>
        </div>
        <q-linear-progress
          :value="courseStore.completionPercentage / 100"
          color="amber"
          track-color="deep-purple-9"
          rounded
          size="10px"
        />
        <div class="row q-gutter-x-md q-mt-sm text-caption text-muted">
          <span>
            <q-icon name="school" size="15px" color="amber" />
            {{ courseStore.completedLessonIds.size }}/{{ courseStore.totalLessonsCount }}
            {{ t('common.lessons') }}
          </span>
          <span>
            <q-icon name="star" size="15px" color="amber" />
            {{ courseStore.totalStars }}
          </span>
          <span>
            <q-icon name="bolt" size="15px" color="amber" />
            {{ userStore.xpToday }} XP
          </span>
        </div>
      </div>

      <!-- Календар активності -->
      <div class="glass-card q-pa-md">
        <div class="row items-center justify-between q-mb-sm">
          <div class="text-subtitle1 text-weight-bold">
            <q-icon name="calendar_month" color="amber" /> {{ t('home.calendar') }}
          </div>
          <q-btn
            flat
            dense
            round
            icon="chevron_right"
            color="amber"
            @click="$router.push('/challenge')"
          />
        </div>
        <div class="calendar-grid">
          <div
            v-for="day in userStore.calendarDays"
            :key="day.date"
            class="calendar-cell"
            :class="day.done ? 'cell-done' : day.xp > 0 ? 'cell-partial' : 'cell-empty'"
            :title="`${day.date} · ${day.xp} XP`"
          />
        </div>
        <div class="row q-gutter-x-md q-mt-sm text-caption text-muted items-center">
          <span class="row items-center q-gutter-x-xs">
            <span class="legend-cell cell-empty"></span> {{ t('common.noData') }}
          </span>
          <span class="row items-center q-gutter-x-xs">
            <span class="legend-cell cell-partial"></span> XP
          </span>
          <span class="row items-center q-gutter-x-xs">
            <span class="legend-cell cell-done"></span> {{ t('home.dailyDone') }}
          </span>
        </div>
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useUserStore } from 'src/stores/useUserStore';
import { useAppStore } from 'src/stores/useAppStore';

const courseStore = useCourseStore();
const userStore = useUserStore();
const app = useAppStore();
const { t, locale } = useI18n();

const loading = ref(true);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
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

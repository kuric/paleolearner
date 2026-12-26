<template>
  <q-page class="q-pa-md">
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="eyebrow">{{ t('challenge.subtitle') }}</div>
        <div class="page-title">{{ t('challenge.title') }}</div>
      </div>
      <q-btn round flat class="glass-card" icon="person" @click="$router.push('/profile')" />
    </div>

    <!-- Стрік -->
    <div class="glass-card q-pa-lg q-mb-md row items-center justify-between">
      <div class="row items-center q-gutter-x-md">
        <div
          class="unit-node__bubble unit-node__bubble--current floaty"
          style="width: 64px; height: 64px"
        >
          <q-icon name="local_fire_department" size="34px" color="amber" />
        </div>
        <div>
          <div class="text-h4 text-weight-bold">{{ userStore.streakDays }}</div>
          <div class="text-caption text-muted">{{ t('challenge.streak') }}</div>
        </div>
      </div>
      <div class="text-right">
        <div class="text-h6 text-weight-bold text-amber-4">{{ userStore.totalXp }} XP</div>
        <div class="text-caption text-muted">{{ t('challenge.xpTotal') }}</div>
        <div class="text-caption text-muted q-mt-xs">
          +{{ userStore.weeklyXp }} {{ t('challenge.xpWeek') }}
        </div>
      </div>
    </div>

    <!-- Щоденний челендж -->
    <div
      class="glass-card q-pa-md q-mb-md row items-center justify-between card-hover"
      @click="$router.push('/challenge')"
    >
      <div class="row items-center q-gutter-x-sm">
        <div class="unit-node__bubble" style="width: 46px; height: 46px">
          <q-icon name="local_fire_department" size="24px" color="amber" />
        </div>
        <div>
          <div class="text-subtitle1 text-weight-bold">
            {{ t('challenge.daily') }}
          </div>
          <div class="text-caption text-dim">
            {{ t('challenge.dailyDesc') }}
          </div>
        </div>
      </div>
      <q-badge :color="userStore.dailyDone ? 'positive' : 'grey-7'" class="q-px-sm q-py-xs">
        {{ userStore.dailyDone ? t('challenge.done') : t('challenge.todo') }}
      </q-badge>
    </div>

    <!-- Ціль тижня -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="row items-center justify-between q-mb-xs">
        <div class="text-subtitle1 text-weight-bold">
          {{ t('challenge.goal') }}
        </div>
        <div class="text-caption text-amber-4">
          {{ t('challenge.goalProgress', { done: weeklyLessons, total: 5 }) }}
        </div>
      </div>
      <div class="text-caption text-dim q-mb-sm">
        {{ t('challenge.goalDesc') }}
      </div>
      <q-linear-progress
        :value="Math.min(1, weeklyLessons / 5)"
        color="amber"
        track-color="deep-purple-9"
        rounded
        size="10px"
      />
    </div>

    <!-- Календар активності -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        <q-icon name="calendar_month" color="amber" />
        {{ t('challenge.calendar') }}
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
    </div>

    <!-- Досягнення -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ t('challenge.achieve') }}
      </div>
      <div class="row q-col-gutter-sm text-center">
        <div class="col-4">
          <q-icon name="bolt" size="34px" :color="userStore.streakDays >= 7 ? 'amber' : 'grey-6'" />
          <div class="text-caption q-mt-xs">{{ t('profile.streak7') }}</div>
        </div>
        <div class="col-4">
          <q-icon
            name="auto_stories"
            size="34px"
            :color="userStore.totalLearnedWords >= 50 ? 'amber' : 'grey-6'"
          />
          <div class="text-caption q-mt-xs">{{ t('profile.words50') }}</div>
        </div>
        <div class="col-4">
          <q-icon
            name="emoji_events"
            size="34px"
            :color="courseStore.completedLessonIds.size >= 10 ? 'amber' : 'grey-6'"
          />
          <div class="text-caption q-mt-xs">
            {{ t('profile.lessonMaster') }}
          </div>
        </div>
      </div>
    </div>

    <!-- Дії -->
    <div class="column q-gutter-y-sm q-pb-md">
      <q-btn
        class="btn-gold full-width q-py-md"
        rounded
        :label="t('challenge.startLesson')"
        @click="startLesson"
      />
      <q-btn
        class="btn-ghost full-width q-py-md"
        rounded
        :label="t('challenge.practice')"
        @click="$router.push('/review')"
      />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useUserStore } from 'src/stores/useUserStore';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useAppStore } from 'src/stores/useAppStore';

const userStore = useUserStore();
const courseStore = useCourseStore();
const app = useAppStore();
const router = useRouter();
const { t } = useI18n();

const weeklyLessons = computed(() => {
  const from = new Date();
  from.setDate(from.getDate() - 6);
  const fromKey = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  return Object.entries(userStore.dailyActivity).filter(([d, v]) => d >= fromKey && v.done).length;
});

function startLesson() {
  const next = courseStore.nextLesson();
  if (next) router.push(`/lesson/${next.id}`);
  else router.push('/map');
}

onMounted(async () => {
  await Promise.all([
    userStore.loadUserStats(app.activeLang),
    courseStore.loadCourseMap(app.activeLang),
  ]);
});
</script>

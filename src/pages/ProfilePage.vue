<template>
  <q-page class="q-pa-md">
    <div class="column items-center q-my-md">
      <q-avatar size="80px" color="accent" text-color="accent-contrast" class="text-h4">
        {{ (userStore.userName || 'L').charAt(0) }}
      </q-avatar>
      <div class="row items-center q-gutter-x-xs q-mt-sm">
        <div class="text-h5 text-weight-bold">{{ userStore.userName }}</div>
        <q-btn round flat dense icon="edit" size="sm" color="accent" @click="editName" />
      </div>
      <div class="text-caption text-muted">
        {{ userStore.streakDays }} {{ t('profile.days') }} · {{ t('profile.activeCourse') }}:
        {{ t('profile.courseAinu') }}
      </div>
    </div>

    <!-- 3 метрики: Прогрес, Час, Слова -->
    <div class="row q-col-gutter-sm q-mb-md">
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-muted">
            {{ t('profile.progress') }}
          </div>
          <div class="text-subtitle1 text-weight-bold">{{ courseStore.completionPercentage }}%</div>
        </div>
      </div>
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-muted">{{ t('profile.time') }}</div>
          <div class="text-subtitle1 text-weight-bold">
            {{ formattedTime }}
          </div>
        </div>
      </div>
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-muted">{{ t('profile.words') }}</div>
          <div class="text-subtitle1 text-weight-bold">
            {{ userStore.totalLearnedWords }}
          </div>
        </div>
      </div>
    </div>

    <!-- Загальні XP -->
    <div class="glass-card q-pa-md q-mb-md row items-center q-gutter-x-md">
      <q-icon name="military_tech" color="accent" size="42px" />
      <div>
        <div class="text-h6 text-weight-bold">
          {{ userStore.totalXp }} {{ t('profile.xpTotal') }}
        </div>
        <div class="text-caption text-muted">
          {{ userStore.weeklyXp }} {{ t('profile.xpWeek') }}
        </div>
      </div>
    </div>

    <!-- Досягнення (з БД: user_achievements) -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ t('profile.achievements') }}
      </div>
      <div class="row q-col-gutter-sm text-center">
        <div v-for="a in achievementList" :key="a.id" class="col-4">
          <q-icon name="emoji_events" size="36px" :color="a.unlocked ? 'gold' : 'grey'" />
          <div class="text-caption q-mt-xs">{{ a.title }}</div>
          <div class="text-caption text-dim">{{ a.progress }}/{{ a.target }}</div>
        </div>
      </div>
    </div>

    <!-- Мова інтерфейсу -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ t('profile.language') }}
      </div>
      <q-btn-toggle
        v-model="langChoice"
        spread
        no-caps
        toggle-color="accent"
        color="transparent"
        :options="[
          { label: t('profile.languageUk'), value: 'uk-UA' },
          { label: t('profile.languageEn'), value: 'en-US' },
        ]"
      />
    </div>

    <!-- Налаштування -->
    <div class="glass-card q-pa-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ t('profile.settings') }}
      </div>
      <q-toggle v-model="appStore.sfxEnabled" :label="t('profile.sfx')" color="accent" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from 'src/stores/useUserStore';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useAppStore } from 'src/stores/useAppStore';
import { ACHIEVEMENTS } from 'src/services/progressService';

const userStore = useUserStore();
const courseStore = useCourseStore();
const appStore = useAppStore();
const { t, locale } = useI18n();

const langChoice = computed({
  get: () => appStore.locale,
  set: (v: 'uk-UA' | 'en-US') => {
    appStore.setLocale(v);
    locale.value = v;
  },
});

const formattedTime = computed(() => {
  const m = Math.round(userStore.totalTimeSec / 60);
  return `${m} ${t('profile.minutesShort')}`;
});

const achievementList = computed(() => {
  const metrics: Record<string, number> = {
    lessons: courseStore.completedLessonIds.size,
    streak: userStore.streakDays,
    words: userStore.totalLearnedWords,
    xp: userStore.totalXp,
  };
  return ACHIEVEMENTS.map((a) => {
    const unlockedRow = userStore.achievements[a.id];
    const value = metrics[a.metric] ?? 0;
    return {
      id: a.id,
      title: locale.value === 'uk-UA' ? a.title_uk : a.title_en,
      icon: a.icon,
      target: a.target,
      progress: Math.min(
        a.target,
        unlockedRow ? Math.max(unlockedRow.progress_value, value) : value,
      ),
      unlocked: !!unlockedRow || value >= a.target,
    };
  });
});

async function editName() {
  try {
    const { Dialog } = await import('quasar');
    Dialog.create({
      title: t('profile.userName'),
      prompt: { model: userStore.userName, type: 'text' },
      cancel: true,
      persistent: false,
    }).onOk(async (val: string) => {
      await userStore.updateUserName(String(val ?? ''));
    });
  } catch (e) {
    console.warn('editName:', e);
  }
}

onMounted(async () => {
  await Promise.all([
    courseStore.loadCourseMap(appStore.activeLang),
    userStore.loadUserStats(appStore.activeLang),
  ]);
});

watch(
  () => appStore.activeLang,
  async (lang) => {
    if (lang && courseStore.loadedLang !== lang) {
      await Promise.all([courseStore.loadCourseMap(lang), userStore.loadUserStats(lang)]);
    }
  },
);
</script>

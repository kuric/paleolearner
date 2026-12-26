<template>
  <q-page class="q-pa-md">
    <div class="column items-center q-my-md">
      <q-avatar
        size="80px"
        color="deep-purple-5"
        text-color="white"
        class="text-h4"
      >
        {{ (userStore.userName || "L").charAt(0) }}
      </q-avatar>
      <div class="text-h5 text-weight-bold q-mt-sm">
        {{ userStore.userName }}
      </div>
      <div class="text-caption text-grey-3">
        {{ userStore.streakDays }} {{ t("profile.days") }} ·
        {{ t("profile.activeCourse") }}:
        {{ t("profile.courseAinu") }}
      </div>
    </div>

    <!-- 3 метрики: Прогрес, Час, Слова -->
    <div class="row q-col-gutter-sm q-mb-md">
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-grey-3">
            {{ t("profile.progress") }}
          </div>
          <div class="text-subtitle1 text-weight-bold">
            {{ courseStore.completionPercentage }}%
          </div>
        </div>
      </div>
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-grey-3">{{ t("profile.time") }}</div>
          <div class="text-subtitle1 text-weight-bold">
            {{ formattedTime }}
          </div>
        </div>
      </div>
      <div class="col-4">
        <div class="glass-card q-pa-sm text-center">
          <div class="text-caption text-grey-3">{{ t("profile.words") }}</div>
          <div class="text-subtitle1 text-weight-bold">
            {{ userStore.totalLearnedWords }}
          </div>
        </div>
      </div>
    </div>

    <!-- Загальні XP -->
    <div class="glass-card q-pa-md q-mb-md row items-center q-gutter-x-md">
      <q-icon name="military_tech" color="amber" size="42px" />
      <div>
        <div class="text-h6 text-weight-bold">
          {{ userStore.totalXp }} {{ t("profile.xpTotal") }}
        </div>
        <div class="text-caption text-grey-3">
          {{ userStore.weeklyXp }} {{ t("profile.xpWeek") }}
        </div>
      </div>
    </div>

    <!-- Досягнення -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ t("profile.achievements") }}
      </div>
      <div class="row q-col-gutter-sm text-center">
        <div class="col-4">
          <q-icon
            name="bolt"
            size="36px"
            :color="userStore.streakDays >= 7 ? 'amber' : 'grey-6'"
          />
          <div class="text-caption q-mt-xs">{{ t("profile.streak7") }}</div>
        </div>
        <div class="col-4">
          <q-icon
            name="auto_stories"
            size="36px"
            :color="userStore.totalLearnedWords >= 50 ? 'amber' : 'grey-6'"
          />
          <div class="text-caption q-mt-xs">{{ t("profile.words50") }}</div>
        </div>
        <div class="col-4">
          <q-icon
            name="emoji_events"
            size="36px"
            :color="
              courseStore.completedLessonIds.size >= 10 ? 'amber' : 'grey-6'
            "
          />
          <div class="text-caption q-mt-xs">
            {{ t("profile.lessonMaster") }}
          </div>
        </div>
      </div>
    </div>

    <!-- Мова інтерфейсу -->
    <div class="glass-card q-pa-md q-mb-md">
      <div class="text-subtitle1 text-weight-bold q-mb-sm">
        {{ t("profile.language") }}
      </div>
      <q-btn-toggle
        v-model="langChoice"
        spread
        no-caps
        toggle-color="deep-purple-5"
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
        {{ t("profile.settings") }}
      </div>
      <q-toggle
        v-model="appStore.sfxEnabled"
        :label="t('profile.sfx')"
        color="amber"
      />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useUserStore } from "src/stores/useUserStore";
import { useCourseStore } from "src/stores/useCourseStore";
import { useAppStore } from "src/stores/useAppStore";

const userStore = useUserStore();
const courseStore = useCourseStore();
const appStore = useAppStore();
const { t, locale } = useI18n();

const langChoice = computed({
  get: () => appStore.locale,
  set: (v: "uk-UA" | "en-US") => {
    appStore.setLocale(v);
    locale.value = v;
  },
});

const formattedTime = computed(() => {
  const m = Math.round(userStore.totalTimeSec / 60);
  return `${m} ${t("profile.minutesShort")}`;
});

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
      await Promise.all([
        courseStore.loadCourseMap(lang),
        userStore.loadUserStats(lang),
      ]);
    }
  },
);
</script>

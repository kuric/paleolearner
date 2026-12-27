<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import BearGreeting from 'src/components/common/BearGreeting.vue';
import { useAppStore } from 'src/stores/useAppStore';
import { useUserStore } from 'src/stores/useUserStore';
import { getActiveLangCode } from 'src/boot/database';

const appStore = useAppStore();
const userStore = useUserStore();
const { t, locale } = useI18n();
const route = useRoute();

const profileReady = shallowRef(false);
const showGreeting = computed(() => profileReady.value && !appStore.hasShownGreeting);
const showMain = ref(false);

const localeShort = computed(() => (appStore.locale === 'uk-UA' ? 'UA' : 'EN'));

const themeIcon = computed(() => (appStore.theme === 'light' ? 'brightness_7' : 'brightness_2'));

const themeLabel = computed(() =>
  appStore.theme === 'light' ? t('profile.themeLight') : t('profile.themeDark'),
);

const navItems = [
  { name: 'home', to: '/', icon: 'explore', label: 'nav.home' },
  { name: 'map', to: '/map', icon: 'school', label: 'nav.map' },
  { name: 'review', to: '/review', icon: 'menu_book', label: 'nav.review' },
  { name: 'texts', to: '/texts', icon: 'auto_stories', label: 'nav.texts' },
  { name: 'profile', to: '/profile', icon: 'person', label: 'nav.profile' },
  { name: 'challenge', to: '/challenge', icon: 'emoji_events', label: 'nav.challenge' },
];

const activeTab = computed(() => {
  const p = route.path;
  if (p.startsWith('/map') || p.startsWith('/lesson')) return 'map';
  if (p.startsWith('/review')) return 'review';
  if (p.startsWith('/texts')) return 'texts';
  if (p.startsWith('/profile')) return 'profile';
  if (p.startsWith('/challenge')) return 'challenge';
  return 'home';
});

function toggleLang() {
  const next = appStore.locale === 'uk-UA' ? 'en-US' : 'uk-UA';
  appStore.setLocale(next);
  locale.value = next;
}

function handleGreetingFinished() {
  appStore.markGreetingShown();
  showMain.value = true;
}

onMounted(async () => {
  appStore.loadLocale();
  await appStore.loadTheme();
  locale.value = appStore.locale;
  const lang = await getActiveLangCode();
  appStore.setActiveLang(lang);
  try {
    await userStore.loadProfile(lang);
  } finally {
    profileReady.value = true;
    if (!showGreeting.value) showMain.value = true;
  }
  void userStore.loadUserStats(lang);
  window.addEventListener('paleoquest:lang-changed', (e: any) => {
    if (e?.detail) {
      appStore.setActiveLang(e.detail);
      void userStore.loadUserStats(e.detail);
    }
  });
});
</script>

<template>
  <q-layout v-if="showMain" view="hHh lpR fFf" class="main-bg">
    <!-- Верхній статус-бар: мова UI · стрік · XP -->
    <q-header class="app-header">
      <div class="top-bar">
        <q-btn
          round
          flat
          dense
          class="pill pill--icon"
          :aria-label="t('profile.language')"
          @click="toggleLang"
        >
          <span class="pill__lang">{{ localeShort }}</span>
        </q-btn>

        <div class="top-bar__stats">
          <div class="pill pill--gold">
            <q-icon name="local_fire_department" size="16px" />
            <span>{{ userStore.streakDays }} {{ t('common.days') }}</span>
          </div>
          <div class="pill">
            <q-icon name="bolt" size="16px" color="accent" />
            <span>{{ userStore.totalXp }} XP</span>
          </div>
        </div>

        <q-btn
          round
          flat
          dense
          class="pill pill--icon"
          :aria-label="t('profile.theme')"
          :icon="appStore.theme === 'dark' ? 'dark_mode' : 'light_mode'"
          @click="appStore.setTheme(appStore.theme === 'light' ? 'dark' : 'light')"
        >
          <q-tooltip>{{ themeLabel }}</q-tooltip>
        </q-btn>
      </div>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <!-- Нижня навігація: 6 вкладок, центральна кнопка — челендж -->
    <q-footer class="app-footer no-shadow">
      <nav class="bottom-nav">
        <router-link
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="bottom-nav__item"
          :class="{ 'is-active': activeTab === item.name }"
        >
          <q-icon :name="item.icon" />
          <span>{{ t(item.label) }}</span>
        </router-link>
      </nav>
    </q-footer>
  </q-layout>

  <!-- Повноекранне привітання при відкритті застосунку (1 раз за сесію) -->
  <Teleport to="body">
    <Transition name="fade-overlay">
      <BearGreeting
        v-if="showGreeting"
        fullscreen
        :user-name="userStore.userName"
        @finished="handleGreetingFinished"
      />
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
.fade-overlay-enter-active,
.fade-overlay-leave-active {
  transition: opacity 0.35s ease;
}

.fade-overlay-enter-from,
.fade-overlay-leave-to {
  opacity: 0;
}
</style>

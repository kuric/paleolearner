<template>
  <q-layout view="hHh lpR fFf" class="main-bg">
    <q-header class="bg-transparent q-px-md q-pt-sm">
      <div class="row items-center justify-between">
        <!-- Перемикач мови інтерфейсу (UA / EN) -->
        <q-btn
          round
          flat
          class="glass-card"
          :aria-label="t('profile.language')"
          @click="toggleLang"
        >
          <span class="text-weight-bold" style="font-size: 13px">{{
            localeShort
          }}</span>
        </q-btn>

        <!-- Стрік днів -->
        <div class="glass-card q-px-md q-py-xs row items-center q-gutter-x-xs">
          <q-icon name="bolt" color="amber" size="20px" />
          <span class="text-weight-bold"
            >{{ userStore.streakDays }} {{ t("common.days") }}</span
          >
        </div>

        <!-- Перемикач курсу (якщо активних мов більше однієї) / швидкий перехід до пакетів -->
        <q-btn
          round
          flat
          icon="inventory_2"
          class="glass-card"
          @click="$router.push('/packs')"
        />
      </div>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <!-- Нижня панель навігації -->
    <q-footer class="bg-deep-purple-10">
      <q-tabs
        v-model="tab"
        dense
        active-color="amber"
        indicator-color="transparent"
        class="text-grey-4 q-py-xs"
        no-caps
      >
        <q-route-tab
          name="home"
          to="/"
          :icon="'explore'"
          :label="t('nav.home')"
        />
        <q-route-tab name="map" to="/map" icon="school" :label="t('nav.map')" />
        <q-route-tab
          name="review"
          to="/review"
          icon="menu_book"
          :label="t('nav.review')"
        />
        <q-route-tab
          name="texts"
          to="/texts"
          icon="auto_stories"
          :label="t('nav.texts')"
        />
        <q-route-tab
          name="profile"
          to="/profile"
          icon="person"
          :label="t('nav.profile')"
        />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useAppStore } from "src/stores/useAppStore";
import { useUserStore } from "src/stores/useUserStore";
import { getActiveLangCode } from "src/boot/database";

const appStore = useAppStore();
const userStore = useUserStore();
const { t, locale } = useI18n();
const route = useRoute();

const tab = ref("home");
const localeShort = computed(() => (appStore.locale === "uk-UA" ? "UA" : "EN"));

function toggleLang() {
  const next = appStore.locale === "uk-UA" ? "en-US" : "uk-UA";
  appStore.setLocale(next);
  locale.value = next;
}

onMounted(async () => {
  appStore.loadLocale();
  locale.value = appStore.locale;
  // відновлюємо активний курс із БД
  const lang = await getActiveLangCode();
  appStore.setActiveLang(lang);
  tab.value = route.path.startsWith("/map")
    ? "map"
    : route.path.startsWith("/review")
      ? "review"
      : route.path.startsWith("/texts")
        ? "texts"
        : route.path.startsWith("/profile")
          ? "profile"
          : "home";
  // синхронізуємо активний курс (на випадок зміни у PacksPage)
  window.addEventListener("paleoquest:lang-changed", (e: any) => {
    if (e?.detail) appStore.setActiveLang(e.detail);
  });
});
</script>

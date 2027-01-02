<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Notify } from 'quasar';
import { useUserStore } from 'src/stores/useUserStore';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useAppStore } from 'src/stores/useAppStore';
import { ACHIEVEMENTS } from 'src/services/progressService';

const AVATAR_SIZE = 256;

const userStore = useUserStore();
const courseStore = useCourseStore();
const appStore = useAppStore();
const { t, locale } = useI18n();

const fileInputRef = useTemplateRef<HTMLInputElement>('fileInput');
const showEditDialog = shallowRef(false);
/** Версія збірки — читається з public/version.json (пише tools/set-version.mjs). */
const appVersion = shallowRef(import.meta.env.VITE_APP_VERSION || '0.0.0');
const draftName = shallowRef('');
// Динамічно тягнемо версію з version.json (не критично, якщо файла немає)
void (async () => {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL || './'}version.json`);
    if (res.ok) {
      const data = await res.json();
      if (data?.version) appVersion.value = String(data.version);
    }
  } catch {
    /* ignore */
  }
})();
const draftAvatar = shallowRef('');
const savingProfile = shallowRef(false);

const langChoice = computed({
  get: () => appStore.locale,
  set: (v: 'uk-UA' | 'en-US') => {
    appStore.setLocale(v);
    locale.value = v;
  },
});

const themeChoice = computed({
  get: () => appStore.theme,
  set: (v: 'light' | 'dark') => {
    appStore.setTheme(v);
  },
});

const avatarInitial = computed(() => (userStore.userName || 'L').trim().charAt(0).toUpperCase());
const draftInitial = computed(() => (draftName.value || 'L').trim().charAt(0).toUpperCase());

const formattedTime = computed(() => {
  const m = Math.round(userStore.totalTimeSec / 60);
  return `${m} ${t('profile.minutesShort')}`;
});

const achievementList = computed(() => {
  const total = courseStore.totalLessonsCount;
  const done = courseStore.completedLessonIds.size;
  const metrics: Record<string, number> = {
    lessons: done,
    streak: userStore.streakDays,
    words: userStore.totalLearnedWords,
    xp: userStore.totalXp,
    course: total > 0 && done >= total ? 1 : 0,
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

function openEditDialog() {
  draftName.value = userStore.userName;
  draftAvatar.value = userStore.avatar;
  showEditDialog.value = true;
}

function triggerPhotoPick() {
  fileInputRef.value?.click();
}

/** Обрізає зображення по центру у квадрат AVATAR_SIZE×AVATAR_SIZE і кодує у компактний JPEG data URL. */
function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read error'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image decode error'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_SIZE;
        canvas.height = AVATAR_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function handleFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  try {
    const dataUrl = await resizeImageToDataUrl(file);
    if (showEditDialog.value) {
      draftAvatar.value = dataUrl;
    } else {
      await userStore.updateAvatar(dataUrl);
      Notify.create({ type: 'positive', message: t('profile.saved'), timeout: 1600 });
    }
  } catch (e) {
    console.warn('handleFileSelected:', e);
    Notify.create({ type: 'negative', message: t('profile.photoError') });
  }
}

function removeDraftAvatar() {
  draftAvatar.value = '';
}

async function saveProfile() {
  savingProfile.value = true;
  try {
    await userStore.updateProfile({
      name: draftName.value,
      avatar: draftAvatar.value,
    });
    showEditDialog.value = false;
    Notify.create({ type: 'positive', message: t('profile.saved'), timeout: 1600 });
  } finally {
    savingProfile.value = false;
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

<template>
  <q-page class="q-pa-md">
    <div class="column items-center q-my-md">
      <div class="profile-avatar-wrap">
        <q-avatar
          size="92px"
          color="accent"
          text-color="accent-contrast"
          class="text-h4 profile-avatar"
          @click="triggerPhotoPick"
        >
          <img
            v-if="userStore.avatar"
            :src="userStore.avatar"
            :alt="userStore.userName"
            class="profile-avatar__img"
          />
          <span v-else>{{ avatarInitial }}</span>
        </q-avatar>
        <q-btn
          round
          dense
          unelevated
          icon="photo_camera"
          size="sm"
          class="profile-avatar__badge"
          :aria-label="t('profile.changePhoto')"
          @click="triggerPhotoPick"
        />
        <input
          ref="fileInput"
          type="file"
          accept="image/*"
          class="profile-file-input"
          @change="handleFileSelected"
        />
      </div>
      <div class="row items-center q-gutter-x-xs q-mt-sm">
        <div class="text-h5 text-weight-bold">{{ userStore.userName }}</div>
        <q-btn
          round
          flat
          dense
          icon="edit"
          size="sm"
          color="accent"
          :aria-label="t('profile.editProfile')"
          @click="openEditDialog"
        />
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
    <div class="glass-card q-pa-md q-mb-md">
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
      <div class="q-mt-md">
        <div class="text-caption text-muted q-mb-xs">{{ t('profile.theme') }}</div>
        <q-toggle
          v-model="themeChoice"
          true-value="dark"
          false-value="light"
          checked-icon="dark_mode"
          unchecked-icon="light_mode"
          color="accent"
          keep-color
          size="lg"
          :aria-label="themeChoice === 'dark' ? t('profile.themeDark') : t('profile.themeLight')"
        />
      </div>
    </div>

    <!-- Діалог редагування профілю (ім'я + фото) -->
    <q-dialog v-model="showEditDialog">
      <q-card class="profile-dialog glass-card">
        <q-card-section class="column items-center q-pb-sm">
          <div class="text-h6 text-weight-bold q-mb-md">{{ t('profile.editProfile') }}</div>
          <q-avatar
            size="88px"
            color="accent"
            text-color="accent-contrast"
            class="text-h4 profile-avatar"
            @click="triggerPhotoPick"
          >
            <img
              v-if="draftAvatar"
              :src="draftAvatar"
              :alt="draftName"
              class="profile-avatar__img"
            />
            <span v-else>{{ draftInitial }}</span>
          </q-avatar>
          <div class="row q-gutter-x-sm q-mt-sm">
            <q-btn
              flat
              dense
              rounded
              no-caps
              icon="photo_camera"
              color="accent"
              :label="t('profile.changePhoto')"
              @click="triggerPhotoPick"
            />
            <q-btn
              v-if="draftAvatar"
              flat
              dense
              rounded
              no-caps
              icon="delete_outline"
              color="negative"
              :label="t('profile.removePhoto')"
              @click="removeDraftAvatar"
            />
          </div>
          <div class="text-caption text-muted text-center q-mt-xs">
            {{ t('profile.photoHint') }}
          </div>
        </q-card-section>

        <q-card-section class="q-pt-sm">
          <q-input
            v-model="draftName"
            outlined
            rounded
            dense
            maxlength="40"
            :label="t('profile.userName')"
            @keyup.enter="saveProfile"
          />
        </q-card-section>

        <q-card-actions align="right" class="q-px-md q-pb-md">
          <q-btn
            flat
            rounded
            no-caps
            :label="t('profile.cancel')"
            class="btn-ghost"
            @click="showEditDialog = false"
          />
          <q-btn
            rounded
            no-caps
            :loading="savingProfile"
            :label="t('profile.save')"
            class="btn-green"
            @click="saveProfile"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Версія збірки (public/version.json — оновлюється tools/set-version.mjs) -->
    <div class="text-center text-caption text-dim q-mt-lg q-pb-sm" data-testid="app-version">
      v{{ appVersion }}
    </div>
  </q-page>
</template>

<style scoped lang="scss">
.profile-avatar-wrap {
  position: relative;
  display: inline-flex;
}

.profile-avatar {
  cursor: pointer;
  overflow: hidden;
  border: 3px solid var(--surface);
  box-shadow: var(--shadow-sm);

  &__img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &__badge {
    position: absolute;
    right: -2px;
    bottom: -2px;
    background: var(--gold);
    color: var(--accent-contrast);
    border: 2px solid var(--paper);
  }
}

.profile-file-input {
  display: none;
}

.profile-dialog {
  width: min(92vw, 360px);
}
</style>

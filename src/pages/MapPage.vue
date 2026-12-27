<template>
  <q-page class="map-page">
    <!-- Фонова гора: видима у верхній частині стежки, далі тане у папір -->
    <div class="map-bg" aria-hidden="true">
      <img :src="mountainSrc" alt="" class="map-bg__img" />
      <div class="map-bg__veil" />
    </div>

    <!-- Верхня панель: прогрес -->
    <div class="map-top">
      <div class="map-top__inner">
        <div>
          <div class="eyebrow">{{ t('map.title') }}</div>
          <div class="map-top__title">
            {{ courseStore.completionPercentage }}% {{ t('map.ready') }}
          </div>
        </div>
        <div class="row q-gutter-x-xs">
          <div class="pill pill--gold">
            <q-icon name="star" size="16px" /> {{ courseStore.totalStars }}
          </div>
        </div>
      </div>
      <div class="map-top__bar">
        <q-linear-progress
          :value="courseStore.completionPercentage / 100"
          color="gold"
          track-color="accent-soft"
          rounded
          size="6px"
        />
        <div class="map-top__meta">
          <span
            >{{ t('map.lessons') }}: {{ courseStore.completedLessonIds.size }}/{{
              courseStore.totalLessonsCount
            }}</span
          >
          <span v-if="courseStore.stats" class="map-top__corpus">
            {{
              t('map.corpusStats', {
                lemmas: courseStore.stats.lemmas,
                tokens: courseStore.stats.tokens,
                texts: courseStore.stats.texts,
              })
            }}
          </span>
        </div>
      </div>
    </div>

    <div v-if="courseStore.loading" class="column items-center q-pa-xl">
      <q-spinner color="accent" size="40px" />
    </div>

    <!-- Безперервна стежка по горі: одна SVG на всі 36 уроків.
         Урок 1 — внизу (підніжжя), урок 36 — вгорі (вершина). -->
    <div v-else class="map-trail">
      <svg
        class="map-trail__svg"
        :viewBox="`0 0 100 ${trailHeight}`"
        :style="{ height: trailHeight + 'px' }"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path :d="trailPath" class="trail-shadow" vector-effect="non-scaling-stroke" />
        <path :d="trailPath" class="trail" vector-effect="non-scaling-stroke" />
      </svg>

      <div class="map-trail__nodes" :style="{ height: trailHeight + 'px' }">
        <button
          v-for="lesson in orderedLessons"
          :key="lesson.id"
          type="button"
          class="stop"
          :class="{
            'stop--done': courseStore.isCompleted(lesson.id),
            'stop--locked': !courseStore.isUnlocked(indexOfLesson(lesson.id)),
            'stop--current':
              !courseStore.isCompleted(lesson.id) &&
              courseStore.isUnlocked(indexOfLesson(lesson.id)),
          }"
          :style="stopStyle(lesson.id)"
          :aria-label="`${lesson.lesson_number}. ${loc(lesson.titleUk, lesson.title)}`"
          @click="openLesson(lesson, indexOfLesson(lesson.id))"
        >
          <span class="stop__circle">
            <q-icon
              v-if="courseStore.isCompleted(lesson.id)"
              name="check"
              size="14px"
              color="accent-contrast"
            />
            <q-icon
              v-else-if="!courseStore.isUnlocked(indexOfLesson(lesson.id))"
              name="lock"
              size="12px"
            />
            <span v-else class="stop__num">{{ lesson.lesson_number }}</span>
          </span>

          <!-- Назва при наведенні / фокусі -->
          <span class="stop__tip" role="tooltip">
            <span class="stop__tip-title">
              {{ lesson.lesson_number }}. {{ loc(lesson.titleUk, lesson.title) }}
            </span>
            <span class="stop__tip-stars">
              <q-icon
                v-for="s in 3"
                :key="s"
                name="star"
                size="11px"
                :color="s <= (courseStore.completedStars[lesson.id] || 0) ? 'gold' : 'grey-5'"
              />
            </span>
          </span>
        </button>
      </div>

      <!-- Ведмідь стоїть прямо на уроці 1 (низ стежки) -->
      <img
        v-if="bearPos"
        :src="bearSrc"
        alt=""
        class="map-bear"
        :style="`left:${bearPos.left};top:${bearPos.top}`"
      />
    </div>

    <q-dialog v-model="lockedDialog">
      <q-card class="surface-card rounded-borders q-pa-md">
        <div class="text-body1 text-center">{{ t('map.locked') }}</div>
        <q-btn
          flat
          color="accent"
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
import mountainSrc from 'src/assets/map/mountain.jpg';
import bearSrc from 'src/assets/map/bear.png';

const courseStore = useCourseStore();
const app = useAppStore();
const router = useRouter();
const { t, locale } = useI18n();
const lockedDialog = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || en || uk || '';
  return (en && en.trim()) || uk || en || '';
}

/* ---------- Геометрія безперервної стежки (уся курс = одна SVG) ---------- */

/** Уроки в порядку проходження: 1 → 36. */
const orderedLessons = computed<LessonRow[]>(() =>
  [...courseStore.lessons].sort((a, b) => a.lesson_number - b.lesson_number),
);

/** Загальна висота стежки (px), щоб сторінка вмістилась без прокрутки. */
const TRAIL_MAX_PX = 560;
const SVG_PAD_TOP = 24; // місце зверху під вузол 36
const SVG_PAD_BOTTOM = 24; // місце знизу під вузол 1
/** Центр хвилі та амплітуда (у % ширини viewBox, 0..100). */
const WAVE_CENTER = 50;
const WAVE_AMP = 30;
/** Півперіод хвилі у вузлах: більше — плавніше. */
const WAVE_PERIOD = 6;

interface Pt {
  x: number;
  y: number;
}

/** Висота кроку між вузлами (px) для n уроків. */
function nodeStep(n: number): number {
  const usable = TRAIL_MAX_PX - SVG_PAD_TOP - SVG_PAD_BOTTOM;
  return Math.max(10, usable / Math.max(1, n - 1));
}

/**
 * Позиції ВСІХ вузлів однією хвилею: i=0 — урок 1 (внизу, найбільший y),
 * останній — урок 36 (вгорі). Хвиля безперервна через усі рівні.
 */
const trailPoints = computed<Pt[]>(() => {
  const lessons = orderedLessons.value;
  const n = lessons.length;
  if (!n) return [];
  const step = nodeStep(n);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const wave = 0.5 - 0.5 * Math.cos((Math.PI * i) / WAVE_PERIOD);
    pts.push({
      // i — номер уроку від 1; y росте вниз, тож урок 1 має найбільший y
      x: WAVE_CENTER - WAVE_AMP + wave * WAVE_AMP * 2,
      y: SVG_PAD_TOP + (n - 1 - i) * step,
    });
  }
  return pts;
});

const trailHeight = computed(() => {
  const n = orderedLessons.value.length;
  if (!n) return 1;
  return SVG_PAD_TOP + Math.max(0, n - 1) * nodeStep(n) + SVG_PAD_BOTTOM;
});

/** Гладкий шлях Catmull-Rom → кубічні Безьє через усі точки. */
function smoothPath(pts: Pt[]): string {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

const trailPath = computed(() => smoothPath(trailPoints.value));

/** Позиція зупинки (у % контейнера .map-trail__nodes). */
function stopStyle(lessonId: string): Record<string, string> {
  const idx = orderedLessons.value.findIndex((l) => l.id === lessonId);
  const pt = trailPoints.value[idx];
  if (!pt) return {};
  return {
    left: `${pt.x}%`,
    top: `${(pt.y / trailHeight.value) * 100}%`,
  };
}

/** Ведмідь: прямо на уроці 1 (низ стежки) — стоїть на його вузлі. */
const bearPos = computed<{ left: string; top: string } | null>(() => {
  const pt = trailPoints.value[0];
  if (!pt) return null;
  return {
    left: `${pt.x}%`,
    top: `${(pt.y / trailHeight.value) * 100}%`,
  };
});

/* ---------- Навігація ---------- */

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

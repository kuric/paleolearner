<template>
  <q-page class="map-page">
    <!-- Закріплена верхня панель прогресу -->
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
          <span>
            {{ t('map.lessons') }}: {{ courseStore.completedLessonIds.size }}/{{
              courseStore.totalLessonsCount
            }}
          </span>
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

    <!-- Статична висока гора + накладена поверх неї стежка (скроляться разом) -->
    <div
      v-else
      class="map-trail"
      :style="{
        height: trailHeight + 'px',
        backgroundImage: `url(${mountainSrc})`,
      }"
    >
      <div class="map-trail__veil" aria-hidden="true" />

      <svg
        class="map-trail__svg"
        :viewBox="`0 0 ${SVG_W} ${trailHeight}`"
        width="100%"
        :height="trailHeight"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="roadGlow" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#34d399" stop-opacity="0.85" />
            <stop offset="50%" stop-color="#2dd4bf" stop-opacity="0.9" />
            <stop offset="100%" stop-color="#fbbf24" stop-opacity="1" />
          </linearGradient>
          <linearGradient id="roadFill" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#2d333b" stop-opacity="0.94" />
            <stop offset="100%" stop-color="#444c56" stop-opacity="0.96" />
          </linearGradient>
        </defs>

        <path :d="trailPath" class="trail-glow" />
        <path :d="trailPath" class="trail-road" />
        <path :d="trailPath" class="trail-center" />
      </svg>

      <!-- Сяйво на вершині гори (фінал 36 уроку) -->
      <div
        v-if="summitPoint"
        class="summit-beacon"
        :style="{
          position: 'absolute',
          left: `${(summitPoint.x / SVG_W) * 100}%`,
          top: `${summitPoint.y}px`,
        }"
      >
        <q-icon name="auto_awesome" color="amber-3" size="34px" />
      </div>

      <!-- 36 чекпоїнтів уроків -->
      <div class="map-trail__nodes" :style="{ height: trailHeight + 'px' }">
        <button
          v-for="(lesson, idx) in orderedLessons"
          :key="lesson.id"
          type="button"
          class="stop"
          :class="{
            'stop--done': courseStore.isCompleted(lesson.id),
            'stop--locked': !courseStore.isUnlocked(indexOfLesson(lesson.id)),
            'stop--current':
              !courseStore.isCompleted(lesson.id) &&
              courseStore.isUnlocked(indexOfLesson(lesson.id)),
            'stop--summit': idx === orderedLessons.length - 1,
          }"
          :style="stopStyle(idx)"
          :aria-label="getLessonLabel(lesson)"
          @click="openLesson(lesson, indexOfLesson(lesson.id))"
        >
          <span class="stop__circle">
            <q-icon
              v-if="idx === orderedLessons.length - 1 && !courseStore.isCompleted(lesson.id)"
              name="star"
              size="22px"
              color="amber-4"
            />
            <q-icon
              v-else-if="courseStore.isCompleted(lesson.id)"
              name="check"
              size="20px"
              color="dark"
            />
            <q-icon
              v-else-if="!courseStore.isUnlocked(indexOfLesson(lesson.id))"
              name="lock"
              size="16px"
            />
            <span v-else class="stop__num">{{ lesson.lesson_number }}</span>
          </span>

          <span class="stop__label">{{ getLessonLabel(lesson) }}</span>
        </button>

        <!-- Ведмідь біля поточного уроку -->
        <img
          v-if="bearPos"
          ref="bearEl"
          :src="bearSrc"
          alt="Kamuy Bear"
          class="map-bear"
          :style="{ position: 'absolute', left: bearPos.left, top: bearPos.top }"
        />
      </div>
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

    <!-- ТЕСТОВИЙ ШОРТКАТ: завершити всі уроки і показати сцену вершини -->
    <div class="map-test-actions">
      <q-btn
        flat
        dense
        no-caps
        icon="flag"
        class="test-complete-btn"
        :label="t('map.testCompleteAll')"
        :loading="completingAll"
        @click="testCompleteAll"
      />
    </div>

    <BearSummitOverlay v-model="showSummit" @finished="onSummitFinished" />
  </q-page>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useAppStore } from 'src/stores/useAppStore';
import type { LessonRow } from 'src/types/models';
import mountainSrc from 'src/assets/map/mount.jpg';
import bearSrc from 'src/assets/map/bear.png';
import BearSummitOverlay from 'src/components/lesson/BearSummitOverlay.vue';

const courseStore = useCourseStore();
const app = useAppStore();
const router = useRouter();
const { t, locale } = useI18n();
const lockedDialog = ref(false);
const bearEl = ref<HTMLImageElement | null>(null);
const showSummit = ref(false);
const completingAll = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || (en && en.trim()) || '';
  return (en && en.trim()) || (uk && uk.trim()) || '';
}

function getLessonLabel(lesson: LessonRow): string {
  const title = loc(lesson.titleUk, lesson.title);
  return title ? title : '';
}

const orderedLessons = computed<LessonRow[]>(() =>
  [...courseStore.lessons].sort((a, b) => a.lesson_number - b.lesson_number),
);

/* ---------- Геометрія широкої стежки поверх високої гори ---------- */

const SVG_W = 360;
const TOP_PAD = 120; // Відступ під вершину гори
const BOTTOM_PAD = 110; // Відступ біля підніжжя з лісом
const STEP_Y = 56; // Вертикальний крок між уроками (разом ~2190px)

interface Pt {
  x: number;
  y: number;
}

const trailHeight = computed(() => {
  const n = orderedLessons.value.length;
  if (!n) return 1200;
  return TOP_PAD + (n - 1) * STEP_Y + BOTTOM_PAD;
});

/* ---------- Аналітична крива стежки (без Catmull-Rom артефактів) ---------- */

// Широка хвильова доріжка, як у design/ladder.jpg:
//  - знизу (урок 1) — широка хвиля (AMP_MAX), догори плавно звужується
//    до AMP_MIN біля вершини (не до нуля — щоб крива лишалась плавною);
//  - один повний виток — ~10 уроків.
const WAVES = 3.6;
const AMP_MIN = 26;
const AMP_MAX = 132;

/**
 * X кривої для прогресу p: 0 — підніжжя (урок 1), 1 — вершина (урок 36).
 * Це чиста функція — її можна семплити як завгодно щільно, тому крива
 * будується без сплайн-перельотів (які давали петлі/злами).
 */
function curveX(p: number): number {
  const t = Math.pow(p, 1.35); // плавне звуження амплітуди
  const amplitude = AMP_MAX * (1 - t) + AMP_MIN * t;
  // sin(πp) на краях = 0 і похідна там мала: крива плавно «лягає» на вісь
  // біля підніжжя та на вершині — без обриву/гострого кінця.
  const ease = Math.sin(Math.PI * p);
  return SVG_W / 2 + Math.sin(p * Math.PI * 2 * WAVES) * amplitude * ease;
}

/** Y вузла уроку i (i=0 — низ, найбільший y; останній — вершина). */
function nodeY(n: number, i: number): number {
  return TOP_PAD + (n - 1 - i) * STEP_Y;
}

const trailPoints = computed<Pt[]>(() => {
  const n = orderedLessons.value.length;
  if (!n) return [];

  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p = n === 1 ? 1 : i / (n - 1); // 0 = низ, 1 = верх
    pts.push({ x: curveX(p), y: nodeY(n, i) });
  }
  return pts;
});
const summitPoint = computed<Pt | null>(() => {
  const pts = trailPoints.value;
  return pts.length ? pts[pts.length - 1] : null;
});

/**
 * Шлях — ланцюг кубічних Безьє по аналітичній кривій (curveX(p), y(p)).
 * До кожного вузла беремо точний дотичний вектор (похідну аналітично через
 * скінченну різницю), тому крива рівномірно скруглена: без полігональних
 * «сходів» від щільної полілінії та без перельотів Catmull-Rom.
 */
function buildTrailPath(): string {
  const n = orderedLessons.value.length;
  if (!n) return '';
  const spanY = Math.max(1, (n - 1) * STEP_Y);
  // y(p): p=0 — низ (найбільший y), p=1 — вершина (найменший y)
  const yAt = (p: number) => TOP_PAD + (1 - p) * spanY;
  const xAt = (p: number) => curveX(p);

  const segs = 120; // сегментів на всю висоту (≈18px по y)
  const eps = 1e-4;
  let d = `M ${xAt(0).toFixed(2)} ${yAt(0).toFixed(2)}`;

  for (let s = 0; s < segs; s++) {
    const p0 = s / segs;
    const p1 = (s + 1) / segs;
    // Дотичні (dx/dp, dy/dp) на кінцях сегмента
    const t0x = (xAt(Math.min(1, p0 + eps)) - xAt(Math.max(0, p0 - eps))) / (2 * eps);
    const t0y = (yAt(Math.min(1, p0 + eps)) - yAt(Math.max(0, p0 - eps))) / (2 * eps);
    const t1x = (xAt(Math.min(1, p1 + eps)) - xAt(Math.max(0, p1 - eps))) / (2 * eps);
    const t1y = (yAt(Math.min(1, p1 + eps)) - yAt(Math.max(0, p1 - eps))) / (2 * eps);
    const dp = p1 - p0;
    // Контрольні точки: 1/3 довжини сегмента вздовж дотичної
    const c1x = xAt(p0) + (t0x * dp) / 3;
    const c1y = yAt(p0) + (t0y * dp) / 3;
    const c2x = xAt(p1) - (t1x * dp) / 3;
    const c2y = yAt(p1) - (t1y * dp) / 3;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${xAt(p1).toFixed(2)} ${yAt(p1).toFixed(2)}`;
  }
  return d;
}

const trailPath = computed(() => buildTrailPath());

function stopStyle(idx: number): Record<string, string> {
  const pt = trailPoints.value[idx];
  if (!pt) return {};
  return {
    position: 'absolute',
    left: `${(pt.x / SVG_W) * 100}%`,
    top: `${pt.y}px`,
  };
}

const bearPos = computed<{ left: string; top: string } | null>(() => {
  const pts = trailPoints.value;
  const lessons = orderedLessons.value;
  if (!pts.length || !lessons.length) return null;

  const passedCount = lessons.filter((l) => courseStore.isCompleted(l.id)).length;
  const targetIdx = Math.min(lessons.length - 1, passedCount);
  const pt = pts[targetIdx];
  const offsetX = pt.x >= SVG_W / 2 ? -52 : 52;

  return {
    left: `${(Math.max(46, Math.min(SVG_W - 46, pt.x + offsetX)) / SVG_W) * 100}%`,
    top: `${pt.y}px`,
  };
});

/* ---------- Тестовий шорткат: завершити всі уроки ---------- */

async function testCompleteAll() {
  if (completingAll.value) return;
  completingAll.value = true;
  try {
    await courseStore.completeAllLessons(app.activeLang);
    showSummit.value = true;
  } finally {
    completingAll.value = false;
  }
}

function onSummitFinished() {
  void scrollToBear();
}

/* ---------- Навігація та автоскрол до ведмедя ---------- */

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

async function scrollToBear() {
  await nextTick();
  setTimeout(() => {
    bearEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 80);
}

onMounted(async () => {
  await courseStore.loadCourseMap(app.activeLang);
  await scrollToBear();
});

watch(
  () => app.activeLang,
  async (lang) => {
    if (lang && courseStore.loadedLang !== lang) {
      await courseStore.loadCourseMap(lang);
      await scrollToBear();
    }
  },
);
</script>
<style scoped lang="scss">
.map-page {
  position: relative;
  min-height: 100vh;
  overflow-x: hidden;
  /* Нижній відступ не потрібен: q-page-container уже враховує висоту
     фіксованого футера (74px), а зайвий padding показував чорну смугу. */
  padding-bottom: 0;
  background-color: #141c24;
}

.map-top {
  position: sticky;
  top: 0;
  z-index: 10;
  padding: 12px 16px;
  background: rgba(18, 28, 26, 0.88);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);

  &__inner {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  &__title {
    font-size: 1.35rem;
    font-weight: 800;
    line-height: 1.2;
  }

  &__bar {
    margin-top: 8px;
  }

  &__meta {
    display: flex;
    justify-content: space-between;
    font-size: 0.72rem;
    opacity: 0.85;
    margin-top: 4px;
  }
}

/* Статична висока гора розтягується на всю висоту стежки (2190px) */
.map-trail {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  background-size: 100% 100%;
  background-position: center top;
  background-repeat: no-repeat;

  &__veil {
    position: absolute;
    inset: 0;
    background: rgba(15, 23, 42, 0.22);
    pointer-events: none;
  }

  &__svg {
    position: absolute;
    top: 0;
    left: 0;
    width: 100% !important;
    height: 100% !important;
    z-index: 2;
  }

  &__nodes {
    position: relative;
    width: 100%;
    z-index: 3;
  }
}

.trail-glow {
  fill: none;
  stroke: url(#roadGlow);
  stroke-width: 38;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 0 8px rgba(45, 212, 191, 0.65));
}

.trail-road {
  fill: none;
  stroke: url(#roadFill);
  stroke-width: 30;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.trail-center {
  fill: none;
  stroke: rgba(255, 255, 255, 0.25);
  stroke-width: 2;
  stroke-dasharray: 6 10;
  stroke-linecap: round;
}

.summit-beacon {
  /* Зірочка-світіння над вершиною: піднята на 5px вище вузла */
  transform: translate(-50%, calc(-145% - 5px));
  z-index: 4;
  filter: drop-shadow(0 0 12px rgba(251, 191, 36, 0.95));
  animation: pulseGlow 2.2s infinite ease-in-out;
}

.stop {
  transform: translate(-50%, -50%);
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  /* Фіксований бокс, щоб кнопка-чекпоїнт була круглою, а не овалом */
  width: 50px;
  height: 50px;

  &__circle {
    flex: none;
    width: 42px;
    height: 42px;
    aspect-ratio: 1 / 1;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #27272a;
    border: 2.5px solid rgba(255, 255, 255, 0.35);
    color: #e4e4e7;
    font-weight: 800;
    font-size: 0.95rem;
    line-height: 1;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.6);
    transition: transform 0.18s ease;
  }

  &:active &__circle {
    transform: scale(0.94);
  }

  &--done &__circle {
    background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
    border-color: #ecfdf5;
    color: #064e3b;
  }

  &--current &__circle {
    width: 50px;
    height: 50px;
    background: radial-gradient(circle at 30% 30%, #fde68a, #f59e0b);
    border: 3px solid #ffffff;
    color: #451a03;
    font-size: 1.1rem;
    box-shadow:
      0 0 0 6px rgba(251, 191, 36, 0.3),
      0 6px 16px rgba(0, 0, 0, 0.65);
  }

  &--summit &__circle {
    width: 50px;
    height: 50px;
    border-color: #fbbf24;
  }

  &--locked {
    cursor: not-allowed;
  }

  &__label {
    margin-top: 4px;
    padding: 2px 8px;
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #f4f4f5;
    font-size: 0.68rem;
    font-weight: 600;
    max-width: 120px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    /* Назва показується лише при наведенні/фокусі, щоб не захаращувати карту */
    position: absolute;
    top: calc(100% + 4px);
    left: 50%;
    transform: translateX(-50%);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease;
  }

  &:hover &__label,
  &:focus-visible &__label,
  &--current &__label {
    opacity: 1;
  }
}

.map-bear {
  width: 72px;
  height: auto;
  transform: translate(-50%, -62%);
  z-index: 8;
  pointer-events: none;
  filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.7));
  transition:
    left 0.5s cubic-bezier(0.22, 1, 0.36, 1),
    top 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

/* Тестова кнопка завершення всіх уроків (шорткат для перевірки сцени вершини) */
.map-test-actions {
  display: flex;
  justify-content: center;
  padding: 16px 12px 96px;
}

.test-complete-btn {
  color: var(--muted);
  border: 1px dashed var(--line);
  border-radius: 999px;
  font-family: var(--font-ui);
  font-size: 12px;
  opacity: 0.85;
  background: rgba(15, 23, 42, 0.55);
  padding: 4px 12px;
}

.test-complete-btn:hover {
  color: var(--accent);
  border-color: var(--accent);
  opacity: 1;
}

@keyframes pulseGlow {
  0%,
  100% {
    transform: translate(-50%, calc(-145% - 5px)) scale(1);
  }
  50% {
    transform: translate(-50%, calc(-145% - 5px)) scale(1.16);
  }
}
</style>

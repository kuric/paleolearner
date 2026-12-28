<template>
  <q-page class="q-pa-md">
    <!-- Завантаження -->
    <div v-if="lessonStore.loading" class="column items-center q-pa-xl">
      <q-spinner color="accent" size="48px" />
      <div class="q-mt-sm text-muted">{{ t('common.loading') }}</div>
    </div>

    <!-- Помилка -->
    <div v-else-if="lessonStore.error" class="glass-card q-pa-lg text-center">
      <div class="text-h6">{{ t('common.error') }}</div>
      <div class="text-caption text-muted q-mb-md">{{ lessonStore.error }}</div>
      <q-btn class="btn-gold q-px-lg" rounded :label="t('common.retry')" @click="reload" />
    </div>

    <template v-else-if="lessonStore.lesson">
      <!-- Верхній рядок: назад + фаза -->
      <div class="row items-center justify-between q-mb-sm">
        <q-btn flat dense icon="arrow_back" :label="t('common.back')" @click="goBack" />
        <div class="eyebrow">{{ phaseLabel }}</div>
      </div>

      <!-- ТЕСТОВИЙ ШОРТКАТ: завершити урок без вправ (для розробки/перевірки) -->
      <q-btn
        v-if="false"
        class="test-skip-btn full-width q-py-xs q-mb-sm"
        flat
        dense
        icon="fast_forward"
        :label="t('lesson.testFinish')"
        @click="testFinish"
      />

      <!-- Прогрес-бар під час вправ -->
      <template v-if="lessonStore.phase === 'practice'">
        <div class="q-px-xs q-mb-sm">
          <q-linear-progress
            :value="lessonStore.progressPercent"
            color="accent"
            track-color="accent-soft"
            rounded
            size="12px"
          />
        </div>
        <div class="text-caption text-muted q-mb-sm text-center">
          {{ t('lesson.exercise') }} {{ lessonStore.currentIndex + 1 }} {{ t('lesson.of') }}
          {{ lessonStore.totalSteps }}
        </div>
      </template>

      <!-- ФАЗА ТЕОРІЇ -->
      <template v-if="lessonStore.phase === 'theory'">
        <LessonTheoryView :lesson="lessonStore.lesson" />
        <q-btn
          v-if="lessonStore.totalSteps > 0"
          class="btn-gold full-width q-py-md q-mt-lg"
          rounded
          :label="t('lesson.startPractice')"
          @click="lessonStore.startPractice()"
        />
        <div v-else class="glass-card q-pa-md q-mt-md text-center text-caption text-muted">
          {{ t('lesson.noExercises') }}
        </div>
      </template>

      <!-- ФАЗА ВПРАВ -->
      <template v-else-if="lessonStore.phase === 'practice' && exercise">
        <ExImageChoice
          v-if="exercise.type === 'image_choice'"
          :key="'img:' + lessonStore.currentIndex"
          :ainuWord="exercise.prompt"
          :transcription="exercise.transcription"
          :cards="exercise.cards || []"
          :correctKey="exercise.correctKey || ''"
          :langCode="lang"
          @completed="onCorrect"
          @mistake="onMistake"
        />
        <ExChoice
          v-else-if="exercise.type === 'translate_choice' || exercise.type === 'ainu_choice'"
          :key="'choice:' + lessonStore.currentIndex"
          :exercise="exercise"
          :langCode="lang"
          @completed="onCorrect"
          @mistake="onMistake"
        />
        <ExSentenceBuild
          v-else-if="exercise.type === 'sentence_build'"
          :key="'build:' + lessonStore.currentIndex"
          :exercise="exercise"
          :langCode="lang"
          @completed="onCorrect"
          @mistake="onMistake"
        />
        <ExFillBlank
          v-else-if="exercise.type === 'fill_blank'"
          :key="'fill:' + lessonStore.currentIndex"
          :prompt="exercise.prompt"
          :options="exercise.options || []"
          :correct="String(exercise.correct || '')"
          @completed="onCorrect"
          @mistake="onMistake"
        />
        <ExOpenAnswer
          v-else
          :key="'open:' + lessonStore.currentIndex"
          :exercise="exercise"
          :langCode="lang"
          @completed="onOpenDone"
          @mistake="onMistake"
        />
      </template>

      <!-- ФАЗА ПІДСУМКУ -->
      <template v-else-if="lessonStore.phase === 'summary'">
        <LessonSummary
          :stars="lessonStore.starsEarned"
          :xp="lessonStore.xpEarned"
          :learnedWords="lessonStore.learnedWords"
          @done="goToMapWithClimb"
          @restart="restart"
        />
      </template>
    </template>

    <!-- Повноекранна сцена: ведмідь крокує по стежці до наступного чекпоїнту -->
    <BearClimbOverlay
      v-model="showClimb"
      :next-lesson-number="nextLessonNumber"
      :lesson-title="nextLessonTitle"
      @finished="goBack"
    />

    <!-- Повноекранна сцена: ведмідь підіймається на вершину (усі уроки пройдено) -->
    <BearSummitOverlay v-model="showSummit" @finished="goBack" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useLessonStore } from 'src/stores/useLessonStore';
import { useCourseStore } from 'src/stores/useCourseStore';
import { useAppStore } from 'src/stores/useAppStore';
import LessonTheoryView from 'src/components/lesson/LessonTheoryView.vue';
import LessonSummary from 'src/components/lesson/LessonSummary.vue';
import BearClimbOverlay from 'src/components/lesson/BearClimbOverlay.vue';
import BearSummitOverlay from 'src/components/lesson/BearSummitOverlay.vue';
import ExChoice from 'src/components/lesson/exercises/ExChoice.vue';
import ExImageChoice from 'src/components/lesson/exercises/ExImageChoice.vue';
import ExSentenceBuild from 'src/components/lesson/exercises/ExSentenceBuild.vue';
import ExFillBlank from 'src/components/lesson/exercises/ExFillBlank.vue';
import ExOpenAnswer from 'src/components/lesson/exercises/ExOpenAnswer.vue';

const route = useRoute();
const router = useRouter();
const { t, locale } = useI18n();
const lessonStore = useLessonStore();
const courseStore = useCourseStore();
const app = useAppStore();

const lang = computed(() => app.activeLang);
const exercise = computed(() => lessonStore.currentExercise);

/** Оверлей кроку ведмедя після завершення уроку. */
const showClimb = ref(false);
/** Оверлей вершини — коли завершено останній урок курсу. */
const showSummit = ref(false);

function loc(uk?: string | null, en?: string | null): string {
  if (locale.value === 'uk-UA') return (uk && uk.trim()) || (en && en.trim()) || '';
  return (en && en.trim()) || (uk && uk.trim()) || '';
}

/** Номер наступного уроку (для нового чекпоїнта на сцені). */
const nextLessonNumber = computed(() => {
  const current = lessonStore.lesson?.number;
  if (current && current < courseStore.totalLessonsCount) return current + 1;
  return current || 1;
});

/** Назва наступного уроку (або поточного, якщо це останній). */
const nextLessonTitle = computed(() => {
  const lessons = courseStore.lessons;
  const next = lessons.find((l) => l.lesson_number === nextLessonNumber.value);
  if (next) return loc(next.titleUk, next.title);
  const cur = lessonStore.lesson;
  return cur ? loc(cur.titleUk, cur.title) : '';
});

/** «Завершити» на підсумку → спершу показуємо сцену ведмедя, потім мапа. */
async function goToMapWithClimb() {
  if (lessonStore.lesson) {
    // підтягнемо свіжий стан карти (щоб наступний урок уже був розблокований)
    await courseStore.loadCourseMap(app.activeLang);
  }
  // Усі уроки курсу пройдено → показуємо сцену підйому на вершину
  if (courseStore.totalLessonsCount > 0 && !courseStore.nextLesson()) {
    showSummit.value = true;
    return;
  }
  showClimb.value = true;
}

/** Тестовий шорткат: завершити урок без проходження вправ. */
function testFinish() {
  void lessonStore.finishLessonFast();
}

const phaseLabel = computed(() => {
  if (lessonStore.phase === 'theory') return t('lesson.theory');
  if (lessonStore.phase === 'practice') return t('lesson.practice');
  return t('lesson.summary');
});

async function load() {
  const id = String(route.params.id);
  await lessonStore.startLesson(lang.value, id);
}

function reload() {
  void load();
}

function onCorrect() {
  const termKeys = exercise.value?.termKey ? [exercise.value.termKey] : [];
  lessonStore.submitAnswer(true, termKeys);
  void lessonStore.nextStep();
}

function onMistake() {
  lessonStore.submitAnswer(false);
}

function onOpenDone(isCorrect: boolean) {
  if (isCorrect) {
    lessonStore.submitAnswer(true);
  } else {
    lessonStore.submitAnswer(false);
  }
  void lessonStore.nextStep();
}

function goBack() {
  router.push('/map');
}

function restart() {
  lessonStore.reset();
  void load();
}

onMounted(() => {
  void load();
});

watch(
  () => app.activeLang,
  () => {
    if (lessonStore.phase === 'theory' || !lessonStore.lesson) void load();
  },
);
</script>

<style scoped lang="scss">
.test-skip-btn {
  color: var(--muted);
  border: 1px dashed var(--line);
  border-radius: 999px;
  font-family: var(--font-ui);
  font-size: 12px;
  opacity: 0.85;
}
.test-skip-btn:hover {
  color: var(--accent);
  border-color: var(--accent);
  opacity: 1;
}
</style>

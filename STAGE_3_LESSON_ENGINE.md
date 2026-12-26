# Етап 3: Рушій уроків (Lesson Engine) та інтерактивні вправи

## 1. Резолвер локальних медіа та аудіо (`src/composables/useMedia.ts`)

```typescript
import { convertFileSrc } from '@tauri-apps/api/core';
import { appDataDir, join } from '@tauri-apps/api/path';

export function useMedia() {
  async function getPackAssetUrl(langCode: string, relativePath: string): Promise<string> {
    if (!relativePath) return '';
    const base = await appDataDir();
    const fullPath = await join(base, 'packs', langCode, relativePath);
    return convertFileSrc(fullPath);
  }

  async function playPackAudio(langCode: string, relativePath: string, enabled = true) {
    if (!enabled || !relativePath) return;
    const url = await getPackAssetUrl(langCode, relativePath);
    const audio = new Audio(url);
    await audio.play().catch((e) => console.warn('Audio play blocked:', e));
  }

  return { getPackAssetUrl, playPackAudio };
}
```

## 2. Pinia Store активного уроку (`src/stores/useLessonStore.ts`)

```typescript
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { getLanguageDb, initUserDatabase } from 'src/boot/database';

export interface ExerciseItem {
  id: number;
  type: 'match_images' | 'fill_blank' | 'translate_choice';
  payload: any;
}

export const useLessonStore = defineStore('lesson', () => {
  const activeLang = ref<string>('ainu');
  const lessonId = ref<number | null>(null);
  const queue = ref<ExerciseItem[]>([]);
  const currentIndex = ref<number>(0);
  const mistakesCount = ref<number>(0);
  const learnedTermIds = ref<Set<number>>(new Set());
  const startTime = ref<number>(0);
  const isFinished = ref<boolean>(false);

  // Налаштування як у шторці на відео
  const settings = ref({
    sfxEnabled: true,
    autoPlayVoice: true,
    autoCheckAnswers: false,
    autoAdvance: false,
  });

  const currentExercise = computed(() => queue.value[currentIndex.value] || null);
  const progressPercent = computed(() =>
    queue.value.length ? currentIndex.value / queue.value.length : 0
  );

  // 3 зірки за замовчуванням, зменшуються за помилки
  const starsEarned = computed(() => {
    if (mistakesCount.value === 0) return 3;
    if (mistakesCount.value <= 2) return 2;
    return 1;
  });

  async function startLesson(langCode: string, id: number) {
    activeLang.value = langCode;
    lessonId.value = id;
    currentIndex.value = 0;
    mistakesCount.value = 0;
    learnedTermIds.value.clear();
    isFinished.value = false;
    startTime.value = Date.now();

    const db = await getLanguageDb(langCode);
    const rows = await db.select<any[]>(
      'SELECT id, type, payload_json FROM exercises WHERE lesson_id = ? ORDER BY order_index ASC',
      [id]
    );

    queue.value = rows.map((r) => ({
      id: r.id,
      type: r.type,
      payload: JSON.parse(r.payload_json),
    }));
  }

  function submitAnswer(isCorrect: boolean, termIdsInExercise: number[] = []) {
    if (isCorrect) {
      termIdsInExercise.forEach((id) => learnedTermIds.value.add(id));
    } else {
      mistakesCount.value++;
      // Повертаємо помилкове завдання в кінець черги для закріплення
      if (currentExercise.value) {
        queue.value.push({ ...currentExercise.value });
      }
    }
  }

  async function nextStep() {
    if (currentIndex.value + 1 < queue.value.length) {
      currentIndex.value++;
    } else {
      await finishLesson();
    }
  }

  async function finishLesson() {
    isFinished.value = true;
    const durationSec = Math.round((Date.now() - startTime.value) / 1000);
    const today = new Date().toISOString().slice(0, 10);
    const userDb = await initUserDatabase();

    await userDb.execute(
      `INSERT INTO user_lessons (lang_code, lesson_id, stars, completed_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(lang_code, lesson_id) DO UPDATE SET
       stars = MAX(stars, excluded.stars), completed_at = excluded.completed_at`,
      [activeLang.value, lessonId.value, starsEarned.value]
    );

    for (const termId of learnedTermIds.value) {
      await userDb.execute(
        `INSERT INTO user_terms (lang_code, term_id, mastery_level, next_review_at)
         VALUES (?, ?, 1, datetime('now', '+1 day'))
         ON CONFLICT(lang_code, term_id) DO UPDATE SET
         mastery_level = MIN(5, mastery_level + 1)`,
        [activeLang.value, termId]
      );
    }

    await userDb.execute(
      `INSERT INTO daily_activity (activity_date, lang_code, xp_earned, time_spent_sec)
       VALUES (?, ?, 20, ?)
       ON CONFLICT(activity_date) DO UPDATE SET
       xp_earned = xp_earned + 20, time_spent_sec = time_spent_sec + excluded.time_spent_sec`,
      [today, activeLang.value, durationSec]
    );
  }

  return {
    activeLang,
    currentExercise,
    progressPercent,
    starsEarned,
    settings,
    isFinished,
    learnedTermIds,
    startLesson,
    submitAnswer,
    nextStep,
  };
});
```

## 3. Компонент вправи «4 картинки + Слово» (`src/components/lesson/exercises/ExMatchImages.vue`)

Підтримує як **Drag & Drop**, так і **клік по слову -> клік по картинці** (ідеально для смартфонів і миші).

```vue
<template>
  <div class="column items-center q-pa-md full-height justify-between">
    <div class="text-subtitle1 text-center q-mb-sm">
      Перемістіть слово до вірної відповіді:
    </div>

    <!-- Сітка 2x2 карток -->
    <div class="row q-col-gutter-md full-width" style="max-width: 440px">
      <div v-for="card in cards" :key="card.id" class="col-6">
        <div
          class="glass-card column items-center q-pa-sm cursor-pointer transition-generic"
          :class="{
            'bg-positive': card.matched,
            'bg-negative': card.wrongShake
          }"
          @click="handleCardTap(card)"
          @dragover.prevent
          @drop="handleDrop(card)"
        >
          <q-img :src="card.imageUrl" ratio="1" class="rounded-borders" style="width: 110px" />
          <div class="text-weight-bold q-mt-sm text-body1">{{ card.target_text }}</div>
          <div v-if="card.matched" class="text-caption text-white">
            {{ card.translation_uk }}
          </div>
        </div>
      </div>
    </div>

    <!-- Поточний плаваючий чіп перекладу -->
    <div v-if="currentChip" class="q-my-md">
      <div
        draggable="true"
        @dragstart="draggedId = currentChip.id"
        class="bg-deep-purple-5 text-white q-px-lg q-py-sm rounded-borders text-h6 shadow-4 cursor-grab"
      >
        {{ currentChip.translation_uk }}
        <q-icon name="drag_indicator" size="xs" class="q-ml-xs" />
      </div>
    </div>

    <q-btn
      v-if="allMatched"
      color="positive"
      class="full-width q-py-md text-weight-bold"
      rounded
      label="Продовжити"
      @click="\$emit('completed', true)"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useMedia } from 'src/composables/useMedia';

const props = defineProps<{ cardsData: any[]; langCode: string }>();
const emit = defineEmits(['completed', 'mistake']);
const { playPackAudio } = useMedia();

const cards = ref(props.cardsData.map((c) => ({ ...c, matched: false, wrongShake: false })));
const remainingQueue = ref([...props.cardsData].sort(() => Math.random() - 0.5));
const draggedId = ref<number | null>(null);

const currentChip = computed(() => remainingQueue.value[0] || null);
const allMatched = computed(() => cards.value.every((c) => c.matched));

function checkMatch(card: any) {
  if (!currentChip.value || card.matched) return;

  if (card.id === currentChip.value.id) {
    card.matched = true;
    playPackAudio(props.langCode, card.audio_path, true);
    remainingQueue.value.shift();
  } else {
    card.wrongShake = true;
    emit('mistake');
    setTimeout(() => (card.wrongShake = false), 500);
  }
}

function handleCardTap(card: any) {
  checkMatch(card);
}

function handleDrop(card: any) {
  if (draggedId.value === currentChip.value?.id) {
    checkMatch(card);
  }
}
</script>
```

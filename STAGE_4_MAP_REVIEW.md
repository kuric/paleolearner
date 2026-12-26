# Етап 4: Карта категорій, Щоденний календар та Повторення

## 1. Pinia Store курсу (`src/stores/useCourseStore.ts`)

```typescript
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { getLanguageDb, initUserDatabase } from 'src/boot/database';

export const useCourseStore = defineStore('course', () => {
  const categories = ref<any[]>([]);
  const completedLessonIds = ref<Set<number>>(new Set());
  const totalLessonsCount = ref<number>(0);

  const completionPercentage = computed(() => {
    if (!totalLessonsCount.value) return 0;
    return Math.round((completedLessonIds.value.size / totalLessonsCount.value) * 100);
  });

  async function loadCourseMap(langCode: string) {
    const langDb = await getLanguageDb(langCode);
    const userDb = await initUserDatabase();

    const cats = await langDb.select<any[]>('SELECT * FROM categories ORDER BY order_index ASC');
    const lessons = await langDb.select<any[]>('SELECT * FROM lessons ORDER BY order_index ASC');
    const done = await userDb.select<any[]>(
      'SELECT lesson_id, stars FROM user_lessons WHERE lang_code = ?',
      [langCode]
    );

    totalLessonsCount.value = lessons.length;
    completedLessonIds.value = new Set(done.map((d) => d.lesson_id));

    categories.value = cats.map((cat) => {
      const catLessons = lessons.filter((l) => l.category_id === cat.id);
      const isCompleted =
        catLessons.length > 0 && catLessons.every((l) => completedLessonIds.value.has(l.id));
      return {
        ...cat,
        lessons: catLessons,
        isCompleted,
      };
    });
  }

  return {
    categories,
    completedLessonIds,
    totalLessonsCount,
    completionPercentage,
    loadCourseMap,
  };
});
```

## 2. Звивиста карта категорій (`src/pages/MapPage.vue`)

```vue
<template>
  <q-page class="q-pa-md">
    <!-- Верхня панель статистики курсу (як у референсі: Завершення %, Категорії, Уроки) -->
    <div class="glass-card row justify-around q-pa-md q-mb-lg text-center">
      <div>
        <div class="text-caption text-grey-3">Завершення</div>
        <div class="text-h6 text-weight-bold">{{ courseStore.completionPercentage }}%</div>
      </div>
      <div>
        <div class="text-caption text-grey-3">Категорії</div>
        <div class="text-h6 text-weight-bold">
          {{ completedCategoriesCount }}/{{ courseStore.categories.length }}
        </div>
      </div>
      <div>
        <div class="text-caption text-grey-3">Уроки</div>
        <div class="text-h6 text-weight-bold">
          {{ courseStore.completedLessonIds.size }}/{{ courseStore.totalLessonsCount }}
        </div>
      </div>
    </div>

    <!-- Звивиста стежка категорій -->
    <div class="column items-center q-gutter-y-xl q-pb-xl">
      <div
        v-for="(cat, idx) in courseStore.categories"
        :key="cat.id"
        class="row items-center full-width"
        :class="idx % 2 === 0 ? 'justify-start q-pl-lg' : 'justify-end q-pr-lg'"
      >
        <div class="column items-center cursor-pointer" @click="openCategorySheet(cat)">
          <div class="relative-position">
            <q-avatar size="84px" class="glass-card shadow-6">
              <img :src="cat.resolvedIcon" />
            </q-avatar>
            <q-badge
              v-if="cat.isCompleted"
              floating
              rounded
              color="positive"
              icon="check"
            />
          </div>
          <div class="text-subtitle1 text-weight-bold q-mt-xs">{{ cat.title_uk }}</div>
        </div>
      </div>
    </div>

    <!-- Модалка списку уроків обраної категорії -->
    <q-dialog v-model="categoryDialog" position="bottom">
      <q-card class="bg-deep-purple-10 text-white rounded-borders q-pa-md" style="width: 100%">
        <div class="text-h6 q-mb-md">{{ selectedCategory?.title_uk }}</div>
        <q-list separator dark>
          <q-item
            v-for="lesson in selectedCategory?.lessons"
            :key="lesson.id"
            clickable
            v-ripple
            @click="\$router.push(`/lesson/${lesson.id}`)"
          >
            <q-item-section>
              <q-item-label class="text-weight-bold">{{ lesson.title_uk }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-icon
                :name="courseStore.completedLessonIds.has(lesson.id) ? 'star' : 'play_circle'"
                color="amber"
              />
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>
    </q-dialog>
  </q-page>
</template>
```

## 3. Сторінка Повторення та Словник (`src/pages/ReviewPage.vue`)

Реалізує:
* Живий пошук по базі слів мови (айну, чольті тощо).
* Фільтр «Збережено» (закладки).
* Кнопку **«Відтворити все»** для послідовного аудіо-прослуховування карток.

```vue
<template>
  <q-page class="q-pa-md">
    <q-input
      v-model="searchQuery"
      filled
      dark
      rounded
      placeholder="Пошук слова або перекладу..."
      class="q-mb-md"
    >
      <template #prepend><q-icon name="search" /></template>
    </q-input>

    <!-- Блок Збережене -->
    <div
      class="glass-card q-pa-md q-mb-md row items-center justify-between cursor-pointer"
      @click="onlyBookmarked = !onlyBookmarked"
    >
      <div class="row items-center q-gutter-x-sm">
        <q-icon name="bookmark" color="amber" size="24px" />
        <span class="text-weight-bold">Збережено</span>
      </div>
      <q-badge color="deep-purple-5" :label="bookmarkedCount" />
    </div>

    <!-- Заголовок + Відтворити все -->
    <div class="row items-center justify-between q-mb-sm">
      <div class="text-caption text-grey-3">
        УСІ ТЕРМІНИ ({{ filteredTerms.length }})
      </div>
      <q-btn
        flat
        dense
        color="amber"
        icon-right="play_arrow"
        label="Відтворити все"
        @click="playAllTerms"
      />
    </div>

    <!-- Список карток слів -->
    <div class="column q-gutter-y-sm">
      <div
        v-for="term in filteredTerms"
        :key="term.id"
        class="glass-card q-pa-md row items-center justify-between"
      >
        <div>
          <div class="text-weight-bold text-body1">{{ term.target_text }}</div>
          <div v-if="term.transcription" class="text-caption text-amber-3">
            [{{ term.transcription }}]
          </div>
          <div class="text-body2 text-grey-3">{{ term.translation_uk }}</div>
        </div>

        <div class="row q-gutter-x-xs">
          <q-btn round flat icon="volume_up" @click="playSingle(term.audio_path)" />
          <q-btn
            round
            flat
            :icon="term.is_bookmarked ? 'bookmark' : 'bookmark_border'"
            :color="term.is_bookmarked ? 'amber' : 'white'"
            @click="toggleBookmark(term)"
          />
        </div>
      </div>
    </div>
  </q-page>
</template>
```

# Оновлений план розробки: **PaleoQuest** (Двомовний UK/EN | Single-Language MVP -> Multi-Language)

## Загальна стратегія

1. **Повна двомовність (Українська / Англійська):**
   - **Інтерфейс (UI):** Підключення `vue-i18n` (`src/i18n/uk-UA.ts` та `src/i18n/en-US.ts`) із миттєвим перемиканням мови та збереженням вибору користувача.
   - **Контент курсу (Динамічний мапінг із БД):** Усі компоненти рендерять контент залежно від поточної мови інтерфейсу (`locale === 'uk-UA'`), автоматично обираючи відповідні поля з вашої SQLite-бази (з фолбеком на англійську, якщо українське поле порожнє):
     - `lessons`: `titleUk` / `title`, `subtitleUk` / `subtitle`, `summaryUk` / `summary`, `objectivesUk` / `objectives`, `sections[].headingUk` / `heading`, `sections[].paragraphsUk` / `paragraphs`.
     - `ainu-lexicon`: `uk` / `dictTranslation`.
     - `texts`: `nameUa` / `nameEn`, `outlineUa` / `outlineEn`, `lines[].translationUkrainian` / `translation`, `tokens[].ukrainian` / `named`.
2. **Фаза 1 (Етапи 1–4): Мономовний запуск (Мова вивчення: Айну).**
   - Вбудована база `ainu.sqlite` у `src-tauri/resources/ainu.sqlite`.
3. **Фаза 2 (Етап 5): Мультимовне розширення (Чольті, Науатль, Давньоєгипетська).**
   - Імпорт додаткових `.sqlite` баз і перемикач курсів.

---

## Оновлена структура папок (Двомовний каркас + Фаза 1: Айну)

```text
paleo-quest/
├── src-tauri/
│   ├── resources/
│   │   └── ainu.sqlite              # Ваша готова двомовна база даних мови айну
│   ├── capabilities/
│   │   └── default.json             # Дозволи sql та fs
│   └── tauri.conf.json              # Реєстрація resources: ["resources/ainu.sqlite"]
│
├── src/
│   ├── boot/
│   │   ├── database.ts              # Підключення до ainu.sqlite та user_progress.sqlite
│   │   └── i18n.ts                  # Ініціалізація vue-i18n (визначення мови пристрою / localStorage)
│   ├── i18n/
│   │   ├── index.ts
│   │   ├── uk-UA.ts                 # Усі тексти інтерфейсу українською
│   │   └── en-US.ts                 # Усі тексти інтерфейсу англійською
│   ├── composables/
│   │   └── useLocalizedContent.ts   # Хелпер вибору поля з БД (UK vs EN) + фолбек
│   ├── services/
│   │   ├── CourseDatabaseService.ts # Читання lessons, datasets (lexicon/stats), texts
│   │   └── ExerciseGenerator.ts     # Генерація вправ (завдання та варіанти мовою інтерфейсу)
│   ├── stores/
│   │   ├── useAppStore.ts           # Поточна мова UI ('uk-UA' | 'en-US'), налаштування звуку
│   │   ├── useCourseStore.ts        # Список 36 уроків, групування за level, прогрес
│   │   ├── useLessonStore.ts        # Стан уроку (теорія -> вправи -> підсумки)
│   │   ├── useLexiconStore.ts       # Пошук по лемах (працює по UK, EN та Айну одночасно)
│   │   ├── useTextsStore.ts         # 38 текстів, інтерактивний розбір морфем
│   │   └── useUserStore.ts          # Стрік днів, календар активності, XP, досягнення
│   ├── pages/
│   │   ├── HomePage.vue             # Вкладка 1: Поточний урок + Щоденний челендж + Календар
│   │   ├── MapPage.vue              # Вкладка 2: Карта 36 уроків
│   │   ├── ReviewPage.vue           # Вкладка 3: Словник (1385 лем) + Закладки
│   │   ├── TextsPage.vue            # Вкладка 4: Читання текстів з клікабельними морфемами
│   │   ├── ProfilePage.vue          # Вкладка 5: Статистика, перемикач мови UI (UK/EN), бейджі
│   │   └── LessonRunnerPage.vue     # Повноекранний режим уроку
│   └── components/
│       └── lesson/
│           ├── LessonTheoryView.vue # Рендер двомовної теорії уроку
│           ├── ExLexiconMatch.vue   # Зіставлення леми (ainu) з перекладом (uk або en)
│           ├── ExSentenceBuild.vue  # Складання речення з токенів за перекладом (uk або en)
│           ├── ExMorphemeCloze.vue  # Заповнення пропуску у реченні
│           └── LessonSummary.vue    # Підсумки уроку та граматична таблиця
```

---

## Поетапний план реалізації

### Етап 1: Інфраструктура, `vue-i18n` та підключення `ainu.sqlite` (Тиждень 1)

- **Мета:** Налаштувати двомовну оболонку (UK/EN) та роботу з базою даних.
- **Кроки:**
  1. Ініціалізація проєкту Quasar + Tauri v2 (`tauri-plugin-sql`, `tauri-plugin-fs`).
  2. Налаштування `src/boot/i18n.ts`, створення словників інтерфейсу `uk-UA.ts` та `en-US.ts`, а також композабла `useLocalizedContent.ts` для безшовного перемикання даних із БД.
  3. Підключення `ainu.sqlite` (із `src-tauri/resources/`) та створення `user_progress.sqlite`.
  4. Налаштування `MainLayout.vue` (верхній статус-бар, швидкий перемикач мови **UA / EN**, нижня навігація на 5 вкладок).

### Етап 2: Двомовна карта курсу та екран Теорії (Тиждень 2)

- **Мета:** Відобразити 36 уроків із таблиці `lessons` та теоретичні секції обраною мовою.
- **Кроки:**
  1. Реалізація `MapPage.vue`: групування уроків за рівнями (`level`), відображення назв та описів українською або англійською.
  2. Реалізація `LessonTheoryView.vue`: виведення `titleUk`/`title`, `ainuKana`, цілей уроку (`objectivesUk`/`objectives`) та параграфів (`sections`) із можливістю перемкнути мову прямо під час читання.

### Етап 3: Двомовний рушій вправ (`ExerciseGenerator.ts`) (Тижні 3–4)

- **Мета:** Автоматично генерувати вправи, де підказки та переклади відповідають мові інтерфейсу (UK або EN).
- **Кроки:**
  1. Адаптація `ExerciseGenerator.ts`: підбір перекладів з `ainu-lexicon` (`uk` або `dictTranslation`) та речень із `texts.lines` (`translationUkrainian` або `translation`).
  2. Реалізація вправ `ExLexiconMatch.vue`, `ExSentenceBuild.vue` та `ExMorphemeCloze.vue`.
  3. Реалізація `LessonSummary.vue` (зірки, XP, список вивчених слів із перекладом обраною мовою, збереження прогресу в `user_progress.sqlite`).

### Етап 4: Двомовний Словник, Читанка текстів та Профіль (Тиждень 5)

- **Мета:** Завершити всі 5 вкладок для мови айну.
- **Кроки:**
  1. **Словник (`ReviewPage.vue`):** Пошук одночасно за лемою айну, українським (`uk`) та англійським (`dictTranslation`) перекладами; вкладка «Збережено».
  2. **Читанка (`TextsPage.vue`):** Список 38 текстів із двомовними заголовками та анотаціями (`nameUa`/`nameEn`, `outlineUa`/`outlineEn`). При читанні — клік по токену показує переклад морфеми мовою інтерфейсу + глосу (`gloss`).
  3. **Головна та Профіль (`HomePage.vue`, `ProfilePage.vue`):** Щоденний челендж, календар активності, статистика з `ainu-stats`, перемикач мови інтерфейсу (Українська / English) та налаштування.

### Етап 5: Масштабування на інші мови (Чольті, Науатль, Давньоєгипетська) (Тиждень 6)

- **Мета:** Перетворити застосунок на мультимовну платформу.
- **Кроки:**
  1. Додавання `lang_code` до таблиць `user_progress.sqlite`.
  2. Додавання менеджера мовних пакетів (імпорт будь-якої `.sqlite` бази зі структурою `lessons` / `datasets` / `texts`) та перемикача курсів у верхньому лівому куті.

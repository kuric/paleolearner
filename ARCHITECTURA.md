# Концепт та архітектура застосунку: **AynuItak / LinguaFlow** (Tauri v2 + Quasar + Vue 3)

## 1. Концепт продукту
Гейміфікований мобільний та десктопний застосунок для інтерактивного вивчення малоресурсних, зникаючих та стародавніх мов (**айну, чольті, науатль, давньоєгипетська, давньогрецька** тощо) за принципом мікронавчання (5–10 хвилин на день).

### Ключові фічі (за референсом):
1. **Мультимовність та локалізація інтерфейсу:** Перемикання між мовами вивчення (збереження окремого прогресу, статистики та стріку для кожної мови).
2. **Інтерактивна карта навчання (Learning Path):** Тематичні модулі («Привіт», «Базовий словник», «Їжа та напої», «У літаку» тощо), розбиті на короткі уроки + підсумковий тест категорії.
3. **Механіка вправ (Lesson Engine):**
   * *Drag & Drop / Tap-to-match:* перетягування перекладу на картку із зображенням та аудіо.
   * *Конструктор речень / Заповнення пропусків:* вибір правильного слова у контексті речення.
   * *Аудіювання та TTS/Озвучка:* відтворення вимови слів і фраз (підтримка локальних `.opus` файлів у `audio/`, або генерації).
4. **Щоденний урок та Календар прогресу (Daily Streak):**
   * Система щоденних завдань із таймером до наступного уроку.
   * Інтерактивний календар активності за місяць + щотижневі тести та місячний челендж.
   * Екран підсумків уроку: візуалізація вивчених слів, список фраз та інтерактивна граматична картка (відмінювання дієслів за особами та часами: *Минуле / Сучасність / Майбутнє*).
5. **Словник та Повторення (Review & SRS):**
   * Пошук по всіх вивчених термінах.
   * Вкладка «Збережено» (обрані слова/фрази).
   * Режим «Відтворити все» (аудіо-плеєр карток для пасивного повторення).
6. **Профіль та Гейміфікація:**
   * Підрахунок XP (очок), витраченого часу, кількості вивчених слів, відсотка завершення курсу.
   * Система досягнень (Бейджі: «Страйк-майстер», «Майстер уроків» тощо).
   * *Опціонально:* Локальні лідери або синхронізація через легкий бекенд (Supabase / PocketBase), при цьому **100% основного функціоналу працює повністю офлайн**.

---

## 2. Технологічний стек
* **Frontend Framework:** Vue 3 (Composition API, `<script setup>`, TypeScript)
* **UI Framework:** Quasar Framework v2 (адаптація під Mobile-first дизайн, темна/фіолетова тема, анімації переходів)
* **State Management:** Pinia (модульні стори для прогресу, активного уроку, словника та налаштувань)
* **Desktop & Mobile Wrapper:** **Tauri v2** (підтримка Android, Linux, Windows, macOS з єдиної кодової бази)
* **Локальна база даних:** `tauri-plugin-sql` (SQLite) — для зберігання контенту мовних пакетів (або імпорту зовнішніх `.sqlite` баз) та прогресу користувача
* **Аудіо:** HTML5 Web Audio API / Howler.js + `tauri-plugin-fs` для програвання локальних звукових файлів з директорії даних застосунку
* **Анімації:** Vue `<TransitionGroup>`, CSS Keyframes, `@formkit/auto-animate` або `gsap` для плавної карти курсу та drag-and-drop

---

## 3. Архітектура даних (SQLite Schema)

Дані розділяються на **Контентні пакети** (окрема БД або таблиці для кожної мови: `ainu.sqlite`, `cholti.sqlite`) та **БД користувача** (`user_progress.sqlite`), щоб можна було легко оновлювати курси або підвантажувати нові мови без втрати прогресу.

### 3.1. Контентна БД (Мовний пакет)
```sql
-- Метадані мови
CREATE TABLE language_meta (
    code TEXT PRIMARY KEY,          -- 'ainu', 'cholti', 'nahuatl'
    name_uk TEXT NOT NULL,          -- 'Айну'
    name_en TEXT NOT NULL,          -- 'Ainu'
    native_name TEXT,               -- 'Айну ітак'
    flag_icon TEXT,                 -- шлях до SVG
    total_words INTEGER DEFAULT 0,
    total_lessons INTEGER DEFAULT 0
);

-- Категорії на карті (Привіт, Родина, У літаку...)
CREATE TABLE categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_index INTEGER NOT NULL,
    title_uk TEXT NOT NULL,
    title_en TEXT NOT NULL,
    icon_asset TEXT NOT NULL,       -- 3D/SVG іконка для карти
    is_locked_by_default BOOLEAN DEFAULT 0
);

-- Уроки всередині категорії (Урок 1, Урок 2, Підсумковий тест)
CREATE TABLE lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL,
    order_index INTEGER NOT NULL,
    title_uk TEXT NOT NULL,
    title_en TEXT NOT NULL,
    type TEXT DEFAULT 'regular',    -- 'regular' | 'quiz' | 'daily'
    xp_reward INTEGER DEFAULT 20,
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

-- Словникова база (Терміни, фрази, медіа)
CREATE TABLE terms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_text TEXT NOT NULL,      -- Слово мовою оригіналу (напр. чольті / айну)
    transcription TEXT,             -- МФА або практична транскрипція
    translation_uk TEXT NOT NULL,
    translation_en TEXT NOT NULL,
    audio_path TEXT,                -- Відносний шлях: 'audio/ainu/word_01.ogg'
    image_path TEXT,                -- Відносний шлях: 'images/common/suitcase.png'
    part_of_speech TEXT             -- 'noun', 'verb', 'phrase'
);

-- Завдання (кроки) всередині уроку
CREATE TABLE exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lesson_id INTEGER NOT NULL,
    order_index INTEGER NOT NULL,
    type TEXT NOT NULL,             -- 'match_images' | 'fill_blank' | 'translate_choice' | 'audio_select'
    prompt_term_id INTEGER,         -- Основне слово/речення завдання
    payload_json TEXT NOT NULL,     -- JSON з варіантами відповідей, ID термінів-дистракторів
    FOREIGN KEY (lesson_id) REFERENCES lessons(id)
);

-- Граматичні таблиці (для екрану підсумків уроку)
CREATE TABLE grammar_conjugations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    term_id INTEGER NOT NULL,       -- Посилання на дієслово
    tense TEXT NOT NULL,            -- 'past' | 'present' | 'future'
    person_code TEXT NOT NULL,      -- '1sg', '2sg', '3sg', '1pl', '2pl', '3pl'
    pronoun_target TEXT,
    form_target TEXT NOT NULL,
    translation_uk TEXT NOT NULL,
    audio_path TEXT,
    FOREIGN KEY (term_id) REFERENCES terms(id)
);
```

### 3.2. БД Користувача (`user_progress.sqlite`)
```sql
-- Прогрес по уроках
CREATE TABLE user_lessons (
    lang_code TEXT NOT NULL,
    lesson_id INTEGER NOT NULL,
    stars INTEGER DEFAULT 0,        -- 0..3 зірки
    completed_at DATETIME,
    PRIMARY KEY (lang_code, lesson_id)
);

-- Вивчені та збережені терміни (SRS - інтервальне повторення)
CREATE TABLE user_terms (
    lang_code TEXT NOT NULL,
    term_id INTEGER NOT NULL,
    is_bookmarked BOOLEAN DEFAULT 0,
    mastery_level INTEGER DEFAULT 0, -- 0..5
    next_review_at DATETIME,
    PRIMARY KEY (lang_code, term_id)
);

-- Щоденна активність (для календаря та стріку)
CREATE TABLE daily_activity (
    activity_date DATE PRIMARY KEY,  -- '2026-12-26'
    lang_code TEXT NOT NULL,
    xp_earned INTEGER DEFAULT 0,
    time_spent_sec INTEGER DEFAULT 0,
    daily_lesson_done BOOLEAN DEFAULT 0
);

-- Досягнення
CREATE TABLE user_achievements (
    achievement_id TEXT PRIMARY KEY,
    unlocked_at DATETIME,
    progress_value INTEGER DEFAULT 0
);
```

---

## 4. Структура папок проєкту (Quasar + Tauri v2)

```text
aynu-itak/
├── src-tauri/                      # Rust бекенд Tauri v2
│   ├── capabilities/               # Дозволи Tauri v2 (sql, fs, dialog)
│   │   └── default.json
│   ├── gen/                        # Автогенеровані проєкти Android / iOS
│   ├── icons/                      # Іконки застосунку
│   ├── src/
│   │   ├── lib.rs                  # Ініціалізація плагінів (sql, fs, path)
│   │   └── main.rs
│   ├── Cargo.toml                  # Залежності Rust (tauri-plugin-sql, tauri-plugin-fs)
│   └── tauri.conf.json             # Конфігурація вікна, bundle, ресурсів
│
├── src/                            # Vue 3 + Quasar Frontend
│   ├── assets/                     # Статичні SVG, шрифти, анімації, звуки UI (кліки — синтез WebAudio)
│   │   └── img/
│   ├── boot/                       # Ініціалізація Quasar
│   │   ├── database.ts             # Підключення до SQLite через Tauri API
│   │   └── i18n.ts                 # Локалізація інтерфейсу (UK / EN)
│   ├── components/
│   │   ├── common/
│   │   │   ├── TopStatusBar.vue    # Прапорець мови, вогник стріку (537 днів), подарунок
│   │   │   └── BottomNavBar.vue    # Нижня навігація (5 вкладок)
│   │   ├── home/
│   │   │   ├── CurrentLessonCard.vue # 3D-картка поточного уроку + кнопка "Розпочати"
│   │   │   ├── DailyLessonWidget.vue # Віджет щоденного уроку з таймером
│   │   │   └── CalendarModal.vue     # Модалка календаря активності та челенджів
│   │   ├── map/
│   │   │   ├── CoursePath.vue        # Звивиста стежка категорій
│   │   │   └── CategoryNode.vue      # Вузол категорії (іконка, галочка, модалка уроків)
│   │   ├── lesson/
│   │   │   ├── LessonHeader.vue      # Прогрес-бар уроку, 3 зірки, кнопка паузи
│   │   │   ├── LessonPauseSheet.vue  # Шторка налаштувань (звук, автоперевірка, вихід)
│   │   │   ├── exercises/
│   │   │   │   ├── ExMatchImages.vue # Перетягування слова на 4 картинки
│   │   │   │   ├── ExFillBlank.vue   # Вибір слова у реченні з аудіо
│   │   │   │   └── ExAudioMatch.vue  # Вибір перекладу на слух
│   │   │   └── LessonSummary.vue     # Екран результатів: хмара слів, фрази, граматика
│   │   ├── review/
│   │   │   ├── TermCard.vue          # Картка слова з кнопкою озвучки та закладки
│   │   │   └── AudioPlayerBar.vue    # Режим "Відтворити все"
│   │   └── profile/
│   │       ├── StatsOverview.vue     # Прогрес %, час, слова, XP
│   │       ├── AchievementsGrid.vue  # Сітка бейджів
│   │       └── LanguageStatsCard.vue # Статистика конкретної мови
│   ├── composables/
│   │   ├── useAudio.ts             # Відтворення озвучки слів та SFX з урахуванням налаштувань
Будьте обачні, використовуючи код.
│   │   ├── useAssetUrl.ts          # Конвертація локальних шляхів (convertFileSrc у Tauri)
│   │   └── useLanguagePack.ts      # Логіка імпорту/оновлення .sqlite пакетів мов
│   ├── layouts/
│   │   ├── MainLayout.vue          # Основний лейаут (TopStatusBar + RouterView + BottomNavBar)
│   │   └── LessonLayout.vue        # Повноекранний лейаут без нижнього меню для проходження уроку
│   ├── pages/
│   │   ├── HomePage.vue            # Вкладка 1: Вивчення (поточний урок + щоденний)
│   │   ├── MapPage.vue             # Вкладка 2: Навчання (карта всіх категорій)
│   │   ├── ReviewPage.vue          # Вкладка 3: Повторення (пошук, збережене, аудіо-режим)
│   │   ├── ProfilePage.vue         # Вкладка 4: Профіль (статистика, досягнення, налаштування)
│   │   ├── LeaderboardPage.vue     # Вкладка 5: Лідери / Спільнота (або імпорт пакетів)
│   │   └── LessonRunnerPage.vue    # Сторінка активного уроку
│   ├── router/
│   │   └── routes.ts
│   ├── stores/
│   │   ├── useAppStore.ts          # Активна мова, налаштування (SFX, автоперевірка, мова UI)
│   │   ├── useCourseStore.ts       # Категорії, уроки, відкриття наступних рівнів
│   │   ├── useLessonStore.ts       # Стан активного уроку (кроки, помилки, зірки, XP)
│   │   ├── useReviewStore.ts       # Список вивчених термінів, пошук, закладки
│   │   └── useUserStore.ts         # Стрік, календар, загальний XP, бейджі
│   ├── types/
│   │   └── models.ts               # TypeScript інтерфейси (Term, Lesson, Exercise, UserStats)
│   └── css/
│       └── app.scss                # Кастомні стилі, фіолетові градієнти, змінні кольорів
│
├── tools/                          # Утиліти для підготовки контенту (Python / Node.js)
│   └── pack_builder.py             # Скрипт конвертації JSON/CSV словників у .sqlite пакет
├── package.json
└── quasar.config.ts
```

5. Ключові архітектурні рішення для Tauri v2


5.1. Завантаження локальних медіафайлів (Аудіо та Картинки)

Оскільки мовні пакети можуть містити тисячі аудіофайлів вимови (для айну, чольті, науатль), їх не варто вшивати у JS-бандл Vite (це перевантажить пам'ять при збірці).
• Рішення: зберігати аудіо у `public/audio/*.opus` (24 kbps Opus, ~15 МБ на 3708 фраз) — Quasar копіює його в `dist/spa/audio`, а Tauri вбудовує у `frontendDist` як embedded-асети (на Android — у `libaynu_itak.so`).
• Фронтенд читає їх `fetch()`/`new URL(relativePath, document.baseURI)` — однаково у браузері й Tauri, без `convertFileSrc`. Імпортований користувачем пакет — у `AppData/packs/<lang_code>/` (фолбек у `useMedia.ts`).

5.2. Налаштування Tauri v2 Plugins (Cargo.toml та capabilities)

Для роботи бази даних та файлової системи у src-tauri/Cargo.toml підключаються офіційні плагіни v2:
• tauri-plugin-sql (з фічею sqlite)
• tauri-plugin-fs
• tauri-plugin-dialog (для імпорту власних .sqlite пакетів мов користувачем)

5.3. Логіка оцінювання уроку (useLessonStore.ts)

Як у референсі:
• Урок починається з 3 зірок.
• За кожну помилку у вправі знімається частина шкали або 1 зірка (мінімум 1 зірка за завершення).
• Помилкові вправи додаються в кінець черги поточного уроку (механіка Mistake Review), щоб користувач гарантовано закріпив слово перед завершенням.
• Після фінішу викликається транзакція в user_progress.sqlite: оновлюються зірки уроку, додаються нові терміни у user_terms, оновлюється daily_activity на поточну дату.

6. Поетапний план розробки (Roadmap)


Етап 1: Ініціалізація та інфраструктура (Тиждень 1)

1. Створення проєкту Quasar CLI (Vue 3 + TypeScript + Pinia).
2. Інтеграція Tauri v2 (npx @tauri-apps/cli init), налаштування збірки під Linux/Windows та Android (npx tauri android init).
3. Підключення tauri-plugin-sql та написання шару ініціалізації/міграцій SQLite.
4. Налаштування базового дизайну (MainLayout, фіолетова палітра, нижня навігація на 5 вкладок, верхній статус-бар).

Етап 2: Генератор мовних пакетів (Тиждень 2)

1. Написання Python-скрипта tools/pack_builder.py, який бере підготовлені словники (айну, чольті, науатль) та аудіофайли й збирає готовий файл <lang>.sqlite.
2. Створення тестового наповнення (2–3 категорії, по 3 уроки в кожній) для перевірки рендерингу.

Етап 3: Рушій уроків (Lesson Engine) (Тижні 3–4)

1. Реалізація LessonRunnerPage.vue та шторки налаштувань (LessonPauseSheet.vue — перемикачі звуку, автоперевірки, автопереходу).
2. Розробка компонентів вправ:
	• ExMatchImages.vue (підтримка як Drag & Drop, так і кліку «слово -> картинка» для зручності на мобільних екранах).
	• ExFillBlank.vue (озвучка речення + вибір слова).
3. Реалізація фінального екрану LessonSummary.vue (список вивчених фраз із кнопкою звуку + інтерактивна таблиця відмінювання дієслів із перемикачем часів).

Етап 4: Карта курсу, Щоденні завдання та Повторення (Тиждень 5)

1. Побудова звивистої карти категорій (CoursePath.vue) з підрахунком загального прогресу (87%, 33/38 категорій, 261/299 уроків).
2. Реалізація віджета «Щоденний урок» із таймером зворотного відліку до півночі та модального вікна календаря (CalendarModal.vue).
3. Реалізація вкладки «Повторення» (ReviewPage.vue): живий пошук по базі термінів, фільтр «Збережено», функція «Відтворити все».

Етап 5: Профіль, Статистика та Менеджер пакетів (Тиждень 6)

1. Сторінка профілю (ProfilePage.vue): підрахунок стріку (днів поспіль), загального часу, XP та розблокування бейджів.
2. Перемикач мов у верхньому лівому куті з можливістю імпортувати новий .sqlite пакет мови прямо з пам'яті пристрою.

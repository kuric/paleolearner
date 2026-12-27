# Збірка PaleoQuest під Android (Tauri 2)

Покрокова інструкція для запуску dev-режиму, збірки `.apk` / `.aab` та підпису релізу.

## 1. Що потрібно мати встановленим

Скрипт [tools/tauri-android.sh](tools/tauri-android.sh) автоматично підхоплює змінні середовища, але на машині мають бути:

- **Node.js + pnpm** (проєкт використовує `pnpm`)
- **Rust** з Android-таргетами:
  ```bash
  rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
  ```
- **JDK 21** (автопошук у `$JAVA_HOME`, `~/.local/jdk/usr/lib/jvm/java-21-openjdk-amd64` або через `javac`)
- **Android SDK + NDK + build-tools** (автопошук у `$ANDROID_HOME`, `$ANDROID_SDK_ROOT`, `~/.local/android-sdk`, `~/Android/Sdk`)

> **Поточне середовище:** усі необхідні компоненти (JDK 21, SDK `android-36`/`37.0`, NDK `27.2.12479018`, `build-tools 36.0.0`, Rust Android-таргети) уже встановлені.

---

## 2. Одноразова ініціалізація проєкту Android

Папка `src-tauri/gen/android` ще не створена — перед першою збіркою виконайте **один раз**:

```bash
pnpm run tauri:android:init
```

Це згенерує Gradle-проєкт у `src-tauri/gen/android`.

> Якщо під час `init` виникне попередження про змінні середовища, задайте їх явно:
> ```bash
> export ANDROID_HOME="$HOME/.local/android-sdk"
> export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/27.2.12479018"
> export JAVA_HOME="$HOME/.local/jdk/usr/lib/jvm/java-21-openjdk-amd64"
> ```

---

## 3. Команди розробки та збірки

Усі команди визначені в [package.json](package.json) і запускаються через `tools/tauri-android.sh`:

| Команда | Призначення |
| --- | --- |
| `pnpm run tauri:android:init` | Ініціалізація `src-tauri/gen/android` (1 раз) |
| `pnpm run tauri:android:dev` | Запуск на підключеному телефоні або емуляторі (live reload) |
| `pnpm run tauri:android:apk:debug` | Швидка **debug APK** для тестування |
| `pnpm run tauri:android:apk` | **Release APK** (непідписаний) |
| `pnpm run tauri:android:aab` | **Release AAB** (для Google Play) |
| `pnpm run tauri:android:build` | Повна релізна збірка Android |
| `pnpm run tauri:android:sign` | Підписати release APK через `apksigner` |

Додаткові прапори Tauri можна передавати без зайвого `--`:

```bash
# Зібрати лише під arm64 (швидше для сучасних телефонів)
pnpm run tauri:android:apk --target aarch64
```

---

## 4. Де шукати зібрані файли

Після успішної збірки скрипт автоматично копіює усі готові `.apk` / `.aab` у кореневу папку **`release/`**, формуючи назву за полями `name` і `version` із [package.json](package.json) (зараз `paleo-quest-0.0.1`):

- `release/<name>-<version>-debug.apk`
- `release/<name>-<version>-release-unsigned.apk`
- `release/<name>-<version>-release.aab`
- `release/<name>-<version>-release-signed.apk` (після `tauri:android:sign`)

Оригінали також залишаються у `src-tauri/gen/android/app/build/outputs/`.

Встановлення на підключений телефон через `adb`:

```bash
adb install -r release/paleo-quest-0.0.1-debug.apk
```

---

## 5. Підпис релізного APK

### 5.1. Створити ключ (один раз, якщо ще немає)

```bash
keytool -genkey -v \
  -keystore ~/my-release-key.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias paleoquest
```

### 5.2. Підписати APK

Скрипт автоматично знайде найновіший `apksigner` у `$ANDROID_HOME/build-tools/`:

```bash
# Використовує ~/my-release-key.jks -> release/<name>-<version>-release-signed.apk
pnpm run tauri:android:sign

# Або зі своїм ключем / шляхами:
ANDROID_KEYSTORE=/path/to/key.jks pnpm run tauri:android:sign release/paleo-quest-0.0.1-release-unsigned.apk release/paleo-quest-0.0.1-release-signed.apk
```

---

## 6. Короткий сценарій «з нуля до APK»

```bash
pnpm run tauri:android:init
pnpm run tauri:android:apk --target aarch64
pnpm run tauri:android:sign
```

## 7. Типові проблеми

- **`src-tauri/gen/android does not exist yet`** — запустіть `pnpm run tauri:android:init`.
- **`ANDROID_HOME is not set`** — вкажіть `export ANDROID_HOME="$HOME/.local/android-sdk"`.
- **`apksigner not found`** — перевірте вміст `$ANDROID_HOME/build-tools/`.
- **`keystore not found`** — створіть `~/my-release-key.jks` або передайте `ANDROID_KEYSTORE=/шлях/до/ключа.jks`.
- **Попередження про зміну `public/ainu-content.js` або `src-tauri/resources/ainu.sqlite`** — для Android використовується `src-tauri/resources/ainu.sqlite`; переконайтеся, що файл актуальний перед збіркою.

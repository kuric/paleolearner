# Як опублікувати новий реліз PaleoQuest

Сторінка завантаження показує APK-файли проєкту без службових слів (`release`, `signed`, `unsigned`) у назві:

- репозиторій релізів: https://github.com/kuric/paleoquest-releases
- сторінка завантаження: https://kuric.github.io/paleoquest-releases/
- репозиторій застосунку: https://github.com/kuric/paleolearner

## 1. Оновити версію

Для прикладу нижче нова версія позначена як `0.0.2`. В одному оновленні змініть однакове значення у трьох файлах:

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

## 2. Зібрати й підписати Android APK

Запустіть єдину команду для збірки під архітектуру `aarch64`, копіювання в папку `release/` та підпису ключем:

```bash
pnpm run tauri:android:release:arm64
```

Після завершення роботи скрипту та введення пароля від ключа у папці `release/` з'явиться підписаний файл `paleo-quest-0.0.2-release-signed.apk`.

Скопіюйте або перейменуйте його під фінальною короткою назвою для релізу без службових суфіксів:

```bash
cp release/paleo-quest-0.0.2-release-signed.apk \
  release/paleo-quest-0.0.2.apk
```

Фінальна назва файлу для публікації завжди повинна мати формат:

```text
paleo-quest-<версія>.apk
```

> **Важливо:** не завантажуйте на сторінку релізів файли зі словами `release`, `unsigned` або `signed` у назві.

## 3. Перевірити файл

```bash
ls -lh release/paleo-quest-0.0.2.apk
```

Переконайтеся, що це свіжий підписаний APK із новою версією і що його назва не містить службових суфіксів.

## 4. Додати зміни та APK до репозиторію

```bash
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml release/paleo-quest-0.0.2.apk
git commit -m "Release PaleoQuest 0.0.2"
git push origin main
```

## 5. Створити GitHub Release

Перевірте авторизацію та опублікуйте реліз із прикріпленим APK-файлом:

```bash
gh auth status
gh release create v0.0.2 \
  --repo kuric/paleolearner \
  --target main \
  --title "PaleoQuest 0.0.2" \
  --notes "PaleoQuest 0.0.2" \
  release/paleo-quest-0.0.2.apk
```

Якщо реліз потрібно створити як чернетку (`--draft`), щоб опублікувати пізніше:

```bash
gh release create v0.0.2 \
  --repo kuric/paleolearner \
  --target main \
  --title "PaleoQuest 0.0.2" \
  --notes "PaleoQuest 0.0.2" \
  --draft \
  release/paleo-quest-0.0.2.apk
```

Опублікувати чернетку пізніше можна через інтерфейс GitHub або командою:

```bash
gh release edit v0.0.2 --repo kuric/paleolearner --draft=false
```

## 6. Оновити посилання на сторінці завантаження

У репозиторії `kuric/paleoquest-releases` оновіть у файлі `index.html` посилання та текст кнопки під нову версію:

```html
<a href="https://github.com/kuric/paleolearner/releases/download/v0.0.2/paleo-quest-0.0.2.apk">
  Завантажити APK 0.0.2
</a>
```

Після `git commit` і `git push` у репозиторій `paleoquest-releases` сторінка завантаження автоматично оновиться через GitHub Pages.

# Як опублікувати новий реліз PaleoQuest

Сторінка завантаження показує APK-файли проєкту без слова `release` у назві:

- репозиторій релізів: https://github.com/kuric/paleoquest-releases
- сторінка завантаження: https://kuric.github.io/paleoquest-releases/
- репозиторій застосунку: https://github.com/kuric/paleolearner

## 1. Оновити версію

Для прикладу нижче нова версія позначена як `0.0.2`. В одному оновленні змініть однакове значення у:

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

## 2. Зібрати й підписати Android APK

```bash
pnpm run tauri:android:apk --target aarch64
pnpm run tauri:android:sign
```

Після підпису скрипт збірки використовує назви з папки `release/`, у яких можуть бути службові слова `release`, `unsigned` чи `signed`. Для зручного прямого скачування скопіюйте потрібний підписаний APK під короткою назвою без слова `release`:

```bash
cp release/paleo-quest-0.0.2-release-signed.apk \
  release/paleo-quest-0.0.2.apk
```

Якщо підписаний APK поки не потрібен, можна використовувати інший готовий APK, але фінальна назва завантаження повинна мати формат:

```text
paleo-quest-<версія>.apk
```

Не додавайте на сторінку файли з `release`, `unsigned` або `signed` у назві.

## 3. Перевірити файл

```bash
ls -lh release/paleo-quest-0.0.2.apk
```

Переконайтеся, що це APK із новою версією і що назва не містить службових суфіксів.

## 4. Додати APK до репозиторію

```bash
git add release/paleo-quest-0.0.2.apk
git commit -m "Add PaleoQuest 0.0.2 APK"
git push origin main
```

Також закомітьте зміни версії у `package.json`, `src-tauri/tauri.conf.json` і `src-tauri/Cargo.toml`.

## 5. Створити GitHub Release

```bash
gh auth status
gh release create v0.0.2 \
  --repo kuric/paleolearner \
  --target main \
  --title "PaleoQuest 0.0.2" \
  --notes "PaleoQuest 0.0.2" \
  release/paleo-quest-0.0.2.apk
```

Команда публікує реліз і прикріплює до нього тільки APK-файл `paleo-quest-0.0.2.apk`.

Якщо реліз потрібно публікувати не одразу, використайте:

```bash
gh release create v0.0.2 \
  --repo kuric/paleolearner \
  --target main \
  --title "PaleoQuest 0.0.2" \
  --notes "PaleoQuest 0.0.2" \
  --draft \
  release/paleo-quest-0.0.2.apk
```

Публікацію чернетки можна виконати пізніше з репозитерію GitHub або командою:

```bash
gh release edit v0.0.2 --repo kuric/paleolearner --draft=false
```

## 6. Оновити посилання на сторінці завантаження

У репозиторії `kuric/paleoquest-releases` змініть у `index.html` посилання на нову назву файла:

```html
<a href="https://github.com/kuric/paleolearner/releases/download/v0.0.2/paleo-quest-0.0.2.apk">
  Завантажити APK 0.0.2
</a>
```

Після commit і push оновлення сторінка буде оновлена через GitHub Pages.

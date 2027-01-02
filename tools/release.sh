#!/usr/bin/env bash
# Збірка релізу AynuItak.
#
#   bash tools/release.sh                # web + desktop (Tauri) + Android APK (якщо є SDK)
#   bash tools/release.sh web            # лише веб-збірка (dist/spa + zip)
#   bash tools/release.sh desktop        # лише Tauri desktop
#   bash tools/release.sh android        # лише Android APK
#   bash tools/release.sh --bump patch   # спершу підняти версію (major|minor|patch)
#
# Результат у каталозі `release/`:
#   aynu-itak-<ver>-web.zip
#   aynu-itak-<ver>-android.apk      (якщо зібрано)
#   aynu-itak-<ver>-<os>-<arch>.<ext> (Tauri bundle)
#   SHA256SUMS.txt
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

RELEASE_DIR="$ROOT_DIR/release"
mkdir -p "$RELEASE_DIR"

APP_NAME="$(node -p "require('./package.json').name")"
APP_VERSION="$(node -p "require('./package.json').version")"
PKG_PREFIX="${APP_NAME}-${APP_VERSION}"

step() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m⚠ %s\033[0m\n' "$*" >&2; }

# --- розбір аргументів -------------------------------------------------------
TARGETS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --bump)
      shift
      step "Версія: bump $1"
      node tools/set-version.mjs --bump "$1"
      APP_VERSION="$(node -p "require('./package.json').version")"
      PKG_PREFIX="${APP_NAME}-${APP_VERSION}"
      ;;
    web|desktop|android)
      TARGETS+=("$1")
      ;;
    -h|--help)
      sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Невідомий аргумент: $1" >&2
      exit 1
      ;;
  esac
  shift
done
if [[ ${#TARGETS[@]} -eq 0 ]]; then
  TARGETS=(web desktop android)
fi

# --- перевірка версій -------------------------------------------------------
node tools/set-version.mjs --show

# --- дані: БД, контент, аудіо, веб-контент ---------------------------------
step "Оновлення контенту (БД → файли)"
if [[ -f src-tauri/resources/ainu.sqlite ]]; then
  python3 tools/optimize_ainu_db.py >/dev/null 2>&1 || warn "optimize_ainu_db.py пропущено"
  python3 tools/export_content_files.py >/dev/null 2>&1 || warn "export_content_files.py пропущено"
  node tools/export_web_content.mjs >/dev/null 2>&1 || warn "export_web_content.mjs пропущено"
fi

# --- перевірки --------------------------------------------------------------
step "Перевірки (typecheck + lint)"
pnpm run check

# --- веб-збірка -------------------------------------------------------------
step "Веб-збірка (dist/spa)"
pnpm run build

WEB_ZIP="$RELEASE_DIR/${PKG_PREFIX}-web.zip"
if command -v zip >/dev/null 2>&1; then
  rm -f "$WEB_ZIP"
  (cd dist/spa && zip -qr "$WEB_ZIP" .)
  echo "→ $WEB_ZIP"
else
  warn "zip не знайдено — пропускаю пакування веба"
fi

# --- desktop (Tauri) --------------------------------------------------------
build_desktop() {
  if ! command -v cargo >/dev/null 2>&1; then
    warn "cargo не знайдено — desktop збірку пропущено"
    return 0
  fi
  step "Tauri desktop build"
  node node_modules/@tauri-apps/cli/tauri.js build || {
    warn "Tauri desktop build не вдався"
    return 0
  }
  # збираємо все, що згенерував Tauri, у release/
  local target_dir="src-tauri/target/release"
  local os_name arch
  os_name="$(uname -s | tr '[:upper:]' '[:lower:]')"
  arch="$(uname -m)"
  if [[ -d "$target_dir/bundle" ]]; then
    while IFS= read -r f; do
      cp -f "$f" "$RELEASE_DIR/${PKG_PREFIX}-${os_name}-${arch}-$(basename "$f")"
    done < <(find "$target_dir/bundle" -type f \( \
      -name '*.deb' -o -name '*.rpm' -o -name '*.AppImage' -o \
      -name '*.msi' -o -name '*.dmg' -o -name '*.exe' \) )
  fi
  # бінарник як fallback (запускати вручну)
  if [[ -f "$target_dir/aynu-itak" ]]; then
    cp -f "$target_dir/aynu-itak" "$RELEASE_DIR/${PKG_PREFIX}-bin-${os_name}-${arch}"
  fi
}

# --- android ----------------------------------------------------------------
build_android() {
  if [[ ! -d src-tauri/gen/android ]]; then
    warn "Android проєкт не ініціалізовано (tools/tauri-android.sh init) — android збірку пропущено"
    return 0
  fi
  if [[ -z "${ANDROID_HOME:-}" && -d "$HOME/.local/android-sdk" ]]; then
    export ANDROID_HOME="$HOME/.local/android-sdk"
  fi
  if [[ -z "${ANDROID_HOME:-}" || ! -d "$ANDROID_HOME" ]]; then
    warn "ANDROID_HOME не знайдено — android збірку пропущено"
    return 0
  fi
  step "Android APK build"
  bash tools/tauri-android.sh apk || { warn "Android build не вдався"; return 0; }
}

for t in "${TARGETS[@]}"; do
  case "$t" in
    desktop) build_desktop ;;
    android) build_android ;;
  esac
done

# --- контрольні суми --------------------------------------------------------
step "Контрольні суми"
if command -v sha256sum >/dev/null 2>&1 && ls "$RELEASE_DIR"/${APP_NAME}-* >/dev/null 2>&1; then
  (cd "$RELEASE_DIR" && sha256sum ${APP_NAME}-* > SHA256SUMS.txt)
  echo "→ $RELEASE_DIR/SHA256SUMS.txt"
fi

step "Готово. Артефакти у $RELEASE_DIR:"
ls -lh "$RELEASE_DIR" | tail -n +2
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASE_DIR="$ROOT_DIR/release"
OUTPUTS_DIR="$ROOT_DIR/src-tauri/gen/android/app/build/outputs"
cd "$ROOT_DIR"

# Read package name & version from package.json
APP_NAME="$(node -p "require('./package.json').name")"
APP_VERSION="$(node -p "require('./package.json').version")"
PKG_PREFIX="${APP_NAME}-${APP_VERSION}"

# Auto-detect ANDROID_HOME
if [[ -z "${ANDROID_HOME:-}" ]]; then
  if [[ -n "${ANDROID_SDK_ROOT:-}" && -d "${ANDROID_SDK_ROOT}" ]]; then
    ANDROID_HOME="$ANDROID_SDK_ROOT"
  elif [[ -d "$HOME/.local/android-sdk" ]]; then
    ANDROID_HOME="$HOME/.local/android-sdk"
  elif [[ -d "$HOME/Android/Sdk" ]]; then
    ANDROID_HOME="$HOME/Android/Sdk"
  fi
fi

if [[ -z "${ANDROID_HOME:-}" || ! -d "$ANDROID_HOME" ]]; then
  echo "Error: ANDROID_HOME is not set and Android SDK was not found." >&2
  echo "Set ANDROID_HOME (e.g. export ANDROID_HOME=\$HOME/.local/android-sdk) and try again." >&2
  exit 1
fi
export ANDROID_HOME
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"

# Auto-detect ANDROID_NDK_HOME / NDK_HOME
if [[ -z "${ANDROID_NDK_HOME:-}" && -d "$ANDROID_HOME/ndk" ]]; then
  LATEST_NDK="$(ls -1 "$ANDROID_HOME/ndk" | sort -V | tail -n 1 || true)"
  if [[ -n "$LATEST_NDK" ]]; then
    ANDROID_NDK_HOME="$ANDROID_HOME/ndk/$LATEST_NDK"
  fi
fi
if [[ -n "${ANDROID_NDK_HOME:-}" && -d "$ANDROID_NDK_HOME" ]]; then
  export ANDROID_NDK_HOME
  export NDK_HOME="${NDK_HOME:-$ANDROID_NDK_HOME}"
fi

# Auto-detect JAVA_HOME
if [[ -z "${JAVA_HOME:-}" ]]; then
  if [[ -d "$HOME/.local/jdk/usr/lib/jvm/java-21-openjdk-amd64" ]]; then
    JAVA_HOME="$HOME/.local/jdk/usr/lib/jvm/java-21-openjdk-amd64"
  elif command -v javac >/dev/null 2>&1; then
    JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")"
  fi
fi
if [[ -n "${JAVA_HOME:-}" && -d "$JAVA_HOME" ]]; then
  export JAVA_HOME
  export PATH="$JAVA_HOME/bin:$PATH"
fi

# Use pnpm exec if available, otherwise npx
run_tauri() {
  if command -v pnpm >/dev/null 2>&1; then
    pnpm exec tauri "$@"
  else
    npx tauri "$@"
  fi
}

require_android_init() {
  if [[ ! -d "$ROOT_DIR/src-tauri/gen/android" ]]; then
    echo "Error: src-tauri/gen/android does not exist yet." >&2
    echo "Run 'pnpm run tauri:android:init' first to initialize the Android project." >&2
    exit 1
  fi
}

# Strip stray leading '--' (so both `--target aarch64` and `-- --target aarch64` work with pnpm)
strip_leading_dashdash() {
  ARGS=("$@")
  if [[ "${#ARGS[@]}" -gt 0 && "${ARGS[0]}" == "--" ]]; then
    ARGS=("${ARGS[@]:1}")
  fi
}

copy_artifacts() {
  local mode="${1:-all}"
  mkdir -p "$RELEASE_DIR"
  local found=0

  if [[ "$mode" == "all" || "$mode" == "apk" || "$mode" == "apk-debug" ]]; then
    local apk_root="$OUTPUTS_DIR/apk"
    if [[ -d "$apk_root" ]]; then
      while IFS= read -r -d '' file; do
        if [[ "$mode" == "apk-debug" && "$file" != *"/debug/"* ]]; then
          continue
        fi
        if [[ "$mode" == "apk" && "$file" != *"/release/"* ]]; then
          continue
        fi
        local base dest_name
        base="$(basename "$file")"
        case "$base" in
          app-universal-release-unsigned.apk) dest_name="${PKG_PREFIX}-release-unsigned.apk" ;;
          app-universal-release.apk) dest_name="${PKG_PREFIX}-release.apk" ;;
          app-universal-debug.apk) dest_name="${PKG_PREFIX}-debug.apk" ;;
          app-*) dest_name="${PKG_PREFIX}-${base#app-}" ;;
          *) dest_name="${PKG_PREFIX}-${base}" ;;
        esac
        cp -f "$file" "$RELEASE_DIR/$dest_name"
        echo "Copied APK -> release/$dest_name"
        found=1
      done < <(find "$apk_root" -type f -name '*.apk' -print0)
    fi
  fi

  if [[ "$mode" == "all" || "$mode" == "aab" ]]; then
    local aab_root="$OUTPUTS_DIR/bundle"
    if [[ -d "$aab_root" ]]; then
      while IFS= read -r -d '' file; do
        local base dest_name
        base="$(basename "$file")"
        case "$base" in
          app-universal-release.aab) dest_name="${PKG_PREFIX}-release.aab" ;;
          app-*) dest_name="${PKG_PREFIX}-${base#app-}" ;;
          *) dest_name="${PKG_PREFIX}-${base}" ;;
        esac
        cp -f "$file" "$RELEASE_DIR/$dest_name"
        echo "Copied AAB -> release/$dest_name"
        found=1
      done < <(find "$aab_root" -type f -name '*.aab' -print0)
    fi
  fi

  if [[ "$found" -eq 0 ]]; then
    echo "Warning: no APK/AAB artifacts found under $OUTPUTS_DIR" >&2
  fi
}

sign_apk() {
  LATEST_BT="$(ls -1 "$ANDROID_HOME/build-tools" 2>/dev/null | sort -V | tail -n 1 || true)"
  if [[ -z "$LATEST_BT" || ! -x "$ANDROID_HOME/build-tools/$LATEST_BT/apksigner" ]]; then
    echo "Error: apksigner not found under $ANDROID_HOME/build-tools." >&2
    exit 1
  fi
  KEYSTORE="${ANDROID_KEYSTORE:-$ROOT_DIR/src-tauri/keystore/release.keystore}"
  if [[ ! -f "$KEYSTORE" && -f "$HOME/my-release-key.jks" ]]; then
    KEYSTORE="$HOME/my-release-key.jks"
  fi
  DEFAULT_IN="$RELEASE_DIR/${PKG_PREFIX}-release-unsigned.apk"
  if [[ ! -f "$DEFAULT_IN" ]]; then
    DEFAULT_IN="$RELEASE_DIR/${PKG_PREFIX}-release.apk"
  fi
  if [[ ! -f "$DEFAULT_IN" ]]; then
    DEFAULT_IN="$OUTPUTS_DIR/apk/universal/release/app-universal-release-unsigned.apk"
  fi
  INPUT_APK="${1:-$DEFAULT_IN}"
  OUTPUT_APK="${2:-$RELEASE_DIR/${PKG_PREFIX}-release-signed.apk}"
  mkdir -p "$(dirname "$OUTPUT_APK")"
  if [[ ! -f "$KEYSTORE" ]]; then
    echo "Error: keystore not found at '$KEYSTORE'." >&2
    echo "Set ANDROID_KEYSTORE=/path/to/key.jks (default: src-tauri/keystore/release.keystore)." >&2
    exit 1
  fi
  if [[ ! -f "$INPUT_APK" ]]; then
    echo "Error: APK not found at '$INPUT_APK'." >&2
    exit 1
  fi
  "$ANDROID_HOME/build-tools/$LATEST_BT/apksigner" sign \
    --ks "$KEYSTORE" \
    --out "$OUTPUT_APK" \
    "$INPUT_APK"
  echo "Signed APK written to: $OUTPUT_APK"
}

verify_apk_assets() {
  # Перевірка, що уроки/тексти/аудіо потрапили в embedded-асети APK (libaynu_itak.so).
  # Без неї легко випустити APK, де контент лежить лише в assets/resources/ і не читається
  # через fetch()/frontend asset protocol.
  local apk_file="${1:-}"
  if [[ -z "$apk_file" || ! -f "$apk_file" ]]; then
    echo "Warning: APK для перевірки асетів не знайдено ($apk_file)" >&2
    return 0
  fi
  node "$ROOT_DIR/tools/check-apk-assets.mjs" "$apk_file"
}

first_apk() {
  # Перший APK з релізної папки (після copy_artifacts): свіжий файл із найбільшим mtime.
  # Виводить шлях у stdout (значення повертається через echo — функція
  # викликається в $(), тому НЕ друкує нічого, крім шляху).
  local f mtime mtime_now=0
  local newest=""
  for f in "$RELEASE_DIR/${PKG_PREFIX}"-*.apk; do
    [[ -f "$f" ]] || continue
    mtime="$(stat -c %Y "$f" 2>/dev/null || echo 0)"
    if (( mtime >= mtime_now )); then
      mtime_now=$mtime
      newest="$f"
    fi
  done
  echo "$newest"
}

CMD="${1:-help}"
shift || true
strip_leading_dashdash "$@"

case "$CMD" in
  init)
    run_tauri android init "${ARGS[@]}"
    ;;
  dev)
    require_android_init
    run_tauri android dev "${ARGS[@]}"
    ;;
  build)
    require_android_init
    run_tauri android build "${ARGS[@]}"
    copy_artifacts all
    verify_apk_assets "$(first_apk)"
    ;;
  apk)
    require_android_init
    run_tauri android build --apk "${ARGS[@]}"
    copy_artifacts apk
    verify_apk_assets "$(first_apk)"
    ;;
  apk-debug)
    require_android_init
    run_tauri android build --debug --apk "${ARGS[@]}"
    copy_artifacts apk-debug
    verify_apk_assets "$(first_apk)"
    ;;
  aab)
    require_android_init
    run_tauri android build --aab "${ARGS[@]}"
    copy_artifacts aab
    ;;
  sign)
    sign_apk "${ARGS[0]:-}" "${ARGS[1]:-}"
    ;;
  release)
    require_android_init
    run_tauri android build --apk "${ARGS[@]}"
    copy_artifacts apk
    sign_apk
    verify_apk_assets "$(first_apk)"
    ;;
  *)
    echo "Usage: $0 {init|dev|build|apk|apk-debug|aab|sign|release} [args...]" >&2
    exit 1
    ;;
esac

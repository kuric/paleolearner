#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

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

CMD="${1:-help}"
shift || true

case "$CMD" in
  init)
    run_tauri android init "$@"
    ;;
  dev)
    require_android_init
    run_tauri android dev "$@"
    ;;
  build)
    require_android_init
    run_tauri android build "$@"
    ;;
  apk)
    require_android_init
    run_tauri android build --apk "$@"
    ;;
  apk-debug)
    require_android_init
    run_tauri android build --debug --apk "$@"
    ;;
  aab)
    require_android_init
    run_tauri android build --aab "$@"
    ;;
  sign)
    LATEST_BT="$(ls -1 "$ANDROID_HOME/build-tools" 2>/dev/null | sort -V | tail -n 1 || true)"
    if [[ -z "$LATEST_BT" || ! -x "$ANDROID_HOME/build-tools/$LATEST_BT/apksigner" ]]; then
      echo "Error: apksigner not found under $ANDROID_HOME/build-tools." >&2
      exit 1
    fi
    KEYSTORE="${ANDROID_KEYSTORE:-$HOME/my-release-key.jks}"
    INPUT_APK="${1:-src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk}"
    OUTPUT_APK="${2:-app-release-signed.apk}"
    if [[ ! -f "$KEYSTORE" ]]; then
      echo "Error: keystore not found at '$KEYSTORE'." >&2
      echo "Set ANDROID_KEYSTORE=/path/to/key.jks or create $HOME/my-release-key.jks." >&2
      exit 1
    fi
    if [[ ! -f "$INPUT_APK" ]]; then
      echo "Error: unsigned APK not found at '$INPUT_APK'." >&2
      echo "Run 'pnpm run tauri:android:apk' first." >&2
      exit 1
    fi
    "$ANDROID_HOME/build-tools/$LATEST_BT/apksigner" sign \
      --ks "$KEYSTORE" \
      --out "$OUTPUT_APK" \
      "$INPUT_APK"
    echo "Signed APK written to: $OUTPUT_APK"
    ;;
  *)
    echo "Usage: $0 {init|dev|build|apk|apk-debug|aab|sign} [args...]" >&2
    exit 1
    ;;
esac

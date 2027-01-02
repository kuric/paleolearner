use std::path::PathBuf;

use tauri::Manager;

/// Простий нативний лог у logcat (тег `AynuItakJS`) — без залежностей.
///
/// Викликається з `src/boot/app.ts`, щоб дивитися помилки JS у `adb logcat -s AynuItakJS`.
#[tauri::command]
fn log_js(message: String) {
    let msg = message.replace(['\r', '\n'], " ");
    eprintln!("[AynuItakJS] {msg}");
}

/// Читає JSON-файл контенту (`content/<kind>/<name>`) з **embedded-асетів**
/// застосунку (ті самі, що фронтенд отримує через `fetch()`).
///
/// Джерела:
///   • production: `app.asset_resolver().get("/content/<kind>/<name>")` — асети
///     вбудовані в бінарник / `libaynu_itak.so` (Tauri v2 на Android);
///   • dev: `asset_resolver.get()` сам падає на `frontendDist` (`dist/spa`).
///
/// Це не залежить від `bundle.resources` (тому `resources/content` не дублюємо
/// в `tauri.conf.json`), і не потребує fs-плагіна на Android.
#[tauri::command]
fn read_content_file(app: tauri::AppHandle, kind: String, name: String) -> Option<String> {
    let key = format!("/content/{kind}/{name}");

    // 1) Embeded-асети Tauri (production + dev через frontendDist).
    if let Some(asset) = app.asset_resolver().get(key.clone()) {
        return String::from_utf8(asset.bytes).ok();
    }

    // 2) Fallback: файл у ресурсах застосунку (dev-режим з cwd / старі зборки).
    let mut fallbacks = Vec::new();
    if let Ok(path) = app
        .path()
        .resolve(format!("resources/{key}"), tauri::path::BaseDirectory::Resource)
    {
        fallbacks.push(path);
    }
    if let Ok(res_dir) = app.path().resource_dir() {
        fallbacks.push(res_dir.join(key.trim_start_matches('/')));
    }
    fallbacks.push(PathBuf::from("resources").join(key.trim_start_matches('/')));

    for path in fallbacks {
        if let Ok(text) = std::fs::read_to_string(path) {
            return Some(text);
        }
    }
    None
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_content_file, log_js])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
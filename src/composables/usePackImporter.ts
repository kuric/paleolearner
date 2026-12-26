import JSZip from "jszip";
import {
  closeLanguageDb,
  initUserDatabase,
  isTauriRuntime,
  getLanguageDb,
} from "src/boot/database";

/**
 * Імпорт мовного пакета (.zip із файлом `<lang>.sqlite` у корені + опційні audio/ та images/).
 * У Tauri розпаковується у appData/packs/<lang>/; у веб-режимі — повідомляємо, що імпорт доступний лише в Tauri.
 */
export function usePackImporter() {
  async function importPackFromFile(): Promise<string | null> {
    if (!isTauriRuntime()) {
      throw new Error(
        "Імпорт пакетів доступний лише у застосунку Tauri (desktop/Android)",
      );
    }
    const { open } = await import("@tauri-apps/plugin-dialog");
    const fs = await import("@tauri-apps/plugin-fs");
    const path = await import("@tauri-apps/api/path");

    const selected = await open({
      multiple: false,
      filters: [{ name: "PaleoQuest Language Pack", extensions: ["zip"] }],
    });
    if (!selected || typeof selected !== "string") return null;

    const zipBytes = await fs.readFile(selected);
    const zip = await JSZip.loadAsync(zipBytes);
    const sqliteFile = Object.keys(zip.files).find((name) =>
      name.endsWith(".sqlite"),
    );
    if (!sqliteFile)
      throw new Error("Архів не містить файлу бази даних .sqlite");
    const langCode = sqliteFile.replace(/\.sqlite$/i, "").replace(/^.*\//, "");

    const targetDir = await path.join(
      await path.appDataDir(),
      "packs",
      langCode,
    );
    if (!(await fs.exists(targetDir)))
      await fs.mkdir(targetDir, { recursive: true });

    // Розпаковуємо всі файли (БД, аудіо, картинки). Захист від path traversal.
    for (const [relativePath, entry] of Object.entries(zip.files)) {
      const clean = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
      if (clean.includes(".."))
        throw new Error("Некоректний шлях у архіві: " + relativePath);
      const dest = await path.join(targetDir, clean);
      if (entry.dir) {
        await fs.mkdir(dest, { recursive: true });
      } else {
        const content = await entry.async("uint8array");
        const parent = await path.dirname(dest);
        if (!(await fs.exists(parent)))
          await fs.mkdir(parent, { recursive: true });
        await fs.writeFile(dest, content);
      }
    }

    // Скидаємо старе підключення і читаємо метадані з нової БД
    await closeLanguageDb(langCode);
    const langDb = await getLanguageDb(langCode);
    const meta = await langDb.select<any[]>(
      "SELECT * FROM language_meta LIMIT 1",
    );
    const userDb = await initUserDatabase();
    const nameUk = meta.length > 0 ? meta[0].name_uk : langCode;
    const nameEn = meta.length > 0 ? meta[0].name_en : langCode;
    await userDb.execute(
      `INSERT INTO installed_packs (lang_code, name_uk, name_en, db_filename, installed_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(lang_code) DO UPDATE SET
       name_uk = excluded.name_uk, name_en = excluded.name_en, db_filename = excluded.db_filename, installed_at = excluded.installed_at`,
      [langCode, nameUk, nameEn, sqliteFile.replace(/^.*\//, "")],
    );
    return langCode;
  }

  return { importPackFromFile };
}
